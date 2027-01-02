//! Navigation samples the continuous surface. Only intermediate waypoints
//! use a search lattice. Orders, buildings and shoreline exits never snap.
use super::{Kind, RING, Terrain};
use crate::navigation::{Obstacle, Point, clear};
use crate::transport::shore_transfer;
use std::cmp::Reverse;
use std::collections::BinaryHeap;
mod blocks;
#[cfg(any(test, target_arch = "wasm32"))]
pub(crate) mod passing;
const UNIT: f64 = 0.35;

// A motor skiff is up to 2.99 m long including the bow. At a turn
// reserve a disc, including overhang between the eight sample directions.
const TURN: f64 = 1.66;
const BEAM: f64 = 0.67;
// All six hulls share this envelope so refits never invalidate a loaded route.
pub(crate) const FERRY_TURN: f64 = 2.85;
const FERRY_BEAM: f64 = 1.5;

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn ocean_turn_radius() -> f64 {
    6.65
}

// Cover the 2.88 m x 4.25 m foundation with overlapping discs. The first two
// rows cover [-1.80, 1.25] along the pier, the narrow caps cover the
// last 1.20 m without blocking fishing alongside the outer corners.
// navigation::clear already adds the 35 cm land-unit radius.
impl Terrain {
    pub(crate) fn pier_obstacles(&self, dock: Point, out: &mut Vec<Obstacle>) {
        self.ship_obstacles(dock, out, false);
    }

    pub(crate) fn ship_obstacles(&self, dock: Point, out: &mut Vec<Obstacle>, ferry: bool) {
        self.lane_obstacles(dock, out, if ferry { Lane::Ferry } else { Lane::Motor });
    }
    pub(crate) fn lane_obstacles(&self, dock: Point, out: &mut Vec<Obstacle>, lane: Lane) {
        let turn = lane.turn();
        let Some([x, z]) = self.landing(dock) else {
            return;
        };
        let (u, v) = ((x - dock[0]) / 3.5, (z - dock[1]) / 3.5);
        let mut add = |along: f64, side: f64, radius: f64| {
            out.push([
                dock[0] + u * along - v * side,
                dock[1] + v * along + u * side,
                radius + turn - UNIT,
            ]);
        };
        for along in [-1., 0.5] {
            for side in [-0.72, 0.72] {
                add(along, side, 1.08);
            }
        }
        for side in [-0.96, 0., 0.96] {
            add(1.85, side, 0.77);
        }
    }
}

pub(crate) fn motor_clear(a: Point, b: Point, piers: &[Obstacle]) -> bool {
    // Refits can start inside a pier reserve. Permit only outward motion
    // until the launch has cleared that pier. Never end a route inside it.
    piers.iter().all(|pier @ &[x, z, r]| {
        let dx = a[0] - x;
        let dz = a[1] - z;
        if dx * dx + dz * dz < (r + UNIT).powi(2) {
            (b[0] - a[0]) * dx + (b[1] - a[1]) * dz >= 0. && a != b
        } else {
            clear(a, b, std::slice::from_ref(pier), false)
        }
    })
}
#[derive(Clone, Copy, PartialEq)]
pub(crate) enum Lane {
    Land,
    Water,
    Motor,
    Ferry,
    Hunter,
    Ocean,
}
impl Lane {
    // Keep old hunters on their original lane when restoring coastal saves.
    #[cfg(target_arch = "wasm32")]
    pub(crate) fn hull(hunter: u32) -> Self {
        match hunter {
            1 => Self::Hunter,
            2 => Self::Ocean,
            _ => Self::Ferry,
        }
    }
    // Reserve room for a turn against built and unfinished foundations.
    // navigation::clear adds UNIT once. A runway extends to both sides of
    // the terminal, so a single circle at its centre would miss the ends.
    #[cfg(any(target_arch = "wasm32", test))]
    pub(crate) fn shore_site(self, [x, z, r, yaw, revision]: [f64; 5], out: &mut Vec<Obstacle>) {
        let margin = self.turn() - UNIT;
        out.push([x, z, r + margin]);
        if revision < 2. {
            return;
        }
        let strip = crate::placement::Runway::new(revision as u32);
        let (sin, cos) = yaw.sin_cos();
        // Cover each one-metre strip across the full width including its corners.
        let radius = (strip.width / 2.).hypot(0.5) + margin;
        for i in 0..(2. * strip.half) as usize {
            let u = i as f64 + 0.5 - strip.half;
            out.push([
                x + cos * u + sin * strip.center,
                z + cos * strip.center - sin * u,
                radius,
            ]);
        }
    }

    pub(crate) fn turn(self) -> f64 {
        match self {
            Self::Hunter => 2.,
            Self::Ocean => ocean_turn_radius(),
            Self::Ferry => FERRY_TURN,
            Self::Motor => TURN,
            _ => unreachable!(),
        }
    }
    fn beam(self) -> f64 {
        match self {
            Self::Hunter => 0.60,
            Self::Ocean => 1.85,
            Self::Ferry => FERRY_BEAM,
            _ => unreachable!(),
        }
    }
    fn ordinary(water: bool) -> Self {
        if water { Self::Water } else { Self::Land }
    }
}

// Keep the same lexicographic tie break on old maps. The 2048 m map has
// 1024² nodes. The previous packed 18-bit index aliased distant waypoints.
#[derive(Debug, PartialEq, Eq, PartialOrd, Ord)]
struct Rank {
    total: u32,
    cost: u32,
    index: u32,
}

impl Rank {
    fn new(index: usize, cost: u32, estimate: u32) -> Self {
        Self {
            total: cost + estimate,
            cost,
            index: index as u32,
        }
    }

    fn unpack(self) -> (u32, usize) {
        (self.cost, self.index as usize)
    }
}

fn estimate_cost(a: Point, b: Point) -> u32 {
    let (dx, dz) = (a[0] - b[0], a[1] - b[1]);
    // Distances are below 4350 m. The direct norm costs less on WASM.
    // Roundoff is far below 1e-8 cost units here. Keep the original
    // hypot on both sides of any possible integer boundary.
    let fast = (dx * dx + dz * dz).sqrt() * 50.;
    if (fast - fast.round_ties_even()).abs() < 1e-8 {
        (dx.hypot(dz) * 50.) as u32
    } else {
        fast as u32
    }
}

