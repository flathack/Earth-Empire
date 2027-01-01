//! Four citizens in a starter district. Work and deposits happen only on
//! simulation ticks. Patrols leave the dry camp with a transported tangent frame.
use super::{District, Failure, PERSON, Plot, Point};
use crate::{
    globe::{Body, sector::Address},
    harvest::{gather, harvest_base},
    haul::rank_sources,
    navigation::{self, Obstacle, approach::Target, speed::land_citizen_speed},
    vision::vision_radius,
};
use std::{
    f64::consts::TAU,
    pin::Pin,
    task::{Context, Poll, Waker},
};

// This private executor only drives the cooperative route search. Its
// suspension points never depend on IO, wall-clock time or another task.
fn finish<T>(job: impl Future<Output = T>) -> T {
    let mut job = std::pin::pin!(job);
    loop {
        if let Poll::Ready(result) = job.as_mut().poll(&mut Context::from_waker(Waker::noop())) {
            return result;
        }
    }
}

type Outcome = (Logging, Result<(), Failure>);
/// Search on a snapshot. The live camp can continue producing while the
/// scout holds position. Only a fully validated route or plot is committed.
pub struct Planning {
    search: Pin<Box<dyn Future<Output = Outcome> + Send>>,
    trip: Option<(Body, u32, Option<crate::globe::Vector>)>,
    held: [bool; 4],
}
impl Planning {
    pub fn travel(game: Logging, body: Body, goal: Option<crate::globe::Vector>) -> Self {
        Self::travel_for(game, body, 2, goal)
    }
    pub fn travel_for(
        mut game: Logging,
        body: Body,
        worker: u32,
        goal: Option<crate::globe::Vector>,
    ) -> Self {
        Self {
            search: Box::pin(async move {
                let accepted = game.travel_sliced(body, worker, goal).await;
                (
                    game,
                    if accepted {
                        Ok(())
                    } else {
                        Err(Failure::Access)
                    },
                )
            }),
            trip: Some((body, worker, goal)),
            held: [false; 4],
        }
    }
    pub fn place(mut game: Logging, body: Body, plot: Plot) -> Self {
        Self {
            search: Box::pin(async move {
                let status = game.place_sliced(body, plot).await;
                (game, status)
            }),
            trip: None,
            held: [false; 4],
        }
    }
    /// Poll the snapshot without replacing live workers or inventories.
    /// The caller serializes orders and advances only Planning::tick_camp between polls.
    pub fn advance_live(&mut self, live: &mut Logging) -> Poll<Result<(), Failure>> {
        let Poll::Ready((plan, status)) = self.advance() else {
            return Poll::Pending;
        };
        status?;
        // A logger entering a route while the search yielded must stay
        // clear of the replacement. Hold just that worker at its current
        // position. Each new blocker bounds the search to one more pass.
        if let Some(slot) = live.route_conflict(&plan) {
            if let Some((body, worker, goal)) = self.trip
                && !self.held[slot - 2]
            {
                let mut next = Self::travel_for(live.clone(), body, worker, goal);
                next.held = self.held;
                next.held[slot - 2] = true;
                *self = next;
                return Poll::Pending;
            }
            return Poll::Ready(Err(Failure::Access));
        }
        Poll::Ready(live.commit_plan(plan))
    }
    pub fn tick_camp(&self, live: &mut Logging) {
        live.tick_workers(false, self.held)
    }
    /// Run one fixed slice. Poll again next planning tick only if pending.
    pub fn advance(&mut self) -> Poll<Outcome> {
        self.search
            .as_mut()
            .poll(&mut Context::from_waker(Waker::noop()))
    }
}

mod expedition;
pub(in crate::globe) use expedition::{building_clear, land_route};
mod patrol;
const FIRST: usize = 12;
const TREES: usize = 12;
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize)]
pub enum Phase {
    Idle,
    Walking,
    Travelling,
    Stationed,
    Recalling,
    Departing,
    Exploring,
    Homeward,
    Outbound,
    Cutting,
    Returning,
    Blocked,
}

#[derive(Clone, Debug, serde::Serialize, PartialEq)]
pub struct Worker {
    pub journey: Option<expedition::Journey>,
    pub patrol: Option<patrol::Report>,
    pub tick: u64,
    pub at: Point,
    pub walk: Option<Point>,
    pub location: Address,
    pub town: Address,
    pub source: Option<Address>,
    pub phase: Phase,
    pub tree: usize,
    pub load: u32,
    pub wood: u32,
    pub stock: [u32; TREES],
}
#[derive(Clone)]
struct Hand {
    state: Worker,
    path: Vec<Point>,
    effort: f64,
    stopping: bool,
}
#[derive(Clone)]
pub struct Logging {
    helpers: [Hand; 3],
    slot: usize,
    stopping: bool,
    routes: [Vec<crate::globe::Pose>; 4],
    // Oldest route moves first. Later travellers yield at crossings.
    priority: Vec<usize>,
    march: Option<patrol::March>,
    district: District,
    state: Worker,
    effort: f64,
    path: Vec<Point>,
}
#[cfg(test)]
fn dist(a: Point, b: Point) -> f64 {
    crate::host_length(a[0] - b[0], a[1] - b[1])
}

