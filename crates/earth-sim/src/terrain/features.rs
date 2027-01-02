//! Landmarks of revision 7: mountains, volcanoes and table mountains with
//! cliffs, ramps and waterfalls. Their closed rock faces are analytic discs
//! and rings, so walkable land always surrounds them and ramps lead up.
use super::{Kind as Landscape, Terrain, mix, noise};
use std::f64::consts::{PI, TAU};

const CELL: f64 = 64.;
const WALL: f64 = 3.5;
/// Half width of a walkable ramp. Its flanks are as steep as the cliff.
const RAMP: f64 = 7.;
const FLANK: f64 = 3.5;
const POOL: f64 = 9.;
const POOL_OFFSET: f64 = 8.5;
const CRATER: f64 = 15.;
pub const ROW: usize = 12;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u32)]
pub enum Shape {
    Mountain,
    Volcano,
    Mesa,
}

#[derive(Clone, Debug)]
pub struct Feature {
    pub shape: Shape,
    pub at: [f64; 2],
    /// Beyond this distance the terrain is unchanged.
    pub reach: f64,
    /// Foot radius of a mountain, mean edge radius of a mesa.
    pub radius: f64,
    pub rise: f64,
    /// Mean height of the old ground. A mesa levels its surroundings to it.
    pub base: f64,
    pub ramps: [f64; 2],
    pub fall: Option<f64>,
    seed: u32,
}

struct Draw(u32);
impl Draw {
    fn next(&mut self) -> f64 {
        self.0 = self.0.wrapping_add(0x9e3779b9);
        f64::from(mix(self.0)) / 4294967296.
    }
}

fn ease(v: f64) -> f64 {
    let t = v.clamp(0., 1.);
    t * t * (3. - 2. * t)
}
fn turn(a: f64, b: f64) -> f64 {
    (a - b + PI).rem_euclid(TAU) - PI
}

impl Feature {
    /// Radius of the cliff edge. Broad bays and spurs, continuous around the turn.
    pub fn edge(&self, angle: f64) -> f64 {
        let (s, c) = libm::sincos(angle);
        self.radius
            * (1.
                + 0.15 * noise(self.seed, 5. + 1.3 * c, 5. + 1.3 * s)
                + 0.05 * noise(self.seed ^ 91, 9. + 4. * c, 9. + 4. * s))
    }
    fn slope_length(&self) -> f64 {
        self.rise / 0.3
    }
    pub fn pool(&self) -> Option<[f64; 2]> {
        let angle = self.fall?;
        let d = self.edge(angle) + WALL + POOL_OFFSET;
        let (s, c) = libm::sincos(angle);
        Some([self.at[0] + c * d, self.at[1] + s * d])
    }