// A saved order only needs its number of completed slices. A cache miss
// reconstructs the exact frontier before continuing. Never budget by time.
const SLICE: usize = 8192;
// A weighted search settles each node once. Only incomplete slices are saved.
fn slice_limit(width: f64) -> usize {
    let side = width as usize / 2;
    (side * side).saturating_sub(1) / SLICE
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn terrain_slice_limit(size: u32) -> u32 {
    super::WIDTH
        .get(size as usize)
        .map_or(0, |&w| slice_limit(w) as u32)
}

// At most 1536² nodes × 141 cost < 2^29. Store the incoming direction in the top
// three bits instead of keeping a second full-size array per suspended search.
const COST: u32 = (1 << 29) - 1;
#[derive(Debug)]
struct Frontier {
    start: Point,
    end: Point,
    blocks: Vec<Obstacle>,
    expanded: usize,
    cost: Vec<u32>,
    open: BinaryHeap<Reverse<Rank>>,
}

struct Slice {
    completed: usize,
    waiting: bool,
}

// Keep direction masks separate for land, ordinary water, motor launches and ferries.
// Cache only the static terrain, never occupancy, targets or building data.
#[derive(Debug, Default)]
pub(super) struct Edges {
    key: Option<(Kind, f64, Vec<Point>)>,
    layers: [Vec<(u8, u8)>; 6],
    pending: Vec<Frontier>,
}

impl Edges {
    fn prepare_layer(&mut self, map: &Terrain, lane: Lane, n: usize) {
        // The seed is immutable. Native callers can edit other public fields.
        if !self.key.as_ref().is_some_and(|(kind, width, starts)| {
            *kind == map.kind && *width == map.width && *starts == map.starts
        }) {
            self.layers = Default::default();
            self.pending.clear();
            self.key = Some((map.kind, map.width, map.starts.clone()));
        }
        let edges = &mut self.layers[lane as usize];
        if edges.is_empty() {
            edges.resize(n * n, (0, 0));
        }
    }
}

impl Terrain {
    /// Prove all eight outgoing edges clear of the shoreline. A segment
    /// spans at most sqrt(8) m plus the turn radius. Ordinary lattice
    /// centres have a 1 m margin. Motors need extra room at map edges.
    fn uniform_surface(&self, [x, z]: Point, lane: Lane) -> bool {
        let water = lane != Lane::Land;
        let span = if lane == Lane::Ocean {
            if x.abs().max(z.abs()) + 2. + lane.turn() > self.width / 2. {
                return false;
            }
            9.5
        } else if matches!(lane, Lane::Ferry | Lane::Hunter) {
            if x.abs().max(z.abs()) + 2. + FERRY_TURN > self.width / 2. {
                return false;
            }
            5.7
        } else if lane == Lane::Motor {
            if x.abs().max(z.abs()) + 2. + TURN > self.width / 2. {
                return false;
            }
            4.5
        } else {
            3.25
        };
        // Cliffs are closed to walkers although they stand above the sea.
        if !water && self.landmarks.near(x, z, span) {
            return false;
        }
        use Kind::*;
        let scale = match self.kind {
            Plains | Highlands => return !water,
            Mediterranean => 21.,
            _ => 28.,
        };
        // In coordinates normalised by half-width, cubic noise of frequency
        // f has each partial bounded by 3f. The rough blend gives 24 per
        // axis. Add the unit distance slope and 0.1 * sqrt(2) * 24 for
        // the inland sea. Even the shifted central islet is bounded by
        // 1 + sqrt(2) * (0.07 * 15 + 0.025 * 51). Both are below 4.5.
        let (raw, distance, _) = self.relief(x, z);
        let margin = 4.5 * span * scale / (self.width * 0.5);
        if water {
            // Negative raw heights blend towards a plateau up to 14.5 m.
            raw < -margin && distance > 14.5 + span
        } else {
            // All generated starting plateaus are dry.
            raw > margin
        }
    }

    pub fn surface(&self, [x, z]: Point, r: f64, water: bool) -> bool {
        if !(0. ..=10.).contains(&r) {
            return false;
        }
        let valid = |a, b| {
            self.height(a, b)
                .is_some_and(|h| if water { h < 0. } else { h > 0. })
                && (water || !self.cliff(a, b))
        };
        valid(x, z)
            && (r == 0.
                || RING.iter().all(|[a, b]| {
                    let d = r / a.hypot(*b);
                    valid(x + a * d, z + b * d)
                }))
    }
    pub fn site(&self, p: Point, r: f64) -> bool {
        if !self.surface(p, r, false) {
            return false;
        }
        let [x, z] = p;
        let h = self.height(x, z).unwrap();
        RING.iter().all(|[a, b]| {
            let d = r / a.hypot(*b);
            self.height(x + a * d, z + b * d)
                .is_some_and(|y| (y - h).abs() <= 0.6 * r)
        })
    }
    pub fn landing(&self, [x, z]: Point) -> Option<Point> {
        if !self.surface([x, z], UNIT, false) {
            return None;
        }
        for [a, b] in RING {
            let d = 3.5 / a.hypot(b);
            let exit = [x + a * d, z + b * d];
            if self.surface(exit, 0.4, true) && self.surface([x - a * d, z - b * d], UNIT, false) {
                return Some(exit);
            }
        }
        None
    }

    pub fn segment(&self, a: Point, b: Point, water: bool) -> bool {
        let r = if water { 0.4 } else { UNIT };
        if !self.surface(a, r, water) || !self.surface(b, r, water) {
            return false;
        }
        self.interior(a, b, r, water)
    }

    pub(super) fn interior(&self, a: Point, b: Point, r: f64, water: bool) -> bool {
        let dx = b[0] - a[0];
        let dz = b[1] - a[1];
        let length = dx.hypot(dz);
        if length == 0. {
            return true;
        }
        let steps = (length * 2.).ceil() as usize;
        let (ox, oz) = (-dz * r / length, dx * r / length);
        // Long marches across a lake fail near the middle. Probe an
        // existing sample first, keeping the exact positions and footprint.
        let passable = |i: usize| {
            let t = i as f64 / steps as f64;
            let x = a[0] + t * dx;
            let z = a[1] + t * dz;
            [-1., 0., 1.].iter().all(|s| {
                let (x, z) = (x + s * ox, z + s * oz);
                self.height(x, z)
                    .is_some_and(|h| if water { h < 0. } else { h > 0. })
                    && (water || !self.cliff(x, z))
            })
        };
        (steps < 64 || passable(steps / 2)) && (1..steps).all(passable)
    }

    /// Find a reachable place to stop beside a freely chosen beach. Probe
    /// concentric rings in a fixed order, first at the usual dock distance.
    /// No entity data (including hidden shoreline occupants) enters the plan.
    pub fn transport_approach(&self, start: Point, land: Point) -> Option<Point> {
        self.approach(start, land, Lane::Water, &[])
    }

    pub(crate) fn ferry_approach(
        &self,
        start: Point,
        land: Point,
        piers: &[Obstacle],
    ) -> Option<Point> {
        self.approach(start, land, Lane::Ferry, piers)
    }

    fn approach(&self, start: Point, land: Point, lane: Lane, piers: &[Obstacle]) -> Option<Point> {
        self.approach_route(start, land, lane, piers)
            .map(|(_, stop)| stop)
    }

    pub(super) fn approach_route(
        &self,
        start: Point,
        land: Point,
        lane: Lane,
        piers: &[Obstacle],
    ) -> Option<(Vec<Point>, Point)> {
        if !self.surface(land, UNIT, false) || !self.surface(start, 0.4, true) {
            return None;
        }
        let near = |[u, v]: Point| shore_transfer(u, v, land[0], land[1], false);
        if near(start) {
            return Some((vec![], start));
        }
        let mut stops = vec![];
        for radius in [3.5, 2., 5., 5.999] {
            for (i, [a, b]) in RING.into_iter().enumerate() {
                let [c, d] = RING[(i + 1) % RING.len()];
                for [dx, dz] in [[a, b], [a + c, b + d]] {
                    let r = radius / dx.hypot(dz);
                    let stop = [land[0] + r * dx, land[1] + r * dz];
                    if near(stop)
                        && (if lane == Lane::Ferry {
                            self.ferry_turn(stop) && clear(stop, stop, piers, false)
                        } else {
                            self.surface(stop, 0.4, true)
                        })
                    {
                        stops.push(stop);
                    }
                }
            }
        }
        self.route(start, land, lane, piers, &stops, None)
    }

    pub(crate) fn ferry_turn(&self, p: Point) -> bool {
        self.hull_turn(p, Lane::Ferry)
    }
    #[cfg(test)]
    pub(crate) fn ferry_leg(&self, a: Point, b: Point) -> bool {
        self.hull_leg(a, b, Lane::Ferry)
    }
    pub fn ferry_route(&self, start: Point, end: Point, piers: &[Obstacle]) -> Option<Vec<Point>> {
        self.hull_route(Lane::Ferry, start, end, piers)
    }
    pub fn ferry_berth(&self, dock: Point, piers: &[Obstacle]) -> Option<Point> {
        self.hull_berth(Lane::Ferry, dock, piers)
    }

    fn hull_turn(&self, p: Point, lane: Lane) -> bool {
        self.surface(p, lane.turn(), true)
            && self.surface(p, lane.beam(), true)
            && (lane != Lane::Ocean || self.surface(p, 4.25, true))
    }

    pub(crate) fn hull_leg(&self, a: Point, b: Point, lane: Lane) -> bool {
        self.hull_turn(b, lane)
            && self.interior(a, b, lane.beam(), true)
            && (lane != Lane::Ocean || self.interior(a, b, lane.turn(), true))
    }

    pub(crate) fn hull_route(
        &self,
        lane: Lane,
        start: Point,
        end: Point,
        piers: &[Obstacle],
    ) -> Option<Vec<Point>> {
        if !self.surface(start, 0.4, true)
            || !self.hull_turn(end, lane)
            || !clear(end, end, piers, false)
        {
            return None;
        }
        self.route(start, end, lane, piers, &[end], None)
            .map(|p| p.0)
    }

    // A shallow target need not admit the attacking hull. Prefer the shortest
    // approach, then search all safe firing positions in a single traversal.
    #[cfg(any(test, target_arch = "wasm32"))]
    pub(crate) fn firing_route(
        &self,
        lane: Lane,
        start: Point,
        target: Point,
        reach: f64,
        piers: &[Obstacle],
    ) -> Option<(Vec<Point>, Point)> {
        if !(0.001..=32.).contains(&reach)
            || !self.surface(start, 0.4, true)
            || !self.surface(target, 0.4, true)
        {
            return None;
        }
        let dx = start[0] - target[0];
        let dz = start[1] - target[1];
        let distance = dx.hypot(dz);
        if distance <= reach {
            return Some((vec![], start));
        }
        let radius = reach - 1e-6;
        let direct = [
            target[0] + radius * dx / distance,
            target[1] + radius * dz / distance,
        ];
        if clear(direct, direct, piers, false)
            && motor_clear(start, direct, piers)
            && self.hull_leg(start, direct, lane)
        {
            return Some((vec![], direct));
        }
        let mut stops = vec![];
        let mut add = |p| {
            if self.hull_turn(p, lane) && clear(p, p, piers, false) {
                stops.push(p)
            }
        };
        add(direct);
        for scale in [1., 0.75, 0.5] {
            for (i, [a, b]) in RING.into_iter().enumerate() {
                let [c, d] = RING[(i + 1) % RING.len()];
                for [x, z] in [[a, b], [a + c, b + d]] {
                    let r = radius * scale / x.hypot(z);
                    add([target[0] + r * x, target[1] + r * z]);
                }
            }
        }
        self.route(start, target, lane, piers, &stops, None)
    }

    pub(crate) fn hull_berth(&self, lane: Lane, dock: Point, piers: &[Obstacle]) -> Option<Point> {
        let [x, z] = self.landing(dock)?;
        let (u, v) = ((x - dock[0]) / 3.5, (z - dock[1]) / 3.5);
        if lane == Lane::Ocean {
            // Reserve open water in front of the launch rails for all refits.
            for along in [10., 10.5, 11., 12., 13., 14.] {
                for side in [0., 1., -1., 2., -2., 3., -3.] {
                    let p = [
                        dock[0] + u * along - v * side,
                        dock[1] + v * along + u * side,
                    ];
                    if clear(p, p, piers, false)
                        && self.hull_turn(p, lane)
                        && self.interior([x, z], p, lane.beam(), true)
                    {
                        return Some(p);
                    }
                }
            }
            return None;
        }
        // Keep the staging point within the six-metre transfer radius.
        for along in [5.5, 5.75, 5.95, 5.25, 5., 4.5, 4., 3.5] {
            for side in [
                0., 0.75, -0.75, 1.5, -1.5, 2.25, -2.25, 3., -3., 3.75, -3.75, 4.5, -4.5,
            ] {
                if along * along + side * side > 36. {
                    continue;
                }
                let p = [
                    dock[0] + u * along - v * side,
                    dock[1] + v * along + u * side,
                ];
                if clear(p, p, piers, false)
                    && self.hull_turn(p, lane)
                    && self.interior([x, z], p, 0.4, true)
                {
                    return Some(p);
                }
            }
        }
        None
    }

    fn turn_clear(&self, p: Point) -> bool {
        self.surface(p, TURN, true) && self.surface(p, BEAM, true)
    }

    fn motor_leg(&self, a: Point, b: Point) -> bool {
        // A boat can already be moored or fishing in shallow water. Permit
        // departure along its first leg, but never turn there as a waypoint.
        self.surface(a, 0.4, true) && self.interior(a, b, BEAM, true)
    }

    pub fn motor_path(&self, start: Point, end: Point) -> Option<Vec<Point>> {
        self.motor_route(start, end, &[])
    }

    pub(crate) fn motor_route(
        &self,
        start: Point,
        end: Point,
        piers: &[Obstacle],
    ) -> Option<Vec<Point>> {
        if !clear(end, end, piers, false) {
            return None;
        }
        self.route(start, end, Lane::Motor, piers, &[end], None)
            .map(|p| p.0)
    }

    /// Place the centre of a moored motor launch beyond the end of the pier.
    /// Search forward first, then diagonally off either side of the pier.
    pub fn motor_berth(&self, dock: Point) -> Option<Point> {
        self.berth_among(dock, &[])
    }

    pub(crate) fn berth_among(&self, dock: Point, piers: &[Obstacle]) -> Option<Point> {
        self.delivery_berth(dock, piers, false)
    }

    pub(crate) fn delivery_berth(
        &self,
        dock: Point,
        piers: &[Obstacle],
        traffic: bool,
    ) -> Option<Point> {
        let [x, z] = self.landing(dock)?;
        let (dx, dz) = ((x - dock[0]) / 3.5, (z - dock[1]) / 3.5);
        // Near map edges a straight extension may leave the navigable area.
        let stops = [
            (TURN, 0.),
            (TURN, 0.83),
            (TURN, -0.83),
            (1., 1.4),
            (1., -1.4),
            (0.6, 1.7),
            (0.6, -1.7),
            (0., 2.6),
            (0., -2.6),
            (0., 2.9),
            (0., -2.9),
            (0., 3.4),
            (0., -3.4),
            (0.8, 2.),
            (0.8, -2.),
            (2.4, 0.),
            (2.4, 1.66),
            (2.4, -1.66),
            // Side approaches within the existing 3.4 m service envelope.
            // Keep the launch and historical delivery candidates unchanged.
            (0.8, 3.29),
            (0.8, -3.29),
            (1.2, 3.18),
            (1.2, -3.18),
        ];
        let candidates = if piers.is_empty() {
            &stops[..9]
        } else if !traffic {
            &stops[..18]
        } else {
            &stops[..]
        };
        for &(ahead, side) in candidates {
            let p = [x + ahead * dx - side * dz, z + ahead * dz + side * dx];
            if clear(p, p, piers, false)
                && self.turn_clear(p)
                && self.interior([x, z], p, 0.4, true)
            {
                return Some(p);
            }
        }
        None
    }

    /// The net must stay inside the 0.8 m fishing radius. Use the same
    /// sample order on every tick so that the cached goal remains stable.
    pub fn motor_school(&self, point: Point) -> Option<Point> {
        self.school_among(point, &[])
    }

    pub(crate) fn school_among(&self, point: Point, piers: &[Obstacle]) -> Option<Point> {
        if clear(point, point, piers, false) && self.turn_clear(point) {
            return Some(point);
        }
        for (i, [a, b]) in RING.into_iter().enumerate() {
            let [c, d] = RING[(i + 1) % RING.len()];
            for [dx, dz] in [[a, b], [a + c, b + d]] {
                let r = 0.7999 / dx.hypot(dz);
                let p = [point[0] + r * dx, point[1] + r * dz];
                if clear(p, p, piers, false) && self.turn_clear(p) {
                    return Some(p);
                }
            }
        }
        None
    }

    /// The stack excludes the final target, which may be a moving unit.
    pub fn path(
        &self,
        start: Point,
        end: Point,
        water: bool,
        blocks: &[Obstacle],
    ) -> Option<Vec<Point>> {
        self.route(start, end, Lane::ordinary(water), blocks, &[end], None)
            .map(|(path, _)| path)
    }

    /// Revision 3 land marches. None means another slice is needed.
    /// Some(None) means the complete search failed to find a route.
    pub fn march_slice(
        &self,
        start: Point,
        end: Point,
        blocks: &[Obstacle],
        completed: u32,
    ) -> Option<Option<Vec<Point>>> {
        let mut slice = Slice {
            completed: (completed as usize).min(slice_limit(self.width)),
            waiting: false,
        };
        let path = self
            .route(start, end, Lane::Land, blocks, &[end], Some(&mut slice))
            .map(|(p, _)| p);
        (!slice.waiting).then_some(path)
    }

    /// Join a just-computed land path in reverse stack order. The caller
    /// keeps the original map and obstacle list for this entire batch.
    /// Return the prefix length and one extra final approach point.
    pub fn join_march(
        &self,
        path: &[Point],
        start: Point,
        goal: Point,
        blocks: &[Obstacle],
    ) -> Option<(usize, Point)> {
        if path.len() < 32 {
            return None;
        }
        let distance = |a: Point, b: Point| (a[0] - b[0]).hypot(a[1] - b[1]);
        let first = *path.last()?;
        let last = path[0];
        let tail = distance(last, goal);
        if distance(start, first) > 16. || tail > 18. {
            return None;
        }
        let legal = |a, b| clear(a, b, blocks, false) && self.segment(a, b, false);
        // Keep the final approach within 5 m without rounding a free goal.
        let fraction = if tail > 5. { 4. / tail } else { 1. };
        let exit = if fraction == 1. {
            last
        } else {
            [
                goal[0] + (last[0] - goal[0]) * fraction,
                goal[1] + (last[1] - goal[1]) * fraction,
            ]
        };
        if !legal(exit, goal) || (exit != last && !legal(last, exit)) {
            return None;
        }
        // Join ahead of the leader's first step where possible, to avoid
        // sending the entire formation back to the leader's starting point.
        let i = (path.len() - 8..path.len())
            .find(|&i| distance(start, path[i]) > 0.7 && legal(start, path[i]))?;
        Some((i + 1, exit))
    }

    /// Check all possible final connections in one search. A disconnected
    /// stretch of water should not cause a full A* pass for each candidate.
    fn route(
        &self,
        start: Point,
        end: Point,
        lane: Lane,
        blocks: &[Obstacle],
        stops: &[Point],
        slice: Option<&mut Slice>,
    ) -> Option<(Vec<Point>, Point)> {
        stops.first()?;
        // Bound the last five metres around all stops, including ranged attacks.
        let window = stops.iter().fold(11_f64, |w, p| {
            w.max((p[0] - end[0]).abs() + 5.)
                .max((p[1] - end[1]).abs() + 5.)
        });
        let water = lane != Lane::Land;
        let motor = lane == Lane::Motor;
        let hull = matches!(lane, Lane::Ferry | Lane::Hunter | Lane::Ocean);
        let legal = |a, b| {
            if hull {
                motor_clear(a, b, blocks) && self.hull_leg(a, b, lane)
            } else if motor {
                motor_clear(a, b, blocks) && self.turn_clear(b) && self.motor_leg(a, b)
            } else {
                clear(a, b, blocks, false) && self.segment(a, b, water)
            }
        };
        if let Some(&stop) = stops.iter().find(|&&stop| legal(start, stop)) {
            return Some((vec![], stop));
        }
        // Preserve the cheap direct-segment case above for ordinary paths.
        // Shore candidates have already been checked when sampling stops.
        let r = if water { 0.4 } else { UNIT };
        if !self.surface(start, r, water)
            || !self.surface(stops[0], r, water)
            || (motor && !self.turn_clear(stops[0]))
        {
            return None;
        }
        let half = self.width / 2.;
        let stride = 2.;
        let n = self.width as usize / 2;
        let at =
            |x: usize, z: usize| [x as f64 * stride + 1. - half, z as f64 * stride + 1. - half];
        let pos = |i: usize| at(i % n, i / n);
        let axis = |v: f64| (((v + half) / stride) as usize).min(n - 1);
        let root = axis(start[0]) + n * axis(start[1]);
        let index = blocks::Blocks::build(n, blocks);
        let mut cache = self.travel.lock().unwrap();
        cache.prepare_layer(self, lane, n);
        let weighted = slice.is_some();
        let completed = slice.as_ref().map_or(0, |s| s.completed * SLICE);
        let resume = if completed == 0 {
            None
        } else {
            cache.pending.iter().position(|f| {
                f.start == start && f.end == end && f.expanded == completed && f.blocks == blocks
            })
        };
        let (mut cost, mut open, mut expanded) = if let Some(slot) = resume {
            let f = cache.pending.remove(slot);
            (f.cost, f.open, f.expanded)
        } else {
            let mut cost = vec![u32::MAX; n * n];
            cost[root] = 0;
            let mut open = BinaryHeap::new();
            open.push(Reverse(Rank::new(root, 0, 0)));
            (cost, open, 0)
        };
        let edges = &mut cache.layers[lane as usize];
        while let Some(Reverse(rank)) = open.pop() {
            let (g, i) = rank.unpack();
            if cost[i] & COST != g {
                continue;
            }
            if weighted {
                // All edge weights are positive. Mark settled nodes zero to
                // prevent reopening and bound the whole search to n² pops
                // of live entries, even for an unreachable island.
                cost[i] &= !COST;
                expanded += 1;
            }
            let a = if i == root { start } else { pos(i) };
            if (a[0] - end[0]).abs() <= window
                && (a[1] - end[1]).abs() <= window
                && let Some(&stop) = stops
                    .iter()
                    .find(|&&p| (a[0] - p[0]).hypot(a[1] - p[1]) <= 5. && legal(a, p))
            {
                let mut path = vec![];
                let mut j = i;
                while j != root {
                    path.push(pos(j));
                    let [dx, dz] = RING[(cost[j] >> 29) as usize];
                    j = j.wrapping_add_signed(-(dx as isize + n as isize * dz as isize));
                }
                return Some((path, stop));
            }
            let edge = &mut edges[i];
            if i != root && edge.0 == 0 && self.uniform_surface(a, lane) {
                *edge = (u8::MAX, u8::MAX);
            }
            // Only the eight local edges fit the index padding. Direct
            // paths and arbitrary final hops still use the full list.
            let nearby = index
                .as_ref()
                .map_or(blocks, |grid| grid.nearby(i % n, i / n));
            for (direction, [dx, dz]) in RING.into_iter().enumerate() {
                let x = (i % n).wrapping_add_signed(dx as isize);
                let z = (i / n).wrapping_add_signed(dz as isize);
                if x >= n || z >= n {
                    continue;
                }
                let j = z * n + x;
                let next = g + if dx * dz == 0. { 100 } else { 141 };
                if cost[j] & COST <= next {
                    continue;
                }
                let b = at(x, z);
                if !(if motor || hull {
                    motor_clear(a, b, nearby)
                } else {
                    clear(a, b, nearby, false)
                }) {
                    continue;
                }
                // The root may be anywhere inside its cell. Neither its
                // segments nor the fractional final hops enter the cache.
                if i == root {
                    if !legal(a, b) {
                        continue;
                    }
                } else {
                    let bit = 1 << direction;
                    if edge.0 & bit == 0 {
                        edge.0 |= bit;
                        // Every queued point has passed its full surface check.
                        let pass = if hull {
                            self.hull_leg(a, b, lane)
                        } else if motor {
                            self.turn_clear(b) && self.interior(a, b, BEAM, true)
                        } else {
                            self.surface(b, r, water) && self.interior(a, b, r, water)
                        };
                        if pass {
                            edge.1 |= bit;
                        }
                    }
                    if edge.1 & bit == 0 {
                        continue;
                    }
                }
                debug_assert!(next < COST);
                cost[j] = next | ((direction as u32) << 29);
                let estimate = estimate_cost(b, end);
                // The weighted diagonal estimate fits in 19 bits.
                let priority = if weighted {
                    estimate + estimate / 2
                } else {
                    estimate
                };
                open.push(Reverse(Rank::new(j, next, priority)));
            }
            if weighted && expanded == completed + SLICE && expanded < n * n && !open.is_empty() {
                slice.unwrap().waiting = true;
                if blocks.len() <= 4096 && open.capacity() <= 32768 {
                    if cache.pending.len() >= 8 {
                        cache.pending.remove(0);
                    }
                    cache.pending.push(Frontier {
                        start,
                        end,
                        blocks: blocks.to_vec(),
                        expanded,
                        cost,
                        open,
                    });
                }
                return None;
            }
        }
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn shore_sites_cover_turns_and_the_ends_of_rotated_runways() {
        for lane in [Lane::Motor, Lane::Ferry, Lane::Hunter, Lane::Ocean] {
            let mut rows = vec![];
            lane.shore_site([0., 0., 1.65, 0., 0.], &mut rows);
            let d = 1.65 + lane.turn();
            for delta in [-0.001, 0.001] {
                assert_eq!(
                    clear([d + delta, -3.], [d + delta, 3.], &rows, false),
                    delta > 0.
                );
            }
            for rev in [3, 4] {
                let yaw: f64 = 0.73;
                let (s, c) = yaw.sin_cos();
                let layout = crate::placement::Runway::new(rev);
                rows.clear();
                lane.shore_site([7., -4., 2., yaw, rev as f64], &mut rows);
                for i in -layout.half as i32..=layout.half as i32 {
                    for side in [-1., 1.] {
                        let u = f64::from(i);
                        let v = layout.center + side * (layout.width / 2. + lane.turn() - 0.001);
                        let q = [7. + c * u + s * v, -4. + c * v - s * u];
                        assert!(!clear(q, q, &rows, false));
                    }
                }
            }
        }
    }

    #[test]
    fn angled_pier_covers_the_foundation_and_cannot_poison_the_terrain_cache() {
        let map = Terrain::new(1, 2, 2, 42).unwrap();
        let dock = [-51.5, -1.5];
        let mut piers = vec![];
        map.pier_obstacles(dock, &mut piers);
        assert_eq!(piers.len(), 7);
        let d = std::f64::consts::FRAC_1_SQRT_2;
        for i in -144..=144 {
            for j in -180..=245 {
                let x = dock[0] + f64::from(j - i) * d / 100.;
                let z = dock[1] + f64::from(j + i) * d / 100.;
                assert!(
                    piers
                        .iter()
                        .any(|&[u, v, r]| (u - x).hypot(v - z) <= r + UNIT - TURN)
                );
            }
        }
        let a = [-47.49, 4.78];
        let b = [-46.5, -9.];
        assert!(!motor_clear(a, b, &piers));
        assert_eq!(map.motor_path(a, b), Some(vec![]));
        let path = map.motor_route(a, b, &piers).unwrap();
        assert!(!path.is_empty());
        let mut from = a;
        for to in path.into_iter().rev().chain([b]) {
            assert!(clear(from, to, &piers, false));
            from = to;
        }
        assert_eq!(map.motor_path(a, b), Some(vec![]));
    }

    #[test]
    fn refitted_launch_may_leave_but_not_approach_or_stop_inside_the_reserve() {
        let map = Terrain::new(1, 2, 2, 42).unwrap();
        let dock = [-52.65, 4.78];
        let mut piers = vec![];
        map.pier_obstacles(dock, &mut piers);
        let exit = map.landing(dock).unwrap();
        let berth = map.berth_among(dock, &piers).unwrap();
        assert!(!clear(exit, exit, &piers, false));
        assert!(motor_clear(exit, berth, &piers));
        assert!(!motor_clear(exit, dock, &piers));
        assert_eq!(map.motor_route(berth, exit, &piers), None);
        assert_eq!(map.motor_route(exit, berth, &piers), Some(vec![]));
    }

    #[test]
    fn ocean_hulls_keep_their_turning_basin_on_continental_maps() {
        let map = Terrain::new(1, 8, 2, 42).unwrap();
        let dock = [-496.84, -1.95];
        let mut piers = vec![];
        map.lane_obstacles(dock, &mut piers, Lane::Ocean);
        let port = map.hull_berth(Lane::Ocean, dock, &piers).unwrap();
        assert_eq!(port, [-486.84, -1.95]);
        assert!(
            map.hull_route(Lane::Ocean, port, [-466.84, -1.95], &piers)
                .is_some()
        );
        assert!(
            map.hull_route(Lane::Ocean, port, [-491.34, -1.95], &piers)
                .is_none()
        );
    }

    #[test]
    fn hunters_use_their_own_coastal_clearance_and_edge_cache() {
        let map = Terrain::new(1, 2, 2, 42).unwrap();
        let dock = [-52.65, 4.78];
        let mut piers = vec![];
        map.lane_obstacles(dock, &mut piers, Lane::Hunter);
        let start = map.hull_berth(Lane::Hunter, dock, &piers).unwrap();
        assert_eq!(
            map.hull_route(Lane::Hunter, start, map.landing(dock).unwrap(), &piers),
            None
        );
        let end = [-28., 34.];
        assert!(!map.ferry_turn(end));
        let path = map.hull_route(Lane::Hunter, start, end, &piers).unwrap();
        assert!(!path.is_empty());
        let mut a = start;
        for b in path.iter().rev().copied().chain([end]) {
            assert!(map.hull_leg(a, b, Lane::Hunter) && clear(a, b, &piers, false));
            a = b;
        }
        let _ = map.ferry_route(start, [-27., 34.], &piers).unwrap();
        assert_eq!(map.hull_route(Lane::Hunter, start, end, &piers), Some(path));
        let target = [-33., 29.];
        let (_, goal) = map
            .firing_route(Lane::Hunter, start, target, 6., &piers)
            .unwrap();
        assert!(map.hull_turn(goal, Lane::Hunter));
        assert!((goal[0] - target[0]).hypot(goal[1] - target[1]) <= 6.);
    }

    #[test]
    fn warship_routes_around_a_pier_to_firing_range() {
        let map = Terrain::new(1, 2, 2, 42).unwrap();
        let start = [-46.9, 4.03];
        let target = [27., -34.];
        let piers = [[-10., -15., 4.]];
        let (path, goal) = map
            .firing_route(Lane::Ferry, start, target, 3., &piers)
            .unwrap();
        assert!(!path.is_empty());
        assert!((goal[0] - target[0]).hypot(goal[1] - target[1]) <= 3.);
        let mut a = start;
        for b in path.into_iter().rev().chain([goal]) {
            assert!(map.ferry_leg(a, b) && clear(a, b, &piers, false));
            a = b;
        }
        assert!(
            map.firing_route(Lane::Ferry, start, target, f64::NAN, &[])
                .is_none()
        );
        // A newly built pier covers both the start and every firing position.
        assert!(
            map.firing_route(
                Lane::Ferry,
                start,
                [-43., 4.03],
                3.,
                &[[start[0], start[1], 7.]]
            )
            .is_none()
        );
    }

    #[test]
    fn loaded_ferry_keeps_turn_room_on_both_legs_and_rejects_the_skiff_exit() {
        let map = Terrain::new(1, 2, 2, 42).unwrap();
        let dock = [-52.65, 4.78];
        let mut piers = vec![];
        map.ship_obstacles(dock, &mut piers, true);
        let port = map.ferry_berth(dock, &piers).unwrap();
        let exit = map.landing(dock).unwrap();
        assert!(map.path(port, exit, true, &[]).is_some());
        assert_eq!(map.ferry_route(port, exit, &piers), None);
        assert_eq!(map.ferry_route(port, [-33., 29.], &piers), None);
        let stop = [-27., 34.];
        for (start, end) in [(port, stop), (stop, port)] {
            let path = map.ferry_route(start, end, &piers).unwrap();
            assert!(!path.is_empty());
            let mut a = start;
            for b in path.into_iter().rev().chain([end]) {
                assert!(map.ferry_leg(a, b) && clear(a, b, &piers, false));
                a = b;
            }
        }
        let beach = [-30.724, 40.019];
        let arrival = map.ferry_approach(port, beach, &piers).unwrap();
        assert!(map.ferry_turn(arrival));
        assert!(shore_transfer(
            arrival[0], arrival[1], beach[0], beach[1], false
        ));
        assert!(map.ferry_route(port, arrival, &piers).is_some());
    }

    #[test]
    fn small_boat_exit_does_not_guarantee_a_motor_berth() {
        let map = Terrain::new(4, 0, 2, 44).unwrap();
        let shallow = [-7.95, -58.24];
        assert!(map.landing(shallow).is_some());
        assert_eq!(map.motor_berth(shallow), None);
        assert!(map.motor_berth([-3.5, -58.5]).is_some());
    }

    #[test]
    fn motor_bow_overlaps_shore_despite_a_valid_centre() {
        let map = Terrain::new(1, 2, 2, 42).unwrap();
        let start = [-4., -49.];
        let goal = [6., -49.];
        assert_eq!(map.path(start, goal, true, &[]), Some(vec![]));
        assert!(map.height(7.4, -49.).unwrap() > 0.);
        assert_eq!(map.motor_path(start, goal), None);
        assert!(map.motor_path(start, [3.125, -49.]).is_some());
    }

    #[test]
    fn cost_estimates_and_queue_order_match_unpacked_priorities() {
        let n = super::super::WIDTH.last().copied().unwrap() as usize / 2;
        assert!(u32::try_from(n * n - 1).is_ok());
        let mut pending = BinaryHeap::new();
        let mut reference = BinaryHeap::new();
        for index in 0..n * n {
            let target = [(index % n) as f64 * 2. + 1., (index / n) as f64 * 2. + 1.];
            let cost = (index as u32) * 141;
            for origin in [[0., 0.], [0.375, 0.625]] {
                let [x, z] = target;
                let h = ((x - origin[0]).hypot(z - origin[1]) * 50.) as u32;
                assert_eq!(estimate_cost(origin, target), h);
                if index % 101 == 0 || index == n * n - 1 {
                    for (g, est) in [(cost, h), (cost + 1, h - 1), (cost, h + 1)] {
                        pending.push(Reverse(Rank::new(index, g, est)));
                        reference.push(Reverse((g + est, g, index)));
                    }
                }
            }
        }
        while let Some(Reverse((_, cost, i))) = reference.pop() {
            assert_eq!(pending.pop().unwrap().0.unpack(), (cost, i));
        }
    }

    #[test]
    fn certified_lattice_edges_agree_with_full_sampling() {
        for kind in 0..7 {
            for size in [0, 2, 6, 7] {
                for seats in [2, 8] {
                    let map = Terrain::new(kind, size, seats, 42).unwrap();
                    let n = (map.width / 2.) as usize;
                    for i in (0..n * n).step_by((n * n / 64) + 1) {
                        let a = [i % n, i / n].map(|v| 2. * v as f64 + 1. - map.width / 2.);
                        for lane in [
                            Lane::Land,
                            Lane::Water,
                            Lane::Motor,
                            Lane::Ferry,
                            Lane::Hunter,
                            Lane::Ocean,
                        ] {
                            if !map.uniform_surface(a, lane) {
                                continue;
                            }
                            for [dx, dz] in RING {
                                let b = [a[0] + 2. * dx, a[1] + 2. * dz];
                                if b.iter().all(|v| v.abs() < map.width / 2.) {
                                    assert!(
                                        if matches!(lane, Lane::Ferry | Lane::Hunter | Lane::Ocean)
                                        {
                                            map.hull_leg(a, b, lane)
                                        } else if lane == Lane::Motor {
                                            map.turn_clear(b) && map.motor_leg(a, b)
                                        } else {
                                            map.segment(a, b, lane == Lane::Water)
                                        },
                                        "{kind} {size} {seats} {a:?} {b:?}"
                                    );
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    #[test]
    fn suspended_march_rebuilds_after_eviction_and_obstacle_changes() {
        let map = Terrain::new(1, 7, 8, 42).unwrap();
        let start = [-365., -12.];
        let goal = [365.375, -12.375];
        assert_eq!(map.march_slice(start, goal, &[], 0), None);
        let resumed = map.march_slice(start, goal, &[], 1).unwrap().unwrap();
        assert_eq!(
            map.march_slice(start, goal, &[], 1).unwrap().unwrap(),
            resumed
        );
        let [x, z] = resumed[resumed.len() - 3];
        let blocks = [[x, z, 1.5]];
        assert_eq!(map.march_slice(start, goal, &[], 0), None);
        let fresh = Terrain::new(1, 7, 8, 42).unwrap();
        let changed = map.march_slice(start, goal, &blocks, 1);
        assert_eq!(changed, fresh.march_slice(start, goal, &blocks, 1));
        assert_ne!(changed, Some(Some(resumed)));
        assert_eq!(map.march_slice(start, [0., 0.], &[], 0), Some(None));
    }

    #[test]
    fn cached_edges_do_not_bypass_new_obstacles_or_free_start_positions() {
        let map = Terrain::new(1, 2, 2, 42).unwrap();
        let start = [-68.64, 0.];
        let goal = [68.64, 0.];
        let route = map.path(start, goal, false, &[]).unwrap();
        let [x, z] = route[route.len() / 2];
        let obstacle = [[x, z, 2.4]];
        let changed = map.path(start, goal, false, &obstacle).unwrap();
        assert_ne!(route, changed);
        assert_eq!(map.path(start, goal, false, &[]).unwrap(), route);
        for from in [start, [-68.013, 0.87]] {
            let fresh = Terrain::new(1, 2, 2, 42).unwrap();
            assert_eq!(
                map.path(from, goal, false, &obstacle),
                fresh.path(from, goal, false, &obstacle)
            );
        }
    }

    #[test]
    fn transport_approach_preserves_fractional_beaches_on_generated_coasts() {
        let map = Terrain::new(1, 2, 2, 42).unwrap();
        let start = [0., 0.];
        let land = [-52.65, 4.78];
        let stop = map.transport_approach(start, land).unwrap();
        assert_eq!(map.transport_approach(start, land), Some(stop));
        assert_eq!(map.transport_approach(stop, land), Some(stop));
        assert!(map.path(start, stop, true, &[]).is_some());
        assert!(shore_transfer(stop[0], stop[1], land[0], land[1], false));
        for bad in [start, map.starts[0], [f64::NAN, 1.], [0., f64::INFINITY]] {
            assert_eq!(map.transport_approach(start, bad), None);
        }
        assert_eq!(map.transport_approach(land, land), None);
    }

    #[test]
    fn approach_rounds_an_island_instead_of_crossing_it() {
        let map = Terrain::new(6, 2, 2, 42).unwrap();
        let start = [-101., 0.];
        let land = [-45.25, 0.013];
        let stop = map.transport_approach(start, land).unwrap();
        assert!(!map.segment(start, stop, true));
        let path = map.path(start, stop, true, &[]).unwrap();
        assert!(!path.is_empty());
        assert!(shore_transfer(stop[0], stop[1], land[0], land[1], false));
    }

    #[test]
    fn paths_retain_fractional_endpoints_and_clear_the_coast() {
        let map = Terrain::new(1, 2, 2, 42).unwrap();
        let start = [-68.64, 0.];
        let goal = [68.64, 0.];
        let blocks = [[0., 61., 4.]];
        assert!(!map.segment(start, goal, false));
        let path = map.path(start, goal, false, &blocks).unwrap();
        assert!(!path.is_empty());
        assert_eq!(map.path(start, goal, false, &blocks).unwrap(), path);
        let mut previous = start;
        for next in path.into_iter().rev().chain([goal]) {
            assert!(map.segment(previous, next, false));
            assert!(clear(previous, next, &blocks, false));
            previous = next;
        }
        let dock = [-52.65, 4.78];
        let exit = map.landing(dock).unwrap();
        assert!(map.surface(exit, 0.4, true));
        assert!(map.path(exit, [0., 0.], true, &[]).is_some());
        assert!(map.path(exit, start, true, &[]).is_none());
        assert!(!map.site([0., 0.], 1.65));
        assert!(map.site(start, 3.));
    }
    #[test]
    fn long_route_reaches_the_opposite_edge_around_an_obstacle() {
        let map = Terrain::new(3, 7, 2, 42).unwrap();
        let start = [-511.5, 325.125];
        let goal = [511.5, 325.125];
        let blocks = [[0., 325., 3.]];
        let path = map.path(start, goal, false, &blocks).unwrap();
        assert!(path.len() > 500);
        let mut previous = start;
        for next in path.into_iter().rev().chain([goal]) {
            assert!(map.segment(previous, next, false));
            assert!(clear(previous, next, &blocks, false));
            previous = next;
        }
        assert!(map.path(start, [512.01, 325.], false, &[]).is_none());
    }

    #[test]
    fn indexed_routes_match_full_scan_with_fractional_obstacles_and_stops() {
        let map = Terrain::new(3, 7, 8, 42).unwrap();
        let start = [-498.8125, -12.0007];
        let end = [491.13, 16.081];
        let mut buildings = vec![[0.125, 1.99, 2.45]];
        for i in -28..=28 {
            let x = 16. * f64::from(i);
            buildings.push([x + 0.125, 1. + 0.027 * x, 1.5]);
            buildings.push([x - 0.498, 12. + 0.027 * x, 4.1]);
        }
        let indexed = map.path(start, end, false, &buildings).unwrap();
        assert!(indexed.len() > 400);
        // An out-of-bounds sentinel forces the old full scan without
        // changing any collision test on this map.
        buildings.push([900., 900., 1.]);
        assert_eq!(map.path(start, end, false, &buildings).unwrap(), indexed);
        assert_eq!(
            map.path(end, start, false, &buildings),
            map.path(end, start, false, &buildings[..buildings.len() - 1])
        );
    }

    #[test]
    fn formation_connectors_check_both_ends_of_the_shared_route() {
        let map = Terrain::new(3, 7, 2, 42).unwrap();
        let start = [-365., -1.];
        let goal = [365., -1.];
        let mut blocks = vec![[0., 0., 6.]];
        let path = map.path(start, goal, false, &blocks).unwrap();
        let follower = [-365.125, 4.];
        let end = [365.375, 4.];
        let (n, exit) = map.join_march(&path, follower, end, &blocks).unwrap();
        assert!(n > 300 && n <= path.len());
        let mut a = follower;
        for b in path[..n].iter().rev().copied().chain([exit, end]) {
            assert!(map.segment(a, b, false) && clear(a, b, &blocks, false));
            a = b;
        }
        assert!(map.join_march(&path, [0., 100.], end, &blocks).is_none());
        assert!(
            map.join_march(&path, follower, [400., 4.], &blocks)
                .is_none()
        );
        assert!(
            map.join_march(&path[..15], follower, end, &blocks)
                .is_none()
        );
        blocks.push([follower[0], follower[1], 1.]);
        assert!(map.join_march(&path, follower, end, &blocks).is_none());
        blocks.pop();
        blocks.push([(exit[0] + end[0]) / 2., (exit[1] + end[1]) / 2., 0.6]);
        assert!(map.join_march(&path, follower, end, &blocks).is_none());
    }

    #[test]
    fn motor_routes_do_not_reuse_the_ordinary_water_mask() {
        let map = Terrain::new(6, 2, 2, 42).unwrap();
        let start = [-99.84, 0.];
        let end = [-30.16, 0.];
        let legacy = map.path(start, end, true, &[]).unwrap();
        assert!(legacy.iter().any(|&p| !map.turn_clear(p)));
        let safe = map.motor_path(start, end).unwrap();
        assert!(!safe.is_empty());
        assert_eq!(
            safe,
            Terrain::new(6, 2, 2, 42)
                .unwrap()
                .motor_path(start, end)
                .unwrap()
        );
        assert_eq!(legacy, map.path(start, end, true, &[]).unwrap());
        let mut p = start;
        for q in safe.into_iter().rev().chain([end]) {
            assert!(map.turn_clear(q) && map.motor_leg(p, q));
            p = q;
        }
    }

    #[test]
    fn waterway_around_tournament_island() {
        let map = Terrain::new(6, 2, 2, 42).unwrap();
        let start = [-101., 0.];
        let end = [-29., 0.];
        let mut p = start;
        let path = map.path(p, end, true, &[]).unwrap();
        assert!(!path.is_empty());
        for q in path.into_iter().rev().chain([end]) {
            assert!(map.segment(p, q, true));
            p = q;
        }
        assert!(map.path(map.starts[0], map.starts[1], false, &[]).is_none());
        assert!(!map.surface([f64::NAN, 0.], 0., false));
        assert!(map.landing([0., f64::INFINITY]).is_none());
    }
}