impl Logging {
    pub fn new(district: District) -> Self {
        let at = district.fixed[2].0;
        let location = district.position(at).unwrap().into();
        let town = district.position(district.fixed[0].0).unwrap().into();
        let state = Worker {
            tick: 0,
            walk: None,
            patrol: None,
            journey: None,
            location,
            town,
            source: None,
            at,
            phase: Phase::Idle,
            tree: 0,
            load: 0,
            wood: 0,
            stock: [500; TREES],
        };
        let helpers = std::array::from_fn(|i| {
            let at = district.fixed[3 + i].0;
            Hand {
                state: Worker {
                    at,
                    location: district.position(at).unwrap().into(),
                    ..state.clone()
                },
                effort: 0.,
                path: vec![],
                stopping: false,
            }
        });
        Self {
            helpers,
            slot: 2,
            stopping: false,
            march: None,
            routes: Default::default(),
            priority: vec![],
            district,
            state,
            effort: 0.,
            path: vec![],
        }
    }
    pub fn worker(&self) -> &Worker {
        self.actor(2)
    }
    pub fn workers(&self) -> [&Worker; 4] {
        std::array::from_fn(|i| self.actor(i + 2))
    }
    // Only the radial patrol keeps the solver slot between ticks.
    fn select_scout(&mut self, worker: u32) -> bool {
        if !(2..=5).contains(&worker) || self.march.is_some() {
            return false;
        }
        if worker != 2 {
            self.swap_hand(worker as usize)
        }
        true
    }
    fn release_scout(&mut self) {
        if self.slot != 2 && self.march.is_none() {
            self.swap_hand(self.slot)
        }
    }
    pub fn active(&self) -> bool {
        self.workers()
            .iter()
            .any(|w| !matches!(w.phase, Phase::Idle | Phase::Stationed | Phase::Blocked))
    }
    // The local path solver sees one actor and three stationary obstacles
    // per substep. Keep original spawn positions for the construction ABI.
    fn actor(&self, j: usize) -> &Worker {
        if j == self.slot {
            &self.state
        } else {
            let stored = if j == 2 { self.slot } else { j };
            &self.helpers[stored - 3].state
        }
    }
    fn swap_hand(&mut self, slot: usize) {
        use std::mem::swap;
        let hand = &mut self.helpers[slot - 3];
        swap(&mut self.state, &mut hand.state);
        swap(&mut self.effort, &mut hand.effort);
        swap(&mut self.stopping, &mut hand.stopping);
        swap(&mut self.path, &mut hand.path);
        // Stocks belong to the district. Each substep consumes from the
        // preceding result, including when two axes hit the same tree.
        self.state.stock = hand.state.stock;
        self.state.wood = hand.state.wood;
        self.slot = if self.slot == 2 { slot } else { 2 };
    }
    fn with_worker(
        &mut self,
        body: Body,
        worker: u32,
        command: impl FnOnce(&mut Self) -> bool,
    ) -> bool {
        let slot = worker as usize;
        let owner = self.slot;
        if !(2..=5).contains(&worker)
            || body != self.district.centre.body()
            || slot == owner && self.march.is_some()
            || self.actor(slot).journey.is_some()
        {
            return false;
        }
        // Restore the same route owner even when the local order fails.
        // swap_hand always exchanges a helper with the canonical first slot.
        if owner != 2 {
            self.swap_hand(owner);
        }
        if slot != 2 {
            self.swap_hand(slot);
        }
        let ok = command(self);
        if slot != 2 {
            self.swap_hand(slot);
        }
        if owner != 2 {
            self.swap_hand(owner);
        }
        ok
    }
    pub fn walk(&mut self, body: Body, worker: u32, point: Point) -> bool {
        self.with_worker(body, worker, |game| {
            if !point.iter().all(|v| v.is_finite()) || libm::hypot(point[0], point[1]) >= 19. {
                return false;
            }
            // Validate first so a refused destination never cancels a job.
            let Some(path) = game.plan(&Target { point, reach: 0. }) else {
                return false;
            };
            game.path = path;
            game.state.walk = Some(point);
            game.state.source = None;
            game.state.patrol = None;
            game.state.phase = Phase::Walking;
            game.stopping = false;
            true
        })
    }
    pub fn assign(&mut self, body: Body, worker: u32, tree: Option<usize>) -> bool {
        self.with_worker(body, worker, |game| {
            if let Some(tree) = tree {
                return game.start_selected(tree);
            }
            game.path.clear();
            // Halting a walk keeps the cargo on the citizen. A separate
            // delivery order books it only when the store is reached.
            game.stopping = game.state.walk.take().is_none() && game.state.load > 0;
            game.state.phase = if game.stopping {
                Phase::Returning
            } else {
                Phase::Idle
            };
            if !game.stopping {
                game.state.source = None
            }
            true
        })
    }
    pub fn plots(&self) -> &[Plot] {
        self.district.plots()
    }
    pub fn place(&mut self, body: Body, p: Plot) -> Result<(), Failure> {
        finish(self.place_sliced(body, p))
    }
    async fn place_sliced(&mut self, body: Body, p: Plot) -> Result<(), Failure> {
        if self.march.is_some() || self.workers().iter().any(|w| p.hits(w.at, PERSON, true)) {
            return Err(Failure::Occupied);
        }
        let mut candidate = self.clone();
        candidate.district.place(body, p)?;
        if !candidate.replan_all().await {
            return Err(Failure::Access);
        }
        *self = candidate;
        self.path.clear();
        for h in &mut self.helpers {
            h.path.clear()
        }
        Ok(())
    }
    fn route_conflict(&self, plan: &Self) -> Option<usize> {
        (2..=5).find(|&slot| {
            let actor = self.actor(slot);
            actor.at != plan.actor(slot).at
                && (plan.actor(slot).journey.is_some()
                    || !plan
                        .priority
                        .iter()
                        .all(|&id| plan.route_clear(id, actor.location.up())))
        })
    }
    fn commit_plan(&mut self, plan: Self) -> Result<(), Failure> {
        let plot = plan.plots().get(self.plots().len()).copied();
        if let Some(p) = plot
            && self.workers().iter().any(|w| p.hits(w.at, PERSON, true))
        {
            return Err(Failure::Occupied);
        }
        for &slot in &plan.priority {
            let planned = plan.actor(slot);
            let live = if slot == 2 {
                &mut self.state
            } else {
                &mut self.helpers[slot - 3].state
            };
            live.journey = planned.journey;
            live.phase = planned.phase;
            live.patrol = None;
            live.source = None;
        }
        self.priority = plan.priority;
        self.routes = plan.routes;
        if let Some(p) = plot {
            self.district.plots.push(p);
            self.path.clear();
            for h in &mut self.helpers {
                h.path.clear();
            }
        }
        Ok(())
    }
    fn address(&self, p: Point) -> Address {
        self.district.position(p).unwrap().into()
    }
    fn visible(&self, tree: Address) -> bool {
        self.district.fixed[..8]
            .iter()
            .enumerate()
            .any(|(j, &(p, _, mobile))| {
                let observer = if (2..=5).contains(&j) {
                    self.actor(j).location
                } else {
                    self.address(p)
                };
                observer.distance(tree).unwrap() <= f64::from(vision_radius(!mobile, j == 0, 0))
            })
    }
    pub fn start(&mut self, body: Body, tree: usize) -> bool {
        self.assign(body, 2, Some(tree))
    }
    fn start_selected(&mut self, tree: usize) -> bool {
        if tree >= TREES || self.state.stock[tree] == 0 {
            return false;
        }
        let source = self.address(self.district.fixed[FIRST + tree].0);
        if !self.visible(source) {
            return false;
        }
        self.stopping = false;
        self.state.patrol = None;
        self.state.walk = None;
        self.state.source = Some(source);
        if self.state.tree != tree {
            self.effort = 0.;
        }
        self.state.tree = tree;
        self.state.phase = if crate::harvest::harvest_return(
            1,
            self.state.load,
            self.state.phase == Phase::Returning,
            true,
        ) {
            Phase::Returning
        } else {
            Phase::Outbound
        };
        self.path.clear();
        true
    }
    fn obstacles(&self) -> Vec<Obstacle> {
        self.blockers(self.edge(), self.clearance_scale())
    }
    fn blockers(&self, edge: f64, scale: f64) -> Vec<Obstacle> {
        let mut out: Vec<_> = self
            .district
            .fixed
            .iter()
            .enumerate()
            .filter(|(index, _)| *index != self.slot)
            .map(|(j, &(point, r, _))| {
                let [x, z] = if (2..=5).contains(&j) {
                    self.actor(j).at
                } else {
                    point
                };
                [x, z, r]
            })
            .collect();
        for &p in self.district.plots() {
            out.push([p.at[0], p.at[1], p.radius()]);
            if p.airfield {
                // Each circle covers a 2 x 8 metre section including its corners.
                let strip = crate::placement::Runway::new(4);
                for i in 0..50 {
                    let [x, z] = p.local(-strip.half + 1. + 2. * f64::from(i), strip.center);
                    out.push([x, z, (1. + (strip.width / 2.).powi(2)).sqrt()]);
                }
            }
        }
        // The grove and town are within twelve metres of the centre. Bound
        // the local graph while retaining every obstacle that can touch it.

        for [_, _, r] in &mut out {
            *r = (*r + PERSON) * scale - PERSON;
        }
        out.retain(|[x, z, r]| x.abs().max(z.abs()) <= edge + r + PERSON);
        out
    }
    // The chart contracts transverse distances by sin(theta)/theta.
    // The 32 m graph and all touching obstacles (radius <= 6 m)
    // fit inside a convex cap of radius 56 m, even on a small moon.
    fn clearance_scale(&self) -> f64 {
        let theta = 56. / self.district.centre.body().radius();
        theta / libm::sin(theta)
    }
    fn edge(&self) -> f64 {
        (self.district.half - PERSON * self.clearance_scale()).min(32.)
    }
    fn plan(&self, target: &Target) -> Option<Vec<Point>> {
        let from = self.state.at;
        let obstacles = self.obstacles();
        let nodes = navigation::local_nodes(from, &obstacles, false, self.edge());
        let [x, z] = target.point;
        let bearing = libm::atan2(from[1] - z, from[0] - x);
        let mut cache = navigation::RouteCache::default();
        let attempts = if target.reach == 0. { 1 } else { 32 };
        for i in 0..attempts {
            let k = if i % 2 == 0 { i / 2 } else { -(i + 1) / 2 };
            let (s, c) = libm::sincos(bearing + TAU * f64::from(k) / 32.);
            let goal = [x + target.reach * c, z + target.reach * s];
            if !navigation::clear(goal, goal, &obstacles, false) {
                continue;
            }
            if let Some(path) = cache.route(&nodes, goal, &obstacles, false, [usize::MAX; 2]) {
                let mut result = vec![goal];
                result.extend(path.into_iter().map(|j| nodes[j]));
                return Some(result);
            }
        }
        None
    }
    fn next_tree(&mut self) {
        let old = self.district.fixed[FIRST + self.state.tree].0;
        let mut sites: Vec<_> = (0..TREES)
            .filter(|&i| self.state.stock[i] > 0)
            .filter_map(|i| {
                let [x, z] = self.district.fixed[FIRST + i].0;
                (self.state.location.distance(self.address([x, z])).unwrap()
                    <= f64::from(vision_radius(false, false, 0)))
                .then_some([x, z, i as f64])
            })
            .collect();
        let count = rank_sources(old, &mut sites);
        for &[_, _, id] in &sites[..count] {
            let i = id as usize;
            let (point, r, _) = self.district.fixed[FIRST + i];
            if self
                .plan(&Target {
                    point,
                    reach: r + 0.7,
                })
                .is_some()
            {
                self.state.tree = i;
                self.state.source = Some(self.address(point));
                return;
            }
        }
    }
    pub fn tick(&mut self) {
        self.tick_workers(true, [false; 4]);
    }
    pub fn camp_active(&self) -> bool {
        self.workers().iter().any(|w| {
            matches!(
                w.phase,
                Phase::Walking | Phase::Outbound | Phase::Cutting | Phase::Returning
            )
        })
    }
    pub fn tick_camp(&mut self) {
        self.tick_workers(false, [false; 4]);
    }
    fn tick_workers(&mut self, advance_scout: bool, held: [bool; 4]) {
        // Step the scout first. Restore canonical slot order for camp work,
        // skipping the scout even on the exact tick of returning home.
        let scout = self.march.is_some().then_some(self.slot);
        if advance_scout && !self.priority.is_empty() {
            for i in 0..self.priority.len() {
                let slot = self.priority[i];
                if slot != 2 {
                    self.swap_hand(slot)
                }
                self.step(None);
                if slot != 2 {
                    self.swap_hand(slot)
                }
            }
            self.priority.retain(|&slot| {
                if slot == 2 {
                    self.state.journey.is_some()
                } else {
                    self.helpers[slot - 3].state.journey.is_some()
                }
            });
        }
        if let Some(slot) = scout {
            if advance_scout {
                self.step(None);
            }
            if slot != 2 {
                self.swap_hand(slot);
            }
        }
        for slot in 2..=5 {
            if held[slot - 2]
                || Some(slot) == scout
                || self.actor(slot).journey.is_some()
                || matches!(self.actor(slot).phase, Phase::Idle | Phase::Blocked)
            {
                continue;
            }
            if slot != 2 {
                self.swap_hand(slot);
            }
            self.step(scout);
            if slot != 2 {
                self.swap_hand(slot);
            }
        }
        if let Some(slot) = scout.filter(|&s| s != 2)
            && self.march.is_some()
        {
            self.swap_hand(slot);
        }
        for h in &mut self.helpers {
            h.state.stock = self.state.stock;
            h.state.wood = self.state.wood;
        }
    }
    fn advance_local(&mut self, target: &Target, scout: Option<usize>) {
        if self.path.is_empty() {
            let Some(path) = self.plan(target) else {
                self.state.phase = Phase::Blocked;
                return;
            };
            self.path = path;
        }
        let step = Target {
            point: *self.path.last().unwrap(),
            reach: 0.,
        };
        let (at, pop) = step.advance(self.state.at, land_citizen_speed(false, 0, 0), true);
        if at.iter().any(|v| v.abs() > self.edge())
            || !navigation::clear(self.state.at, at, &self.obstacles(), false)
        {
            // A colleague moved across the cached path. Wait one
            // step and replan against the current positions.
            self.path.clear();
            return;
        }
        // The global route is certified against the positions at dispatch.
        // Leave its remaining segments clear until the scout passes.
        if let Some(id) = scout {
            let hand = &self.helpers[(if id == 2 { self.slot } else { id }) - 3];
            if let Some(march) = &self.march
                && !march.allows(&hand.state, &hand.path, at, self.clearance_scale())
            {
                return;
            }
        }
        if !self.priority.is_empty() {
            let n = self.address(at).up();
            if !self.priority.iter().all(|&id| self.route_clear(id, n)) {
                return;
            }
        }
        self.state.location = self.address(at);
        self.state.at = self.state.location.local(self.district.centre).unwrap();
        if pop {
            self.path.pop();
        }
        if pop && self.path.is_empty() && self.state.walk.take().is_some() {
            self.state.phase = Phase::Idle;
        }
    }
    fn step(&mut self, scout: Option<usize>) {
        use Phase::*;
        if matches!(self.state.phase, Idle | Stationed | Blocked) {
            return;
        }
        self.state.tick += 1;
        if self.state.journey.is_some() {
            self.travel_tick();
            return;
        }
        if self.march.is_some() && scout.is_none() {
            self.patrol_tick();
            return;
        }
        if let Some(point) = self.state.walk {
            self.advance_local(&Target { point, reach: 0. }, scout);
            return;
        }
        let returning = self.state.phase == Returning;
        let i = self.state.tree;
        if !returning && self.state.stock[i] == 0 {
            self.next_tree();
            self.path.clear();
            self.state.phase = if self.state.load > 0 {
                Returning
            } else if self.state.stock[self.state.tree] > 0 {
                Outbound
            } else {
                Idle
            };
            return;
        }
        let destination = if returning {
            self.state.town
        } else {
            self.state.source.unwrap()
        };
        let r = self.district.fixed[if returning { 0 } else { FIRST + i }].1;
        let point = destination.local(self.district.centre).unwrap();
        let target = Target {
            point,
            reach: r + if returning { 0.4 } else { 0.7 },
        };
        if self.state.location.distance(destination).unwrap() > target.reach + 1e-8 {
            self.advance_local(&target, scout);
            return;
        }
        self.path.clear();
        if returning {
            self.state.wood += self.state.load;
            self.state.load = 0;
            self.state.phase = if !self.stopping && self.state.stock[i] > 0 {
                Outbound
            } else {
                Idle
            };
        } else {
            let g = gather(
                self.effort,
                self.state.load,
                f64::from(self.state.stock[i]),
                harvest_base(),
                false,
                false,
            );
            self.effort = g.effort;
            self.state.load = g.load;
            self.state.stock[i] = g.stock as u32;
            self.state.phase = if g.returning { Returning } else { Cutting };
            if g.stock == 0. {
                self.next_tree()
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn sector_delivery() {
        for (id, r, seed, seat) in [(0, 2048., 0, 0), (1, 384., 2, 7)] {
            let b = Body::new(id, r).unwrap();
            let mut g = Logging::new(District::new(b, seed, seat).unwrap());
            assert!(g.start(b, 11));
            let source = g.state.source.unwrap();
            let home = g.state.town.sector();
            assert_ne!(home, source.sector());
            let mut crossings = [false; 2];
            for _ in 0..400 {
                let old = g.state.location;
                g.tick();
                let w = &g.state;
                assert_eq!(w.source, Some(source));
                assert_eq!(w.tree, 11);
                assert_eq!(w.stock[11] + w.load + w.wood, 500);
                assert!(old.distance(w.location).unwrap() <= 0.360001);
                assert!(g.district.surface.height(w.location.up()).unwrap() > 0.);
                if id == 1 {
                    assert!(w.location.up()[1] > 0.98)
                }
                for (j, &(p, r, _)) in g.district.fixed.iter().enumerate() {
                    if j != 2 {
                        assert!(w.location.distance(g.address(p)).unwrap() >= r + PERSON - 1e-8)
                    }
                }
                if old.sector() != w.location.sector() {
                    match (w.phase, w.load) {
                        (Phase::Outbound, 0) => crossings[0] = true,
                        (Phase::Returning, 10) => crossings[1] = true,
                        _ => panic!("unexpected crossing {w:?}"),
                    }
                }
                if w.wood > 0 {
                    break;
                }
            }
            assert_eq!(crossings, [true; 2], "{:?}", g.state);
            assert_eq!(g.state.wood, 10);
            assert_eq!(g.state.location.sector(), home);
        }
    }
    #[test]
    fn round_trip_respects_body_sight_load_and_new_foundations() {
        for radius in [384., 2048., 12000.] {
            let body = Body::new(0, radius).unwrap();
            let mut game = Logging::new(District::new(body, 42, 0).unwrap());
            assert!(!game.start(Body::new(1, radius).unwrap(), 0));
            assert!(!game.start(body, 12));
            let save = game.district.fixed[FIRST].0;
            game.district.fixed[FIRST].0 = [25., 25.];
            assert!(!game.start(body, 0));
            game.district.fixed[FIRST].0 = save;
            assert!(game.start(body, 0));
            for step in 0..300 {
                let old = game.state.at;
                game.tick();
                assert!(dist(old, game.state.at) <= 0.360001);
                assert!(navigation::clear(
                    old,
                    game.state.at,
                    &game.obstacles(),
                    false
                ));
                assert_eq!(game.state.wood + game.state.load + game.state.stock[0], 500);
                if step == 5 && radius == 12000. {
                    assert!(!game.path.is_empty());
                    game.place(
                        body,
                        Plot {
                            at: [-17., 0.],
                            yaw: 0.,
                            airfield: false,
                        },
                    )
                    .unwrap();
                    assert!(game.path.is_empty());
                }
                if game.state.wood > 0 {
                    break;
                }
            }
            assert_eq!(game.state.wood, 10);
            assert_eq!(game.state.load, 0);
            assert!(dist(game.state.at, [-6.5, 0.]) <= 6.40001);
        }
    }
    #[test]
    fn far_tree_trip_keeps_waiting_people_clear() {
        let b = Body::new(0, 2048.).unwrap();
        for seat in 0..8 {
            let mut game = Logging::new(District::new(b, 42, seat).unwrap());
            assert!(game.start(b, 11));
            let waiting = game.district.fixed[3..8]
                .iter()
                .map(|&([x, z], r, _)| [x, z, r])
                .collect::<Vec<_>>();
            for _ in 0..400 {
                let old = game.state.at;
                game.tick();
                assert!(navigation::clear(old, game.state.at, &waiting, false));
                if game.state.wood == 10 {
                    break;
                }
            }
            assert_eq!(game.state.wood, 10);
        }
    }
    #[test]
    fn repeat_orders_do_not_unload_early_and_blockage_preserves_goods() {
        let body = Body::new(0, 2048.).unwrap();
        let mut game = Logging::new(District::new(body, 42, 0).unwrap());
        assert!(game.start(body, 11));
        for _ in 0..200 {
            game.tick();
            if game.state.load == 4 {
                break;
            }
        }
        assert_eq!(game.state.load, 4);
        assert!(game.start(body, 11));
        game.tick();
        assert_eq!(game.state.phase, Phase::Cutting);
        for _ in 0..30 {
            game.tick();
            if game.state.phase == Phase::Returning {
                break;
            }
        }
        assert_eq!(game.state.load, 10);
        let town = game.district.fixed[0].0;
        assert!(dist(game.state.at, town) > 6.4);
        game.district.fixed.push((town, 6.1, false));
        game.tick();
        assert_eq!(game.state.phase, Phase::Blocked);
        assert_eq!((game.state.wood, game.state.load), (0, 10));
        game.district.fixed.pop();
        assert!(game.start(body, 11));
        for _ in 0..80 {
            game.tick();
            if game.state.wood > 0 {
                break;
            }
        }
        assert_eq!((game.state.wood, game.state.load), (10, 0));
    }
    #[test]
    fn exhausted_tree_changes_and_keeps_partial_delivery() {
        let b = Body::new(0, 2048.).unwrap();
        let mut g = Logging::new(District::new(b, 42, 0).unwrap());
        g.state.stock[0] = 3;
        assert!(g.start(b, 0));
        for _ in 0..500 {
            g.tick();
            if g.state.wood >= 13 {
                break;
            }
        }
        assert_ne!(g.state.tree, 0);
        assert_eq!(g.state.wood, 13);
        assert!(!g.start(b, 0));
    }
}

#[cfg(test)]
mod crew_tests {
    use super::*;

    #[test]
    fn lunar_trip_replans_when_a_logger_enters_the_route() {
        let b = Body::new(1, 384.).unwrap();
        let mut start = Logging::new(District::new(b, 2, 7).unwrap());
        assert!(start.assign(b, 2, Some(11)));
        assert!(start.assign(b, 3, Some(10)));
        start.tick_camp();
        assert!(start.assign(b, 4, Some(8)));
        start.tick_camp();
        let goal = Some([
            -0.010503967951680737,
            0.9999444788781979,
            0.0008401299179312696,
        ]);
        // Cancelling a replacement must immediately free the blocked
        // worker without discarding any other worker's progress.
        let mut live = start.clone();
        let mut cancelled = Planning::travel_for(live.clone(), b, 5, goal);
        assert!(cancelled.advance_live(&mut live).is_pending());
        cancelled.tick_camp(&mut live);
        while !cancelled.held.contains(&true) {
            assert!(cancelled.advance_live(&mut live).is_pending());
        }
        let ticks = live.workers().map(|w| w.tick);
        cancelled.tick_camp(&mut live);
        for (i, tick) in ticks[..3].iter().enumerate() {
            assert_eq!(
                live.workers()[i].tick,
                *tick + u64::from(!cancelled.held[i])
            );
        }
        drop(cancelled);
        let after = live.workers().map(|w| w.tick);
        live.tick();
        for (i, tick) in after[..3].iter().enumerate() {
            assert_eq!(live.workers()[i].tick, *tick + 1);
        }
        assert!(live.actor(5).journey.is_none());

        // The camp clock and route clock are independent. Force a moving
        // obstacle even between successive slices of a replacement route.
        for interval in [1, 2, 4, 8, 12] {
            let mut g = start.clone();
            let mut route = Planning::travel_for(g.clone(), b, 5, goal);
            for slice in 1..=512 {
                if let Poll::Ready(status) = route.advance_live(&mut g) {
                    assert_eq!(status, Ok(()), "clock interval {interval}, slice {slice}");
                    break;
                }
                if slice % interval == 0 {
                    route.tick_camp(&mut g)
                }
            }
            assert_eq!(g.actor(5).phase, Phase::Travelling);
        }
        for delay in 0..16 {
            let mut g = start.clone();
            let mut route = Planning::travel_for(g.clone(), b, 5, goal);
            assert!(route.advance_live(&mut g).is_pending());
            for _ in 0..delay {
                g.tick_camp();
            }
            let latest = g.workers().map(Clone::clone);
            assert_eq!(commit(&mut route, &mut g), Ok(()), "delay {delay}");
            assert_eq!(g.actor(5).phase, Phase::Travelling);
            assert_eq!(g.workers()[..3], latest[..3].iter().collect::<Vec<_>>());
        }
    }

    #[test]
    fn later_traveller_yields_then_crosses_the_same_point() {
        let b = Body::new(0, 2048.).unwrap();
        let mut g = Logging::new(District::new(b, 42, 0).unwrap());
        let origin = g.district.centre;
        let goal = |x, z| Some(crate::globe::settlement::offset(origin, x, z).up());
        assert!(finish(g.travel_sliced(b, 5, goal(-10., 42.))));
        assert!(finish(g.travel_sliced(b, 2, goal(0., 32.))));
        for _ in 0..400 {
            g.tick()
        }
        assert!(finish(g.travel_sliced(b, 5, goal(10., 42.))));
        assert!(finish(g.travel_sliced(b, 2, goal(0., 52.))));
        let mut waited = false;
        for _ in 0..100 {
            let previous = g.actor(2).location;
            g.tick();
            let later = g.actor(2);
            let earlier = g.actor(5);
            assert!(later.location.distance(earlier.location).unwrap() >= 0.7 - 1e-8);
            if later.phase == Phase::Travelling && previous == later.location {
                assert_eq!(earlier.phase, Phase::Travelling);
                waited = true;
            }
        }
        assert!(waited);
        assert_eq!(g.actor(2).phase, Phase::Stationed);
        assert_eq!(g.actor(5).phase, Phase::Stationed);
    }

    #[test]
    fn four_crossing_trips_build_retarget_and_return_independently() {
        let b = Body::new(0, 2048.).unwrap();
        let mut g = Logging::new(District::new(b, 42, 0).unwrap());
        let target = |x| crate::globe::settlement::offset(g.district.centre, x, 55.).up();
        let goals = [target(15.), target(5.), target(-5.), target(-15.)];
        let revised = target(25.);
        let tick = |g: &mut Logging| {
            g.tick();
            for (i, u) in g.workers().iter().enumerate() {
                for v in &g.workers()[..i] {
                    assert!(u.location.distance(v.location).unwrap() >= 0.7 - 1e-8);
                }
            }
        };
        for i in [3, 1, 2, 0] {
            let mut job = Planning::travel_for(g.clone(), b, i as u32 + 2, Some(goals[i]));
            commit(&mut job, &mut g).unwrap();
        }
        for _ in 0..20 {
            tick(&mut g)
        }
        let before = g.workers().map(Clone::clone);
        let mut duplicate = Planning::travel_for(g.clone(), b, 3, Some(goals[0]));
        assert!(commit(&mut duplicate, &mut g).is_err());
        assert_eq!(before, g.workers().map(Clone::clone));
        let mut build = Planning::place(
            g.clone(),
            b,
            Plot {
                at: [13., 12.],
                yaw: 0.,
                airfield: false,
            },
        );
        commit(&mut build, &mut g).unwrap();
        let mut change = Planning::travel_for(g.clone(), b, 3, Some(revised));
        commit(&mut change, &mut g).unwrap();
        for _ in 0..500 {
            tick(&mut g)
        }
        for (i, w) in g.workers().iter().enumerate() {
            assert_eq!(w.phase, Phase::Stationed);
            let goal = if i == 1 { revised } else { goals[i] };
            assert!(
                w.location
                    .up()
                    .iter()
                    .zip(goal)
                    .all(|(a, b)| (a - b).abs() < 1e-8)
            );
        }
        for i in [4, 2, 5, 3] {
            let mut recall = Planning::travel_for(g.clone(), b, i, None);
            commit(&mut recall, &mut g).unwrap();
            assert_eq!(g.actor(i as usize).phase, Phase::Recalling);
            if i == 4 {
                for _ in 0..250 {
                    tick(&mut g)
                }
                assert_eq!(g.actor(4).phase, Phase::Idle);
                assert_eq!(g.priority.len(), 3);
            }
        }
        for _ in 0..500 {
            tick(&mut g)
        }
        assert!(g.priority.is_empty());
        assert!(
            g.workers()
                .iter()
                .all(|w| w.phase == Phase::Idle && w.journey.is_none())
        );
    }

    fn commit(job: &mut Planning, g: &mut Logging) -> Result<(), Failure> {
        loop {
            if let Poll::Ready(status) = job.advance_live(g) {
                return status;
            }
        }
    }

    #[test]
    fn live_search_preserves_work_on_cancel_retarget_and_build() {
        let b = Body::new(1, 384.).unwrap();
        let mut g = Logging::new(District::new(b, 2, 7).unwrap());
        let target = g.district.centre.advance(275.).unwrap().up();
        assert!(g.assign(b, 2, Some(11)));
        let mut cancelled = Planning::travel_for(g.clone(), b, 5, Some(target));
        assert!(cancelled.advance_live(&mut g).is_pending());
        for _ in 0..50 {
            g.tick_camp()
        }
        drop(cancelled);
        assert!(g.actor(5).journey.is_none());
        let mut route = Planning::travel_for(g.clone(), b, 5, Some(target));
        assert!(route.advance_live(&mut g).is_pending());
        for _ in 0..200 {
            g.tick_camp();
            if g.worker().wood > 0 {
                break;
            }
        }
        let delivered = g.worker().clone();
        assert_eq!(delivered.wood, 10);
        commit(&mut route, &mut g).unwrap();
        assert_eq!(g.worker(), &delivered);
        assert_eq!(g.actor(5).wood, 10);
        assert_eq!(g.actor(5).tick, 0);
        for _ in 0..10 {
            g.tick()
        }
        let old = g.actor(5).journey;
        let mut rejected = Planning::travel_for(g.clone(), b, 5, Some([0.; 3]));
        g.tick_camp();
        let latest = g.worker().clone();
        assert_eq!(commit(&mut rejected, &mut g), Err(Failure::Access));
        assert_eq!(g.actor(5).journey, old);
        assert_eq!(g.worker(), &latest);
        let plot = Plot {
            at: [0., 26.],
            yaw: 0.,
            airfield: false,
        };
        let mut building = Planning::place(g.clone(), b, plot);
        for _ in 0..5 {
            g.tick_camp()
        }
        let latest = g.worker().clone();
        commit(&mut building, &mut g).unwrap();
        assert_eq!(g.plots(), &[plot]);
        assert_eq!(g.worker(), &latest);
        assert_eq!(g.actor(5).tick, 10);
        assert!(g.actor(5).journey.is_some());
    }

    #[test]
    fn stale_foundation_and_destination_are_rejected_without_rollback() {
        let body = Body::new(0, 2048.).unwrap();
        let mut g = Logging::new(District::new(body, 42, 0).unwrap());
        let at = [13., 12.];
        assert!(g.walk(body, 4, at));
        let plot = Plot {
            at,
            yaw: 0.,
            airfield: false,
        };
        let mut build = Planning::place(g.clone(), body, plot);
        let goal = g.district.position(at).unwrap().up();
        let mut travel = Planning::travel_for(g.clone(), body, 5, Some(goal));
        assert!(g.clone().place(body, plot).is_ok());
        assert!(finish(g.clone().travel_sliced(body, 5, Some(goal))));
        for _ in 0..200 {
            g.tick_camp()
        }
        assert!(dist(g.actor(4).at, at) < 1e-6);
        assert_eq!(commit(&mut build, &mut g), Err(Failure::Occupied));
        assert_eq!(commit(&mut travel, &mut g), Err(Failure::Access));
        assert!(dist(g.actor(4).at, at) < 1e-6);
        assert!(g.plots().is_empty());
        assert!(g.actor(5).journey.is_none());
    }

    #[test]
    fn each_scout_keeps_its_identity_through_retarget_recall_and_work() {
        let body = Body::new(0, 2048.).unwrap();
        for slot in 2..=5 {
            let mut game = Logging::new(District::new(body, 42, 0).unwrap());
            let other = if slot == 2 { 3 } else { 2 };
            let original = game.workers().map(Clone::clone);
            let goal = game.district.centre.advance(550.).unwrap().up();
            assert!(!finish(game.travel_sliced(body, slot, Some([0.; 3]))));
            assert_eq!(game.slot, 2);
            assert!(finish(game.travel_sliced(body, slot, Some(goal))));
            for _ in 0..50 {
                game.tick()
            }
            let before = game.workers().map(Clone::clone);
            assert!(!finish(game.travel_sliced(body, other, None)));
            assert!(!finish(game.travel_sliced(body, other, Some(goal))));
            assert!(!game.patrol_for(body, other, [0., 70.]));
            assert!(!game.walk(body, slot, [0., -13.]));
            assert_eq!(before, game.workers().map(Clone::clone));
            let next = game.district.centre.advance(420.).unwrap().up();
            assert!(finish(game.travel_sliced(body, slot, Some(next))));
            let i = slot as usize - 2;
            assert!(game.workers()[i].journey.unwrap().travelled > 10.);
            assert!(finish(game.travel_sliced(body, slot, None)));
            for _ in 0..200 {
                game.tick()
            }
            assert_eq!(game.slot, 2);
            assert!(dist(game.workers()[i].at, original[i].at) < 1e-6);
            assert!(game.patrol_for(body, slot, [0., 48.]));
            assert!(!game.patrol_for(body, other, [0., 51.]));
            for _ in 0..500 {
                game.tick()
            }
            assert_eq!(game.slot, 2);
            for (j, w) in game.workers().into_iter().enumerate() {
                if j != i {
                    assert_eq!(w, &original[j])
                } else {
                    assert!(w.patrol.is_some());
                    assert_eq!(w.phase, Phase::Idle)
                }
            }
            assert!(game.walk(body, slot, [-1., -13.]));
            assert!(game.assign(body, other, Some(11)));
        }
    }

    #[test]
    fn recall_avoids_an_occupied_start() {
        let body = Body::new(0, 2048.).unwrap();
        let mut game = Logging::new(District::new(body, 42, 0).unwrap());
        let spawn = game.worker().at;
        assert!(game.walk(body, 2, [-7., -12.]));
        for _ in 0..50 {
            game.tick()
        }
        assert!(game.walk(body, 3, spawn));
        for _ in 0..50 {
            game.tick()
        }
        assert!(game.travel(body, Some(game.district.centre.advance(550.).unwrap().up())));
        for _ in 0..20 {
            game.tick()
        }
        assert!(game.travel(body, None));
        for _ in 0..200 {
            game.tick()
        }
        assert_eq!(game.worker().phase, Phase::Idle);
        assert!(dist(game.worker().at, game.district.fixed[3].0) < 1e-6);
    }

    #[test]
    fn crossing_walks_and_simultaneous_logging() {
        for (id, radius, seed, seat) in [(0, 2048., 42, 0), (1, 384., 2, 7)] {
            let body = Body::new(id, radius).unwrap();
            let mut game = Logging::new(District::new(body, seed, seat).unwrap());
            let goals = [[-4.625, -14.75], [-7.125, -14.75]];
            assert!(game.walk(body, 2, goals[0]));
            assert!(game.walk(body, 3, goals[1]));
            assert!(game.assign(body, 5, Some(6)));
            for _ in 0..250 {
                game.tick();
                let w = game.workers();
                for (i, u) in w.iter().enumerate() {
                    for v in &w[..i] {
                        assert!(u.location.distance(v.location).unwrap() >= 0.7 - 1e-8)
                    }
                }
                if w[0].wood >= 10 {
                    break;
                }
            }
            for (w, goal) in game.workers().iter().zip(goals) {
                assert_eq!(w.phase, Phase::Idle);
                assert!(dist(w.at, goal) < 1e-7);
                assert_eq!(w.walk, None);
            }
            assert!(game.worker().wood >= 10)
        }
    }

    #[test]
    fn refused_walk_keeps_job_and_loaded_walk_needs_delivery() {
        let body = Body::new(0, 2048.).unwrap();
        let mut game = Logging::new(District::new(body, 42, 0).unwrap());
        assert!(game.assign(body, 2, Some(11)));
        for _ in 0..200 {
            game.tick();
            if game.worker().load == 4 {
                break;
            }
        }
        let saved = game.worker().clone();
        assert_eq!(saved.load, 4);
        for at in [
            [f64::NAN, 0.],
            [19., 0.],
            [-6.5, 0.],
            [-3., -10.],
            game.actor(3).at,
        ] {
            assert!(!game.walk(body, 2, at));
            assert_eq!(game.worker(), &saved)
        }
        assert!(!game.walk(body, 6, [0., -13.]));
        assert!(!game.walk(Body::new(1, 384.).unwrap(), 2, [0., -13.]));
        assert!(game.walk(body, 2, [12., 11.]));
        game.tick();
        assert!(game.assign(body, 2, None));
        let at = game.worker().at;
        game.tick();
        assert_eq!(game.worker().at, at);
        assert!(game.walk(body, 2, [11.3, 11.4]));
        for _ in 0..120 {
            game.tick()
        }
        assert!(dist(game.worker().at, [11.3, 11.4]) < 1e-7);
        assert_eq!((game.worker().wood, game.worker().load), (0, 4));
        assert!(game.assign(body, 2, None));
        for _ in 0..200 {
            game.tick()
        }
        assert_eq!((game.worker().wood, game.worker().load), (4, 0));
        assert_eq!(game.worker().stock[11], 496);
    }

    #[test]
    fn new_foundation_invalidates_a_walking_goal() {
        let body = Body::new(0, 2048.).unwrap();
        let mut game = Logging::new(District::new(body, 42, 0).unwrap());
        let at = [13., 12.];
        assert!(game.walk(body, 4, at));
        game.tick();
        game.place(
            body,
            Plot {
                at,
                yaw: 0.,
                airfield: false,
            },
        )
        .unwrap();
        game.tick();
        assert_eq!(game.actor(4).phase, Phase::Blocked);
        assert!(!game.walk(body, 4, at));
        assert!(game.walk(body, 4, [0., -13.5]));
        for _ in 0..100 {
            game.tick()
        }
        assert!(dist(game.actor(4).at, [0., -13.5]) < 1e-7)
    }

    #[test]
    fn two_workers_finish_one_tree_without_duplicating_the_last_log() {
        let body = Body::new(0, 2048.).unwrap();
        let mut game = Logging::new(District::new(body, 42, 0).unwrap());
        let [x, z] = game.district.fixed[23].0;
        game.state.stock[11] = 3;
        game.state.at = [x + 1.3, z];
        game.state.location = game.address(game.state.at);
        game.helpers[0].state.at = [x, z + 1.3];
        game.helpers[0].state.location = game.address(game.helpers[0].state.at);
        for id in 2..4 {
            assert!(game.assign(body, id, Some(11)))
        }
        for _ in 0..100 {
            game.tick();
            if game.state.stock[11] == 0 {
                break;
            }
        }
        assert_eq!(game.state.stock[11], 0);
        assert!(game.state.load > 0 && game.helpers[0].state.load > 0);
        assert_eq!(game.state.load + game.helpers[0].state.load, 3);
        for id in 2..4 {
            assert!(game.assign(body, id, None))
        }
        for _ in 0..400 {
            if !game.active() {
                break;
            }
            game.tick()
        }
        assert_eq!(game.state.wood, 3);
        assert!(!game.active());
        assert!(!game.assign(body, 3, Some(11)));
    }

    #[test]
    fn local_walk_finishes_while_another_citizen_is_away() {
        let body = Body::new(0, 2048.).unwrap();
        let mut game = Logging::new(District::new(body, 42, 0).unwrap());
        let target = [-4.625, -14.75];
        assert!(game.walk(body, 2, target));
        assert!(game.patrol_for(body, 5, [0., 83.]));
        for _ in 0..160 {
            game.tick();
        }
        assert_eq!(game.worker().phase, Phase::Idle);
        assert!(dist(game.worker().at, target) < 1e-7);
        assert_eq!(game.workers()[3].phase, Phase::Exploring);
    }

    #[test]
    fn new_camp_orders_preserve_the_scout_and_cargo() {
        let body = Body::new(0, 2048.).unwrap();
        for scout in 2..=5 {
            for patrol in [true, false] {
                let mut g = Logging::new(District::new(body, 42, 0).unwrap());
                if patrol {
                    assert!(g.patrol_for(body, scout, [0., 83.]));
                } else {
                    let goal = g.district.centre.advance(550.).unwrap().up();
                    assert!(finish(g.travel_sliced(body, scout, Some(goal))));
                }
                for _ in 0..35 {
                    g.tick()
                }
                let i = scout as usize - 2;
                let before = g.workers()[i].clone();
                assert!(!g.assign(body, scout, None));
                assert!(!g.assign(body, scout, Some(11)));
                assert!(!g.walk(body, scout, [0., -13.]));
                for id in (2..=5).filter(|&id| id != scout) {
                    assert!(!g.assign(body, id, Some(TREES)));
                    assert!(g.walk(body, id, [0., -13.]));
                    assert!(g.assign(body, id, None));
                    assert!(g.assign(body, id, Some([11, 10, 8, 6][id as usize - 2])));
                    assert_eq!(&before, g.workers()[i]);
                    assert_eq!(g.slot, if patrol { scout as usize } else { 2 });
                }
                let mut stopped = [false; 4];
                for _ in 0..300 {
                    g.tick();
                    for (j, done) in stopped.iter_mut().enumerate() {
                        if !*done && g.workers()[j].load == 10 {
                            assert!(g.assign(body, j as u32 + 2, None));
                            *done = true;
                        }
                    }
                    if g.worker().wood == 30 {
                        break;
                    }
                }
                assert_eq!(g.worker().wood, 30);
                assert_ne!(g.workers()[i].phase, Phase::Idle);
                if !patrol {
                    assert!(finish(g.travel_sliced(body, scout, None)))
                }
                for _ in 0..650 {
                    g.tick()
                }
                assert!(!g.active());
                assert_eq!(g.slot, 2);
                assert!(
                    g.workers()
                        .iter()
                        .all(|w| w.wood == 30 && w.load == 0 && w.phase == Phase::Idle)
                );
            }
        }
    }

    #[test]
    fn harvesting_while_scouting() {
        let body = Body::new(0, 2048.).unwrap();
        for scout in 2..=5 {
            for patrol in [true, false] {
                let mut g = Logging::new(District::new(body, 42, 0).unwrap());
                for (id, tree) in (2..=5).zip([11, 10, 8, 6]) {
                    if id != scout {
                        assert!(g.assign(body, id, Some(tree)));
                    }
                }
                for _ in 0..15 {
                    g.tick()
                }
                if patrol {
                    assert!(g.patrol_for(body, scout, [0., 83.]));
                } else {
                    let goal = g.district.centre.advance(550.).unwrap().up();
                    assert!(finish(g.travel_sliced(body, scout, Some(goal))));
                }
                let mut delivered = false;
                for t in 0..1000 {
                    if !patrol && t == 400 {
                        assert!(finish(g.travel_sliced(body, scout, None)))
                    }
                    g.tick();
                    let workers = g.workers();
                    for (i, w) in workers.iter().enumerate() {
                        assert_eq!(w.stock, workers[0].stock);
                        assert_eq!(w.wood, workers[0].wood);
                        for other in &workers[..i] {
                            assert!(
                                w.location.distance(other.location).unwrap() >= 2. * PERSON - 1e-6
                            );
                        }
                    }
                    assert_eq!(
                        workers.iter().map(|w| w.load).sum::<u32>()
                            + workers[0].wood
                            + workers[0].stock.iter().sum::<u32>(),
                        6000
                    );
                    if workers[scout as usize - 2].phase == Phase::Idle {
                        break;
                    }
                    delivered |= workers[0].wood >= 10;
                }
                assert!(delivered, "slot {scout} patrol {patrol}");
                assert_eq!(g.slot, 2);
                assert_eq!(g.workers()[scout as usize - 2].phase, Phase::Idle);
                assert!(g.assign(body, scout, Some(11)));
            }
        }
    }

    #[test]
    fn shared_grove() {
        for (id, radius, seed, seat) in [(0, 2048., 42, 0), (1, 384., 2, 7)] {
            let body = Body::new(id, radius).unwrap();
            let mut game = Logging::new(District::new(body, seed, seat).unwrap());
            for (slot, tree) in [11, 10, 8, 6].into_iter().enumerate() {
                assert!(game.assign(body, slot as u32 + 2, Some(tree)))
            }
            assert!(!game.assign(body, 6, Some(0)));
            let mut returning = [false; 4];
            for t in 0..800 {
                game.tick();
                let workers = game.workers();
                for (i, w) in workers.iter().enumerate() {
                    assert_eq!(w.stock, workers[0].stock);
                    assert_eq!(w.wood, workers[0].wood);
                    assert_ne!(w.phase, Phase::Blocked, "worker {i} tick {t}");
                    for other in &workers[..i] {
                        assert!(w.location.distance(other.location).unwrap() >= 2. * PERSON - 1e-6)
                    }
                }
                assert_eq!(
                    workers.iter().map(|w| w.load).sum::<u32>()
                        + workers[0].wood
                        + workers[0].stock.iter().sum::<u32>(),
                    6000
                );
                for (i, stopped) in returning.iter_mut().enumerate() {
                    if !*stopped && game.workers()[i].load == 10 {
                        assert!(game.assign(body, i as u32 + 2, None));
                        *stopped = true
                    }
                }
                if !game.active() {
                    break;
                }
            }
            assert_eq!(returning, [true; 4]);
            assert_eq!(game.worker().wood, 40);
            assert!(game.workers().iter().all(|w| w.phase == Phase::Idle));
        }
    }
}