    fn height(&self, x: f64, z: f64, ground: f64) -> f64 {
        let (dx, dz) = (x - self.at[0], z - self.at[1]);
        let d = (dx * dx + dz * dz).sqrt();
        if d >= self.reach {
            return ground;
        }
        match self.shape {
            Shape::Mountain => {
                let fold = 1. - (noise(self.seed, x / 31., z / 31.) * 2.).abs();
                let rock = noise(self.seed ^ 7, x / 9.5, z / 9.5);
                let t = (1. - d / self.radius).max(0.);
                let body = t.powf(1.45) * (0.7 + 0.3 * fold) + 0.05 * rock * ease(t * 3.);
                ground + self.rise * body.max(0.)
            }
            Shape::Volcano => {
                let angle = libm::atan2(dz, dx);
                let gully = (9. * angle + 2. * noise(self.seed, x / 20., z / 20.)).sin();
                let t = (1. - d.max(CRATER) / self.radius).max(0.);
                let cone = t.powf(1.3) * (1. + 0.05 * gully * ease((d - CRATER) / 12.));
                let bowl = if d < CRATER {
                    let u = d / CRATER;
                    13. * (1. - u * u)
                } else {
                    0.
                };
                ground + self.rise * cone - bowl
            }
            Shape::Mesa => {
                let angle = libm::atan2(dz, dx);
                let edge = self.edge(angle);
                let ground = ground + (self.base - ground) * ease((self.reach - d) / 26.);
                let crown = self.base + self.rise;
                let top =
                    crown + 0.5 * noise(self.seed ^ 3, x / 17., z / 17.) * ease((edge - d) / 8.);
                let wall = 1. - ease((d - edge) / WALL);
                // Fallen rock at the foot of the cliff.
                let scree = 1.6
                    * (1. - ease((d - edge) / 9.))
                    * (1. + noise(self.seed ^ 5, x / 4., z / 4.));
                let mut h = ground + scree;
                h += (top - h).max(0.) * wall;
                for ramp in self.ramps {
                    let (along, aside) = self.ramp(dx, dz, ramp);
                    if along < 0. {
                        continue;
                    }
                    let u = (along - self.edge(ramp) + 6.) / self.slope_length();
                    let path = crown + (ground - crown) * u.clamp(0., 1.);
                    let inside = 1. - ease((aside - RAMP) / FLANK);
                    h += (path - h) * inside * (1. - ease((u - 1.) * 4.));
                }
                if let (Some(fall), Some([px, pz])) = (self.fall, self.pool()) {
                    // A shallow brook runs from the spring to the edge.
                    let (along, aside) = self.ramp(dx, dz, fall);
                    if along > 0. && d < edge {
                        h -= 0.5 * (1. - ease((aside - 1.) / 1.6)) * ease(along / 4.);
                    }
                    let p = ((x - px).powi(2) + (z - pz).powi(2)).sqrt()
                        * (1. + 0.2 * noise(self.seed ^ 11, x / 5., z / 5.));
                    let bed = (ground - 1.1).max(0.35);
                    h += (bed - h).min(0.) * (1. - ease((p - POOL + 3.) / 5.)) * (1. - wall);
                }
                h
            }
        }
    }

    /// Distance along a ramp axis and distance from that axis.
    fn ramp(&self, dx: f64, dz: f64, angle: f64) -> (f64, f64) {
        let (s, c) = libm::sincos(angle);
        (dx * c + dz * s, (dz * c - dx * s).abs())
    }

    /// Faces too steep for anyone on foot, including hot craters.
    fn blocks(&self, x: f64, z: f64) -> bool {
        let (dx, dz) = (x - self.at[0], z - self.at[1]);
        let d = (dx * dx + dz * dz).sqrt();
        match self.shape {
            Shape::Mountain => d < 0.56 * self.radius,
            Shape::Volcano => d < 0.6 * self.radius,
            Shape::Mesa => {
                if d >= self.reach {
                    return false;
                }
                let edge = self.edge(libm::atan2(dz, dx));
                let mut wall = d > edge - 0.8 && d < edge + WALL + 0.6;
                for ramp in self.ramps {
                    let (along, aside) = self.ramp(dx, dz, ramp);
                    if along < 0. {
                        continue;
                    }
                    let u = (along - self.edge(ramp) + 6.) / self.slope_length();
                    if aside < RAMP - 0.5 && u < 1.2 {
                        return false;
                    }
                    // Flanks stay closed while they stand above a low step.
                    if d > edge && aside < RAMP + FLANK && u < 1. - 1.5 / self.rise {
                        wall = true;
                    }
                }
                wall
            }
        }
    }
}

#[derive(Debug, Default)]
pub(super) struct Landmarks {
    pub list: Vec<Feature>,
    cells: Vec<Vec<u8>>,
    stride: usize,
    half: f64,
}

