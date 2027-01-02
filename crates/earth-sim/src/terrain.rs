//! Continuous terrain for new scenarios. Existing river and plains saves keep
//! their original generators. Horizontal coordinates and heights are metres.
mod arena;
pub(crate) use arena::housing_edge;
pub use arena::{arena_radius, barracks_radius, housing_radius, housing_tag};
pub mod expedition;
pub mod features;
pub mod fields;
pub mod fleet;
mod harbor;
mod resources;
pub(crate) use resources::large_camp;
pub mod scouting;
pub mod sites;
pub(crate) mod travel;
pub use resources::RESOURCE_VERSION;
pub use travel::terrain_slice_limit;
pub const VERSION: u32 = 4;
// Save files and invitations refer to these widths by index. Append only.
const WIDTH: [f64; 10] = [
    128., 160., 208., 272., 352., 448., 768., 1024., 2048., 3072.,
];

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn terrain_size_count() -> u32 {
    WIDTH.len() as u32
}

const RING: [[f64; 2]; 8] = [
    [0., 1.],
    [1., 1.],
    [1., 0.],
    [1., -1.],
    [0., -1.],
    [-1., -1.],
    [-1., 0.],
    [-1., 1.],
];

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u32)]
pub enum Kind {
    Continental,
    Mediterranean,
    Highlands,
    Plains,
    LargeIslands,
    SmallIslands,
    Tournament,
}
const KINDS: [Kind; 7] = [
    Kind::Continental,
    Kind::Mediterranean,
    Kind::Highlands,
    Kind::Plains,
    Kind::LargeIslands,
    Kind::SmallIslands,
    Kind::Tournament,
];

#[derive(Debug)]
pub struct Terrain {
    pub kind: Kind,
    pub width: f64,
    pub starts: Vec<[f64; 2]>,
    pub climate: u32,
    plateau_radius: f64,
    valleys: bool,
    /// Revision 7 and later: landmarks, dunes, woods and herds.
    vivid: bool,
    landmarks: features::Landmarks,
    seed: u32,
    travel: std::sync::Mutex<travel::Edges>,
}

// Separate coordinate hashes keep terrain independent of evaluation order.
pub(crate) fn mix(mut x: u32) -> u32 {
    x = (x ^ (x >> 16)).wrapping_mul(0x7feb352d);
    x = (x ^ (x >> 15)).wrapping_mul(0x846ca68b);
    x ^ (x >> 16)
}

fn noise(seed: u32, x: f64, z: f64) -> f64 {
    let ramp = |v: f64| {
        let t = v - v.floor();
        t * t * (3. - 2. * t)
    };
    let (u, v) = (ramp(x), ramp(z));
    let (i, j) = (x.floor() as i32, z.floor() as i32);
    let at = |a: i32, b: i32| {
        f64::from(mix(seed
            ^ (a as u32).wrapping_mul(0x9e3779b9)
            ^ (b as u32).wrapping_mul(0x85ebca6b)))
            / f64::from(u32::MAX)
            * 2.
            - 1.
    };
    let row = |b| at(i, b) * (1. - u) + at(i + 1, b) * u;
    row(j) * (1. - v) + row(j + 1) * v
}

// Keep revision 3 saves visually stable. In revision 4 the second
// climate test is conditional, with a separate draw for winter.
fn climate(seed: u32, revision: u32) -> Option<u32> {
    let first = mix(seed ^ 0x434c494d);
    match revision {
        3 => Some(match first % 10 {
            0 => 1,
            1 => 2,
            _ => 0,
        }),
        4 => {
            let below = |draw: u32, pct: u64| u64::from(draw) * 100 < (pct << 32);
            Some(if below(first, 55) {
                0
            } else if below(mix(seed ^ 0x57494e54), 45) {
                1
            } else {
                2
            })
        }
        7 => {
            let below = |draw: u32, pct: u64| u64::from(draw) * 100 < (pct << 32);
            let second = mix(seed ^ 0x42494f4d);
            Some(if below(first, 40) {
                0
            } else if below(second, 35) {
                1
            } else if below(second, 65) {
                2
            } else {
                3
            })
        }
        _ => None,
    }
}

impl Terrain {
    pub fn new(kind: u32, size: u32, seats: u32, seed: u32) -> Option<Self> {
        Self::with_revision(kind, size, seats, seed, VERSION)
    }