impl Landmarks {
    fn at(&self, x: f64, z: f64) -> impl Iterator<Item = &Feature> {
        let axis = |v: f64| (((v + self.half) / CELL).max(0.) as usize).min(self.stride.max(1) - 1);
        self.cells
            .get(axis(z) * self.stride + axis(x))
            .into_iter()
            .flatten()
            .map(|&i| &self.list[i as usize])
    }
    pub fn height(&self, x: f64, z: f64, ground: f64) -> f64 {
        // Reaches never overlap, so at most one changes this point.
        self.at(x, z).fold(ground, |h, f| f.height(x, z, h))
    }
    pub fn blocks(&self, x: f64, z: f64) -> bool {
        self.at(x, z).any(|f| f.blocks(x, z))
    }
    pub fn near(&self, x: f64, z: f64, span: f64) -> bool {
        debug_assert!(span < 16.);
        self.at(x, z)
            .any(|f| (x - f.at[0]).hypot(z - f.at[1]) < f.reach + span)
    }
    fn index(&mut self, width: f64) {
        self.half = width / 2.;
        self.stride = (width / CELL).ceil() as usize;
        self.cells = vec![Vec::new(); self.stride * self.stride];
        for (i, f) in self.list.iter().enumerate() {
            let r = f.reach + 16.;
            let axis = |v: f64| (((v + self.half) / CELL).max(0.) as usize).min(self.stride - 1);
            for j in axis(f.at[1] - r)..=axis(f.at[1] + r) {
                for k in axis(f.at[0] - r)..=axis(f.at[0] + r) {
                    self.cells[j * self.stride + k].push(i as u8);
                }
            }
        }
    }
}

impl Terrain {
    /// Place landmarks on dry ground, clear of towns and of each other. The
    /// dry ring around each keeps the connections of the original map.
    pub(super) fn raise_landmarks(&mut self) {
        let target = self.width * self.width / (2048. * 2048.)
            * match self.kind {
                Landscape::Highlands => 20.,
                Landscape::Continental => 15.,
                Landscape::Mediterranean | Landscape::Plains => 12.,
                Landscape::LargeIslands | Landscape::Tournament => 8.,
                Landscape::SmallIslands => 5.,
            };
        let target = target as usize;
        // Small islands have no space for the full belt around a town.
        let clear = if matches!(
            self.kind,
            Landscape::LargeIslands | Landscape::SmallIslands | Landscape::Tournament
        ) {
            52.
        } else {
            95.
        };
        let mut draw = Draw(self.seed ^ 0x4c414e44);
        let mut list: Vec<Feature> = Vec::new();
        let mut volcanoes = 0;
        let mut mountains = 0;
        for attempt in 0..target * 60 {
            if list.len() >= target {
                break;
            }
            let [x, z] = [draw.next(), draw.next()].map(|u| (u - 0.5) * (self.width - 60.));
            let pick = draw.next();
            let rise = draw.next();
            let size = draw.next();
            let [a, b, c, side] = [draw.next(), draw.next(), draw.next(), draw.next()];
            // Islands offer less room. Shrink late attempts for all maps.
            let small = if attempt > target * 25 { 0.66 } else { 1. };
            // The islet between the small islands is a good place for a volcano.
            let islet = self.kind == Landscape::SmallIslands && attempt < 40;
            let (x, z, small) = if islet {
                (x * 0.06, z * 0.06, 0.55)
            } else {
                (x, z, small)
            };
            let shape = if islet || (volcanoes * 9 < list.len() + 4 && pick < 0.3) {
                Shape::Volcano
            } else if pick < 0.5 && mountains * 5 < list.len() * 2 + 4 {
                Shape::Mountain
            } else {
                Shape::Mesa
            };
            let (radius, rise) = match shape {
                Shape::Mountain => (small * (78. + 46. * size), small * (46. + 30. * rise)),
                Shape::Volcano => (small * (88. + 24. * size), small * (46. + 16. * rise)),
                Shape::Mesa => (small * (42. + 26. * size), 10. + 8. * rise),
            };
            let reach = if shape == Shape::Mesa {
                radius * 1.2 + rise / 0.3 + 4.
            } else {
                radius
            };
            let limit = self.width / 2. - reach - 14.;
            if x.abs().max(z.abs()) > limit
                || (clear > 60. && self.quarter(x, z, reach))
                || self
                    .starts
                    .iter()
                    .any(|[u, v]| (x - u).hypot(z - v) < reach + clear)
                || list
                    .iter()
                    .any(|f| (x - f.at[0]).hypot(z - f.at[1]) < reach + f.reach + 14.)
            {
                continue;
            }
            let mut low = f64::INFINITY;
            let mut high = f64::NEG_INFINITY;
            let mut sum = 0.;
            let rings = [(1.1, 72), (0.8, 48), (0.5, 32), (0.2, 12)];
            let mut count = 0.;
            for (share, steps) in rings {
                for i in 0..steps {
                    let (s, c) = libm::sincos(TAU * f64::from(i) / f64::from(steps));
                    let h = self.relief(x + c * reach * share, z + s * reach * share).0;
                    low = low.min(h);
                    high = high.max(h);
                    sum += h;
                    count += 1.;
                }
            }
            if low < 1.2 || (shape == Shape::Mesa && high - low > 24.) {
                continue;
            }
            let first = a * TAU;
            let second = first + PI + (b - 0.5) * 1.1;
            // The waterfall faces away from both ramps.
            let middle = first + turn(second, first) / 2. + if side < 0.5 { PI } else { 0. };
            let fall = (shape == Shape::Mesa && self.climate != 2 && c < 0.8).then_some(middle);
            volcanoes += usize::from(shape == Shape::Volcano);
            mountains += usize::from(shape == Shape::Mountain);
            list.push(Feature {
                shape,
                at: [x, z],
                reach,
                radius,
                rise,
                base: sum / count,
                ramps: [first, second],
                fall,
                seed: mix(self.seed ^ (attempt as u32).wrapping_mul(0x9e3779b9)),
            });
        }
        self.landmarks.list = list;
        self.landmarks.index(self.width);
    }

    pub fn features(&self) -> &[Feature] {
        &self.landmarks.list
    }
    /// Steep rock. Ships and aircraft are unaffected.
    pub fn cliff(&self, x: f64, z: f64) -> bool {
        self.landmarks.blocks(x, z)
    }

    /// [shape, x, z, reach, radius, rise, top, ramp, ramp, pool x, pool z, fall].
    /// Without a waterfall the last value is NaN.
    pub fn feature_rows(&self) -> Vec<[f64; ROW]> {
        self.features()
            .iter()
            .map(|f| {
                let [px, pz] = f.pool().unwrap_or([0.; 2]);
                [
                    f64::from(f.shape as u32),
                    f.at[0],
                    f.at[1],
                    f.reach,
                    f.radius,
                    f.rise,
                    f.base + f.rise,
                    f.ramps[0],
                    f.ramps[1],
                    px,
                    pz,
                    f.fall.unwrap_or(f64::NAN),
                ]
            })
            .collect()
    }
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::RefCell;
    thread_local! {static ROWS:RefCell<Vec<[f64;ROW]>>=const{RefCell::new(Vec::new())};}
    // SAFETY: unique exports. Copy the rows before the next call.
    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_features() -> usize {
        let rows = crate::terrain::wasm::active(|t| t.feature_rows()).unwrap_or_default();
        ROWS.with_borrow_mut(|out| {
            *out = rows;
            out.len()
        })
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_feature_ptr() -> *const f64 {
        ROWS.with_borrow(|out| out.as_ptr().cast())
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_feature_edge(index: usize, angle: f64) -> f64 {
        crate::terrain::wasm::active(|t| t.features().get(index).map(|f| f.edge(angle)))
            .flatten()
            .unwrap_or_default()
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_cliff(x: f64, z: f64) -> bool {
        crate::terrain::wasm::active(|t| t.cliff(x, z)).unwrap_or_default()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn landmarks_are_varied_dry_and_clear_of_towns() {
        let mut shapes = [0; 3];
        let mut falls = 0;
        for kind in 0..7 {
            for seed in [0, 7, 42, 99, u32::MAX] {
                let map = Terrain::with_revision(kind, 8, 8, seed, 7).unwrap();
                let list = map.features();
                print!("{kind}/{seed}:{} ", list.len());
                assert!(kind > 3 || list.len() >= 5, "{kind} {seed}: {}", list.len());
                for f in list {
                    shapes[f.shape as usize] += 1;
                    falls += usize::from(f.fall.is_some());
                    assert!(
                        map.starts
                            .iter()
                            .all(|[x, z]| (x - f.at[0]).hypot(z - f.at[1]) > f.reach + 50.)
                    );
                    for i in 0..256 {
                        let (s, c) = libm::sincos(TAU * f64::from(i) / 256.);
                        // The surrounding ring is open land and meets the old ground.
                        let p = [f.at[0] + c * f.reach, f.at[1] + s * f.reach];
                        assert!(map.surface(p, 0.4, false), "{kind} {seed} {f:?}");
                        for share in [0.1, 0.3, 0.5, 0.7, 0.9] {
                            let h = map.height(
                                f.at[0] + c * f.reach * share,
                                f.at[1] + s * f.reach * share,
                            );
                            assert!(h.unwrap() > 0.3, "{kind} {seed} {f:?} {h:?}");
                        }
                    }
                }
            }
        }
        println!("mountains, volcanoes, mesas: {shapes:?}, waterfalls: {falls}");
        assert!(shapes.iter().all(|&n| n > 20) && falls > 20);
    }

    #[test]
    fn cliffs_close_the_wall_and_ramps_lead_to_the_top() {
        let mut checked = 0;
        for seed in [3, 42, 77] {
            let map = Terrain::with_revision(0, 8, 2, seed, 7).unwrap();
            for f in map.features() {
                let outside = |angle: f64| {
                    let (s, c) = libm::sincos(angle);
                    [f.at[0] + c * (f.reach + 2.), f.at[1] + s * (f.reach + 2.)]
                };
                if f.shape != Shape::Mesa {
                    assert!(!map.surface(f.at, 0., false));
                    continue;
                }
                checked += 1;
                assert!(map.surface(f.at, 2., false));
                // Every direct climb outside the ramps is refused.
                for i in 0..180 {
                    let angle = TAU * f64::from(i) / 180.;
                    let edge = f.edge(angle);
                    if f.ramps.iter().all(|r| {
                        (turn(angle, *r)).sin().abs() * edge > RAMP + FLANK + 2.
                            || turn(angle, *r).abs() > PI / 2.
                    }) {
                        assert!(!map.segment(f.at, outside(angle), false));
                    }
                }
                for ramp in f.ramps {
                    assert!(map.segment(outside(ramp), f.at, false), "{seed} {f:?}");
                    // The ramp itself stays walkable: under 45 percent.
                    let (s, c) = libm::sincos(ramp);
                    for i in 0..(f.reach as usize - 27) {
                        let h = |d: f64| map.height(f.at[0] + c * d, f.at[1] + s * d).unwrap();
                        let d = i as f64;
                        assert!((h(d + 1.) - h(d)).abs() < 0.6, "{seed} {d} {f:?}");
                    }
                }
                let town = map.starts[0];
                assert!(map.path(town, f.at, false, &[]).is_some());
            }
        }
        assert!(checked >= 5, "{checked}");
    }

    #[test]
    fn earlier_revisions_have_no_landmarks() {
        for revision in [3, 4, 5, 6] {
            let map = Terrain::with_revision(0, 8, 2, 42, revision).unwrap();
            assert!(map.features().is_empty() && !map.cliff(100., 100.));
        }
    }
}