    pub fn with_revision(
        kind: u32,
        size: u32,
        seats: u32,
        seed: u32,
        revision: u32,
    ) -> Option<Self> {
        // Only new continental maps need extra level building ground.
        // Old saves and authored scenarios keep their original shorelines.
        let wide = matches!(revision, 5..=7) && matches!(size, 8 | 9);
        let climate = match revision {
            5 | 6 if wide => climate(seed, VERSION),
            7 if !wide => None,
            _ => climate(seed, revision),
        }?;
        let kind = *KINDS.get(kind as usize)?;
        let width = *WIDTH.get(size as usize)?;
        if !(1..=8).contains(&seats) {
            return None;
        }
        let rotation = mix(seed ^ 0x54524e31) % 8;
        let radius = if kind == Kind::Tournament && size == 0 {
            0.4
        } else {
            0.33
        };
        let starts = (0..seats)
            .map(|p| {
                RING[((rotation + (p * 8 + seats / 2) / seats) % 8) as usize]
                    .map(|v| v * width * radius)
            })
            .collect();
        let mut map = Self {
            kind,
            width,
            starts,
            climate,
            valleys: wide && revision >= 6,
            vivid: revision == 7,
            landmarks: Default::default(),
            plateau_radius: if wide { 26. } else { 11.5 },
            seed,
            travel: Default::default(),
        };
        if map.vivid {
            map.raise_landmarks();
        }
        Some(map)
    }

    fn ceiling(&self) -> f64 {
        if self.vivid {
            130.
        } else if self.valleys {
            48.
        } else {
            20.
        }
    }

    /// The shoreline is the zero contour. Negative heights are submerged.
    pub fn height(&self, x: f64, z: f64) -> Option<f64> {
        let half = self.width / 2.;
        if !x.is_finite() || !z.is_finite() || x.abs() > half || z.abs() > half {
            return None;
        }
        let (raw, distance, plateau) = self.relief(x, z);
        // A flat starting area with a smooth transition to natural terrain.
        // Blend high ground over a longer distance than the narrow beaches.
        // Fade before the midpoint between towns, where the nearest seat changes.
        let span = 3.
            + ((self.width * 0.15 - self.plateau_radius).clamp(5., 24.) - 3.)
                * (raw / 4.).clamp(0., 1.);
        let t = ((distance - self.plateau_radius) / span).clamp(0., 1.);
        if t == 1. {
            return Some(raw.clamp(-6., self.ceiling()));
        }
        Some(plateau + (raw.clamp(-6., self.ceiling()) - plateau) * (t * t * (3. - 2. * t)))
    }

    /// Raw elevation, distance to the nearest start and its plateau height.
    /// The caller checks map bounds before sampling.
    fn relief(&self, x: f64, z: f64) -> (f64, f64, f64) {
        use Kind::*;
        let half = self.width / 2.;
        let (u, v) = (x / half, z / half);
        let hill = noise(self.seed, u * 5., v * 5.);
        let detail = noise(self.seed ^ 0x46494e45, u * 17., v * 17.);
        let rough = hill * 0.75 + detail * 0.25;
        let mut nearest = f64::INFINITY;
        let mut plateau = 2.;
        let mut shore = f64::INFINITY;
        for &[a, b] in &self.starts {
            let (dx, dz) = ((x - a) / half, (z - b) / half);
            let d = dx * dx + dz * dz;
            if d < nearest {
                nearest = d;
                plateau = match self.kind {
                    Continental => 5.,
                    Mediterranean => ((a * a + b * b).sqrt() / half - 0.44) * 21.,
                    Highlands => 10.,
                    Plains => 2.,
                    _ => 3.,
                };
            }
            shore = shore.min(if self.kind == SmallIslands {
                dx * dx * 1.6 + dz * dz
            } else {
                d
            });
        }
        let distance = nearest.sqrt() * half;
        let raw = match self.kind {
            Continental => (0.87 - u.abs().max(v.abs()) + rough * 0.09) * 28.,
            Mediterranean => ((u * u + v * v).sqrt() - 0.44 + rough * 0.1) * 21.,
            Highlands => 10. + rough * 9.5,
            Plains => 2. + rough * 1.4,
            LargeIslands | SmallIslands | Tournament => {
                let radius = match self.kind {
                    LargeIslands => 0.29,
                    SmallIslands => 0.22,
                    _ => 0.26,
                };
                let mut coast = radius - shore.sqrt() + rough * 0.03;
                if self.kind == SmallIslands {
                    let offset = hill * 0.07;
                    coast =
                        coast.max(0.13 - ((u - offset).powi(2) + v * v).sqrt() + detail * 0.025);
                }
                coast * 28.
            }
        };
        let raw = if self.valleys && raw > 0. {
            self.valley_height(x, z, raw, distance)
        } else {
            raw
        };
        let raw = if self.vivid && raw > 0. {
            let dunes = if self.climate == 2 {
                self.dunes(x, z, raw, distance)
            } else {
                0.
            };
            self.landmarks.height(x, z, raw + dunes)
        } else {
            raw
        };
        (raw, distance, plateau)
    }

    // Long crescent dunes with a gentle windward side.
    fn dunes(&self, x: f64, z: f64, base: f64, distance: f64) -> f64 {
        let ease = |v: f64| {
            let t = v.clamp(0., 1.);
            t * t * (3. - 2. * t)
        };
        let bend = 2.4 * noise(self.seed ^ 0x44554e45, x / 90., z / 90.);
        let phase = (x * 0.83 + z * 0.56) / 46. + bend;
        let t = phase - phase.floor();
        let crest = if t < 0.72 {
            ease(t / 0.72)
        } else {
            ease((1. - t) / 0.28)
        };
        let field = ease(noise(self.seed ^ 0x53414e44, x / 260., z / 260.) * 1.6 + 0.35);
        // Keep the future residential quarter level enough to build on.
        let open = if distance < 230. {
            ease((distance - 46.) / 60.) * ease((self.quarter_distance(x, z) - 30.) / 60.)
        } else {
            1.
        };
        3.1 * crest * field * open * ease((base - 1.4) / 3.)
    }

    // Broad folds with smaller rock spurs. Keep coastal shallows and the
    // level town core intact. Channel crossings are land in the same height
    // field used for navigation, placement and drawing.
    fn valley_height(&self, x: f64, z: f64, base: f64, distance: f64) -> f64 {
        use Kind::*;
        let ease = |v: f64| {
            let t = v.clamp(0., 1.);
            t * t * (3. - 2. * t)
        };
        let warp = noise(self.seed ^ 0x52494447, x / 110., z / 110.);
        let ridge =
            (1. - (noise(self.seed ^ 73, x / 168. + warp * 0.23, z / 145.) * 2.7).abs()).max(0.);
        let strength = match self.kind {
            Plains => 1.3,
            Highlands => 32.,
            _ => 18.,
        };
        let fold =
            strength * ridge * ridge * (0.78 + 0.22 * noise(self.seed ^ 509, x / 28., z / 28.));
        let ground = base + fold * ease((distance - 36.) / 72.) * ease((base - 0.8) / 3.);
        if !matches!(self.kind, Continental | Mediterranean) {
            return ground;
        }
        let channel = 0.16 * self.width
            + 65. * noise(self.seed ^ 83, 0.5, z / 156.)
            + 13. * noise(self.seed ^ 17, 0.5, z / 46.);
        let bank = (x.abs() - channel).abs();
        let bed = ((bank - 9.) * 0.27).max(-3.);
        let ford = 1. - ease(((z - (z / 210.).round() * 210.).abs() - 7.) / 11.);
        let floor = bed.max(-3. + 3.8 * ford);
        let incised = floor + (ground - floor) * ease((bank - 10.) / 68.);
        ground.min(incised)
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn terrain_version_for(size: u32) -> u32 {
    if matches!(size, 8 | 9) { 7 } else { VERSION }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn terrain_version() -> u32 {
    VERSION
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn resource_version() -> u32 {
    RESOURCE_VERSION
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn march_limits_follow_the_number_of_nodes() {
        assert_eq!(terrain_slice_limit(7), 31);
        assert_eq!(terrain_slice_limit(8), 127);
        assert_eq!(terrain_slice_limit(9), 287);
        assert_eq!(terrain_slice_limit(terrain_size_count()), 0);
        assert_eq!(terrain_slice_limit(u32::MAX), 0);
    }

    #[test]
    fn climate_streams_and_legacy_maps() {
        let mut counts = [0usize; 3];
        for seed in 0..100_000 {
            counts[climate(seed, VERSION).unwrap() as usize] += 1;
        }
        println!("climate 0..100000: {counts:?}");
        for (observed, expected) in counts.into_iter().zip([55000, 20250, 24750]) {
            assert!(observed.abs_diff(expected) < 600);
        }
        for kind in 0..7 {
            for seed in [0, 5, 17, 42, 73, u32::MAX] {
                let old = Terrain::with_revision(kind, 0, 2, seed, 3).unwrap();
                let new = Terrain::new(kind, 0, 2, seed).unwrap();
                assert_eq!(old.starts, new.starts);
                assert_eq!(old.spawn_rows(), new.spawn_rows());
                for x in [-61., 0., 26.] {
                    assert_eq!(old.height(x, 4.), new.height(x, 4.));
                }
                assert_eq!(
                    old.climate,
                    if seed == 5 || seed == u32::MAX { 2 } else { 0 }
                );
            }
        }
        for revision in [0, 1, 2, 5, u32::MAX] {
            assert!(Terrain::with_revision(0, 0, 2, 0, revision).is_none());
        }
    }

    #[test]
    fn all_starts_are_dry_separate_and_reachable_on_foot() {
        for kind in 0..7 {
            for size in 0..terrain_size_count() {
                for seats in 1..=8 {
                    for seed in [0, 42, u32::MAX] {
                        let map = Terrain::new(kind, size, seats, seed).unwrap();
                        for (i, &[x, z]) in map.starts.iter().enumerate() {
                            for &[a, b] in &map.starts[..i] {
                                assert!((a - x).hypot(b - z) > 32.)
                            }
                            for [dx, dz] in RING {
                                for step in 0..=10 {
                                    let t = f64::from(step) / 2.;
                                    assert!(map.height(x, z).unwrap() > 0.);
                                    assert_eq!(
                                        map.height(x + dx * t, z + dz * t),
                                        map.height(x, z)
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
    fn tournament_boundary_and_dry_inland_maps() {
        for size in 0..terrain_size_count() {
            for kind in [2, 3, 6] {
                let map = Terrain::new(kind, size, 8, 42).unwrap();
                for i in -40i32..=40 {
                    for j in -40i32..=40 {
                        let h = map
                            .height(
                                f64::from(i) * map.width / 80.,
                                f64::from(j) * map.width / 80.,
                            )
                            .unwrap();
                        if kind != 6 {
                            assert!(h > 0.)
                        } else if i.abs().max(j.abs()) == 40 && size > 0 {
                            assert!(h < 0.)
                        }
                    }
                }
                if kind == 6 && size == 0 {
                    assert!(map.height(0., map.width / 2.).unwrap() > 0.)
                }
            }
        }
    }
    #[test]
    fn malformed_requests_have_no_terrain() {
        for args in [
            (7, 0, 1),
            (0, terrain_size_count(), 1),
            (0, 0, 0),
            (0, 0, 9),
        ] {
            assert!(Terrain::new(args.0, args.1, args.2, 0).is_none())
        }
        let map = Terrain::new(1, 0, 2, 0).unwrap();
        for x in [f64::NAN, f64::INFINITY, -64.01, 64.01] {
            assert_eq!(map.height(x, 0.), None)
        }
    }
}

#[cfg(target_arch = "wasm32")]
pub(crate) mod wasm {
    thread_local! {
        static SHORE_SITES:RefCell<Vec<[f64;5]>>=const{RefCell::new(Vec::new())};
        static PIER_SITES:RefCell<Vec<[f64;2]>>=const{RefCell::new(Vec::new())};
        static PIERS:RefCell<Vec<[f64;3]>>=const{RefCell::new(Vec::new())};
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_piers(count: usize) -> *mut f64 {
        PIER_SITES.with_borrow_mut(|rows| {
            rows.resize(count, [0.; 2]);
            rows.as_mut_ptr().cast()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_shore_sites(count: usize) -> *mut f64 {
        SHORE_SITES.with_borrow_mut(|rows| {
            rows.resize(count, [0.; 5]);
            rows.as_mut_ptr().cast()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_prepare_piers(ferry: bool, hunter: u32, shore: bool) {
        use super::travel::Lane;
        let lane = if ferry {
            Lane::hull(hunter)
        } else {
            Lane::Motor
        };
        PIERS.with_borrow_mut(|out| {
            out.clear();
            with_land(|map| {
                PIER_SITES.with_borrow(|sites| {
                    for &site in sites {
                        map.lane_obstacles(site, out, lane);
                    }
                });
                if shore {
                    SHORE_SITES.with_borrow(|sites| {
                        for &site in sites {
                            lane.shore_site(site, out);
                        }
                    });
                }
            });
        });
    }

    // Called after terrain_prepare_piers for this boat only.
    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_moored(x: f64, z: f64, turn: f64, wide: bool, hunter: u32) {
        use super::travel::Lane;
        let lane = if wide {
            Lane::hull(hunter)
        } else {
            Lane::Motor
        };
        PIERS.with_borrow_mut(|rows| {
            rows.push(super::travel::passing::moored_ship(x, z, turn, lane))
        });
    }

    pub(crate) fn with_piers<T>(enabled: bool, f: impl FnOnce(&[[f64; 3]]) -> T) -> T {
        if !enabled {
            return f(&[]);
        }
        PIERS.with_borrow(|rows| f(rows))
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn motor_leg_clear(x: f64, z: f64, u: f64, v: f64) -> bool {
        with_piers(true, |piers| {
            super::travel::motor_clear([x, z], [u, v], piers)
                && crate::navigation::clear([u, v], [u, v], piers, false)
        })
    }

    pub(crate) fn with_land<T>(f: impl FnOnce(&Terrain) -> T) -> Option<T> {
        ACTIVE.with_borrow(|t| t.as_ref().map(f))
    }

    // Retain these obstacles for synchronous joins after the leader's search.
    pub(crate) fn land_blocks(rows: &[[f64; 3]], skip: [usize; 2]) {
        BLOCKS.with_borrow_mut(|out| {
            out.clear();
            out.extend(
                rows.iter()
                    .enumerate()
                    .filter_map(|(i, row)| (!skip.contains(&i)).then_some(*row)),
            );
        });
    }

    thread_local! {
        static BLOCKS:RefCell<Vec<[f64;3]>>=const{RefCell::new(Vec::new())};
        static PATH:RefCell<Vec<[f64;2]>>=const{RefCell::new(Vec::new())};
    }
    thread_local! {
        static GOAL:RefCell<[f64;2]>=const{RefCell::new([0.;2])};
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn fleet_plan() -> u32 {
        crate::planning::decide(|fleet: &fleet::Fleet| {
            ACTIVE.with_borrow(|terrain| terrain.as_ref().map(|t| fleet.plan(t)))
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn field_site() -> u32 {
        crate::planning::decide(|plan: &fields::Plots| {
            crate::vision::with_mask(|mask| {
                ACTIVE.with_borrow(|terrain| plan.choose(mask, terrain.as_ref()))
            })
        })
    }

    // The host supplies only the lead unit, base and optional patrol clock.
    #[unsafe(no_mangle)]
    pub extern "C" fn scout_goal(
        x: f64,
        z: f64,
        ox: f64,
        oz: f64,
        generated: bool,
        river: bool,
        patrol: bool,
        tick: u32,
        id: u32,
    ) -> *const f64 {
        let scout = scouting::Scout {
            position: [x, z],
            origin: [ox, oz],
            patrol: patrol.then_some((tick, id)),
        };
        let goal = crate::vision::with_mask(|mask| {
            if generated {
                ACTIVE.with_borrow(|t| scout.generated(mask, t.as_ref()?))
            } else {
                Some(scout.frontier(mask, river))
            }
        });
        goal.map_or(std::ptr::null(), |p| {
            GOAL.with_borrow_mut(|out| {
                *out = p;
                out.as_ptr()
            })
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_surface(x: f64, z: f64, r: f64, water: bool) -> bool {
        ACTIVE.with_borrow(|t| t.as_ref().is_some_and(|t| t.surface([x, z], r, water)))
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_runway(x: f64, z: f64, yaw: f64, revision: u32) -> bool {
        if !yaw.is_finite() || yaw.abs() > std::f64::consts::PI {
            return false;
        }
        let (s, c) = yaw.sin_cos();
        // Cover the full width, including the outermost corners. Preserve
        // the single row of samples used by older saves.
        let layout = crate::placement::Runway::new(revision);
        let half = layout.half as i32;
        let rows = if revision == 4 { 5 } else { 1 };
        ACTIVE.with_borrow(|t| {
            t.as_ref().is_some_and(|t| {
                (-half..half).all(|i| {
                    let u = f64::from(i) + 0.5;
                    (0..rows).all(|row| {
                        let v = layout.center + f64::from(row - rows / 2) * 1.6;
                        t.site([x + c * u + s * v, z - s * u + c * v], 0.95)
                    })
                })
            })
        })
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_house(x: f64, z: f64) -> bool {
        ACTIVE.with_borrow(|t| t.as_ref().is_some_and(|t| t.house([x, z])))
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_barracks(x: f64, z: f64) -> bool {
        ACTIVE.with_borrow(|t| t.as_ref().is_some_and(|t| t.barracks([x, z])))
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_arena(x: f64, z: f64) -> bool {
        ACTIVE.with_borrow(|t| t.as_ref().is_some_and(|t| t.arena([x, z])))
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_site(x: f64, z: f64, r: f64) -> bool {
        ACTIVE.with_borrow(|t| t.as_ref().is_some_and(|t| t.site([x, z], r)))
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_segment(x: f64, z: f64, u: f64, v: f64, water: bool) -> bool {
        ACTIVE.with_borrow(|t| t.as_ref().is_some_and(|t| t.segment([x, z], [u, v], water)))
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_breach(
        x: f64,
        z: f64,
        tx: f64,
        tz: f64,
        range: f64,
        hostile: usize,
    ) -> i32 {
        ACTIVE
            .with_borrow(|t| {
                BLOCKS.with_borrow(|blocks| {
                    t.as_ref()?
                        .breach_target([x, z], [tx, tz], range, blocks, hostile)
                })
            })
            .map_or(-1, |i| i as i32)
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_rescue(sx: f64, sz: f64, x: f64, z: f64) -> *const f64 {
        let Some(stop) = ACTIVE.with_borrow(|t| t.as_ref()?.rescue_stop([sx, sz], [x, z])) else {
            return std::ptr::null();
        };
        PATH.with_borrow_mut(|path| {
            path.clear();
            path.push(stop);
            path.as_ptr().cast()
        })
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_relief(
        sx: f64,
        sz: f64,
        x: f64,
        z: f64,
        guarded: bool,
    ) -> *const f64 {
        let Some(stop) =
            ACTIVE.with_borrow(|t| t.as_ref()?.relief_route([sx, sz], [x, z], guarded))
        else {
            return std::ptr::null();
        };
        PATH.with_borrow_mut(|path| {
            path.clear();
            path.push(stop);
            path.as_ptr().cast()
        })
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_expedition(
        x: f64,
        z: f64,
        attempt: u32,
        guarded: bool,
        docked: bool,
    ) -> *const f64 {
        let Some(points) = ACTIVE.with_borrow(|t| {
            if guarded {
                t.as_ref()?.ferry_expedition([x, z], attempt, docked)
            } else {
                t.as_ref()?.expedition([x, z], attempt)
            }
        }) else {
            return std::ptr::null();
        };
        PATH.with_borrow_mut(|path| {
            path.clear();
            path.extend(points);
            path.as_ptr().cast()
        })
    }
    // Copy three points before any further request using the path buffer.
    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_harbor(seat: usize, large: bool) -> *const f64 {
        let proposal = ACTIVE.with_borrow(|t| t.as_ref()?.camp_harbor(seat, large));
        PATH.with_borrow_mut(|path| {
            path.clear();
            if let Some(points) = proposal {
                path.extend(points);
                path.as_ptr().cast()
            } else {
                std::ptr::null()
            }
        })
    }

    pub(crate) fn with_field<T>(
        generated: bool,
        river: bool,
        count: usize,
        run: impl FnOnce(crate::transport::passengers::Field<'_>) -> T,
    ) -> Option<T> {
        BLOCKS.with_borrow(|blocks| {
            let blocks = blocks.get(..count)?;
            ACTIVE.with_borrow(|active| {
                let terrain = if generated {
                    Some(active.as_ref()?)
                } else {
                    None
                };
                Some(run(crate::transport::passengers::Field {
                    terrain,
                    river,
                    blocks,
                }))
            })
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn tower_landing(
        sx: f64,
        sz: f64,
        x: f64,
        z: f64,
        aboard: u32,
        river: bool,
        generated: bool,
        count: usize,
    ) -> *const f64 {
        let places = with_field(generated, river, count, |field| {
            field.tower([sx, sz], [x, z], aboard)
        })
        .flatten();
        let Some(places) = places else {
            return std::ptr::null();
        };
        PATH.with_borrow_mut(|path| {
            *path = places;
            path.as_ptr().cast()
        })
    }

    /// Reuse terrain obstacle and waypoint buffers for one atomic transfer.
    #[unsafe(no_mangle)]
    pub extern "C" fn transport_landing(
        sx: f64,
        sz: f64,
        x: f64,
        z: f64,
        aboard: u32,
        river: bool,
        generated: bool,
        count: usize,
    ) -> *const f64 {
        let places = BLOCKS.with_borrow(|blocks| {
            let obstacles = blocks.get(..count)?;
            ACTIVE.with_borrow(|active| {
                crate::transport::landing([sx, sz], [x, z], aboard, river, obstacles, |p| {
                    if generated {
                        active.as_ref().is_some_and(|t| t.surface(p, 0.35, false))
                    } else {
                        p[0].abs() <= 50. && p[1].abs() <= 50.
                    }
                })
            })
        });
        let Some(places) = places else {
            return std::ptr::null();
        };
        PATH.with_borrow_mut(|path| {
            *path = places;
            path.as_ptr().cast()
        })
    }

    /// Reuses the waypoint buffer. Copy the pair before calling terrain_path.
    #[unsafe(no_mangle)]
    pub extern "C" fn transport_approach(
        sx: f64,
        sz: f64,
        x: f64,
        z: f64,
        generated: bool,
        guarded: bool,
    ) -> *const f64 {
        let exit = if generated && guarded {
            with_piers(true, |piers| {
                with_land(|t| t.ferry_approach([sx, sz], [x, z], piers)).flatten()
            })
        } else if generated {
            ACTIVE.with_borrow(|t| t.as_ref()?.transport_approach([sx, sz], [x, z]))
        } else {
            crate::transport::river_approach([sx, sz], [x, z])
        };
        PATH.with_borrow_mut(|path| {
            path.clear();
            path.push(exit.unwrap_or([f64::NAN; 2]));
            path.as_ptr().cast()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_landing(x: f64, z: f64) -> *const f64 {
        let exit = ACTIVE.with_borrow(|t| t.as_ref()?.landing([x, z]));
        PATH.with_borrow_mut(|path| {
            path.clear();
            if let Some(p) = exit {
                path.push(p);
                path.as_ptr().cast()
            } else {
                std::ptr::null()
            }
        })
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_blocks(count: usize) -> *mut f64 {
        BLOCKS.with_borrow_mut(|b| {
            b.resize(count, [0.; 3]);
            b.as_mut_ptr().cast()
        })
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_ferry_berth(x: f64, z: f64, hunter: u32) -> bool {
        with_piers(true, |piers| {
            with_land(|t| t.hull_berth(super::travel::Lane::hull(hunter), [x, z], piers))
                .flatten()
                .is_some_and(|p| {
                    EXIT.set(p);
                    true
                })
        })
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_ferry_path(x: f64, z: f64, u: f64, v: f64, hunter: u32) -> i32 {
        store_path(with_piers(true, |piers| {
            with_land(|t| t.hull_route(super::travel::Lane::hull(hunter), [x, z], [u, v], piers))
                .flatten()
        }))
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_landing_path(x: f64, z: f64, u: f64, v: f64) -> i32 {
        store_path(with_piers(true, |piers| {
            with_land(|t| {
                let (path, goal) =
                    t.approach_route([x, z], [u, v], super::travel::Lane::Ferry, piers)?;
                EXIT.set(goal);
                Some(path)
            })
            .flatten()
        }))
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_firing_path(
        x: f64,
        z: f64,
        u: f64,
        v: f64,
        reach: f64,
        hunter: u32,
    ) -> i32 {
        store_path(with_piers(true, |piers| {
            with_land(|t| {
                let (path, goal) = t.firing_route(
                    super::travel::Lane::hull(hunter),
                    [x, z],
                    [u, v],
                    reach,
                    piers,
                )?;
                EXIT.set(goal);
                Some(path)
            })
            .flatten()
        }))
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_ferry_leg(x: f64, z: f64, u: f64, v: f64, hunter: u32) -> bool {
        with_land(|t| t.hull_leg([x, z], [u, v], super::travel::Lane::hull(hunter)))
            .unwrap_or(false)
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_motor_berth(x: f64, z: f64, guarded: bool) -> bool {
        with_piers(guarded, |piers| {
            with_land(|map| map.berth_among([x, z], piers))
                .flatten()
                .is_some()
        })
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_motor_service(
        x: f64,
        z: f64,
        u: f64,
        v: f64,
        dock: bool,
        guarded: bool,
    ) -> i32 {
        with_piers(guarded, |piers| {
            store_path(ACTIVE.with_borrow(|t| {
                let map = t.as_ref()?;
                let goal = if dock {
                    map.berth_among([u, v], piers)
                } else {
                    map.school_among([u, v], piers)
                }?;
                EXIT.set(goal);
                map.motor_route([x, z], goal, piers)
            }))
        })
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_motor_path(x: f64, z: f64, u: f64, v: f64, guarded: bool) -> i32 {
        with_piers(guarded, |piers| {
            store_path(ACTIVE.with_borrow(|t| t.as_ref()?.motor_route([x, z], [u, v], piers)))
        })
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_path(x: f64, z: f64, u: f64, v: f64, water: bool) -> i32 {
        let result = ACTIVE.with_borrow(|t| {
            BLOCKS.with_borrow(|blocks| t.as_ref()?.path([x, z], [u, v], water, blocks))
        });
        store_path(result)
    }
    fn store_path(result: Option<Vec<[f64; 2]>>) -> i32 {
        PATH.with_borrow_mut(|p| {
            if let Some(points) = result {
                *p = points;
                p.len() as i32
            } else {
                p.clear();
                -1
            }
        })
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_march(x: f64, z: f64, u: f64, v: f64, completed: u32) -> i32 {
        let result = ACTIVE.with_borrow(|t| {
            let Some(map) = t.as_ref() else {
                return Some(None);
            };
            BLOCKS.with_borrow(|blocks| map.march_slice([x, z], [u, v], blocks, completed))
        });
        PATH.with_borrow_mut(|path| {
            path.clear();
            match result {
                None => -2,
                Some(None) => -1,
                Some(Some(points)) => {
                    *path = points;
                    path.len() as i32
                }
            }
        })
    }

    // Synchronous batch only, before another operation replaces PATH or BLOCKS.
    thread_local! { static EXIT:RefCell<[f64;2]>=const{RefCell::new([0.;2])}; }
    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_join(x: f64, z: f64, u: f64, v: f64) -> usize {
        let result = ACTIVE.with_borrow(|t| {
            let map = t.as_ref()?;
            PATH.with_borrow(|p| {
                BLOCKS.with_borrow(|blocks| map.join_march(p, [x, z], [u, v], blocks))
            })
        });
        if let Some((count, exit)) = result {
            EXIT.set(exit);
            count
        } else {
            0
        }
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_exit() -> *const f64 {
        EXIT.with_borrow(|p| p.as_ptr())
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_waypoints() -> *const f64 {
        PATH.with_borrow(|p| p.as_ptr().cast())
    }
    use super::*;
    use std::cell::RefCell;
    // Keep the last two terrain masks for alternating multiplayer rooms.
    thread_local! {static PREVIOUS:RefCell<Option<Terrain>>=const{RefCell::new(None)};}
    thread_local! {static ACTIVE:RefCell<Option<Terrain>>=const{RefCell::new(None)};}

    thread_local! {static SPAWNS:RefCell<Vec<f64>>=const{RefCell::new(Vec::new())};}

    pub(crate) fn active<T>(read: impl FnOnce(&Terrain) -> T) -> Option<T> {
        ACTIVE.with_borrow(|t| t.as_ref().map(read))
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_rows(large: bool) -> usize {
        ACTIVE.with_borrow(|active| {
            SPAWNS.with_borrow_mut(|rows| {
                *rows = active
                    .as_ref()
                    .map(|map| map.camp_rows(large))
                    .unwrap_or_default();
                rows.len()
            })
        })
    }
    // Read exactly terrain_rows() doubles before the next request.
    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_ptr() -> *const f64 {
        SPAWNS.with_borrow(|rows| rows.as_ptr())
    }

    // One active terrain per WASM instance. Clear it on a rejected request.
    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_open(kind: u32, size: u32, seats: u32, seed: u32) -> f64 {
        terrain_open_revision(kind, size, seats, seed, VERSION)
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_open_revision(
        kind: u32,
        size: u32,
        seats: u32,
        seed: u32,
        revision: u32,
    ) -> f64 {
        ACTIVE.with_borrow_mut(|current| {
            let Some(next) = Terrain::with_revision(kind, size, seats, seed, revision) else {
                *current = None;
                return 0.;
            };
            let width = next.width;
            let matches = |t: &Terrain, next: &Terrain| {
                t.kind == next.kind
                    && t.width == width
                    && t.starts == next.starts
                    && t.seed == next.seed
                    && t.climate == next.climate
                    && t.valleys == next.valleys
                    && t.vivid == next.vivid
                    && t.plateau_radius == next.plateau_radius
            };
            if !current.as_ref().is_some_and(|t| matches(t, &next)) {
                PREVIOUS.with_borrow_mut(|previous| {
                    if previous.as_ref().is_some_and(|t| matches(t, &next)) {
                        std::mem::swap(current, previous);
                    } else {
                        *previous = current.replace(next);
                    }
                });
            }
            width
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_height(x: f64, z: f64) -> f64 {
        ACTIVE.with_borrow(|current| {
            current
                .as_ref()
                .and_then(|t| t.height(x, z))
                .unwrap_or(f64::NAN)
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_start(player: usize, axis: usize) -> f64 {
        ACTIVE.with_borrow(|current| {
            current
                .as_ref()
                .and_then(|t| t.starts.get(player)?.get(axis))
                .copied()
                .unwrap_or(f64::NAN)
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn terrain_climate() -> u32 {
        ACTIVE.with_borrow(|current| current.as_ref().map_or(u32::MAX, |t| t.climate))
    }
}
