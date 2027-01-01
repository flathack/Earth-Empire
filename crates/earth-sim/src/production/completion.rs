//! Resolve only the first order of a site. The host applies its effects
//! immediately so a later site sees newly occupied exits in the same tick.
use super::production_left;
use crate::{
    fishing::{boat_water, dock_exit},
    host_length,
    navigation::{Obstacle, Point},
    terrain::{Terrain, travel::Lane},
};

// Since revision 7 only visible contacts reach the exit planner. Older
// yards retain their original fallback for unfiltered foreign vessels.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn launch_reserve(
    revision: u32,
    owned: bool,
    ocean_yard: bool,
    wide: bool,
    hunter: bool,
    ocean: bool,
) -> f64 {
    if revision >= 7 || revision >= 2 && owned {
        return if ocean {
            Lane::Ocean
        } else if hunter {
            Lane::Hunter
        } else if wide {
            Lane::Ferry
        } else {
            Lane::Motor
        }
        .turn();
    }
    if ocean_yard {
        return if ocean { Lane::Ocean } else { Lane::Ferry }.turn();
    }
    0.
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Job {
    Land,
    Boat,
    MotorBoat,
    Ferry,
    Warship,
    Research,
    Age,
    FishingRefit,
    FerryRefit,
    FleetRefit,
    HunterRefit,
    Upgrade,
}
#[derive(Debug, PartialEq)]
pub enum Completion {
    Waiting(u32),
    Recruit(Point),
    Launch(Point),
    Research,
    Age,
    FishingRefit,
    FerryRefit,
    FleetRefit,
    HunterRefit,
    Upgrade,
}

pub struct Site<'a> {
    pub center: Point,
    pub radius: f64,
    pub river: bool,
    pub terrain: Option<&'a Terrain>,
    // Live blockers after resolving ownership, pending blueprints and moves.
    // Land uses footprint radii. Launches only receive other hulls.
    pub obstacles: &'a [Obstacle],
}

impl Site<'_> {
    pub fn land_exit(&self, directions: &[Point; 24]) -> Option<Point> {
        let r = self.radius + 0.6;
        directions.iter().find_map(|&[dx, dz]| {
            let [x, z] = self.center;
            let p = [x + r * dx, z + r * dz];
            let legal = match self.terrain {
                Some(t) => t.surface(p, 0.35, false),
                None => {
                    p[0].abs().max(p[1].abs()) <= 50.
                        && (!self.river || p[1].abs() >= 4. || p[0].abs() < 5.)
                }
            };
            (legal
                && self
                    .obstacles
                    .iter()
                    .all(|&[a, b, size]| host_length(p[0] - a, p[1] - b) >= size + 0.36))
            .then_some(p)
        })
    }

    fn launch(&self, job: Job, piers: &[Obstacle], ocean: bool) -> Option<Point> {
        let p = match self.terrain {
            Some(t) if ocean => {
                t.hull_berth(crate::terrain::travel::Lane::Ocean, self.center, piers)?
            }
            Some(t) if job == Job::Warship && !piers.is_empty() => {
                t.hull_berth(crate::terrain::travel::Lane::Hunter, self.center, piers)?
            }
            Some(t) if job == Job::Ferry && !piers.is_empty() => {
                t.ferry_berth(self.center, piers)?
            }
            Some(t) if job == Job::MotorBoat => t.berth_among(self.center, piers)?,
            Some(t) => t
                .landing(self.center)
                .filter(|&p| t.surface(p, 0.4, true))?,
            None => {
                let [x, z] = self.center;
                let exit = dock_exit(z);
                if !self.river || !boat_water(x, exit) {
                    return None;
                }
                [x, exit]
            }
        };
        let lane = if ocean {
            Lane::Ocean
        } else {
            match job {
                Job::MotorBoat | Job::Boat => Lane::Motor,
                Job::Ferry => Lane::Ferry,
                Job::Warship if !piers.is_empty() => Lane::Hunter,
                Job::Warship => Lane::Ferry,
                _ => unreachable!(),
            }
        };
        // A zero reserve selects the historical one-metre centre check.
        self.obstacles
            .iter()
            .all(|&[a, b, size]| {
                let required = if size > 0. || ocean {
                    lane.turn() + size
                } else {
                    1.
                };
                host_length(p[0] - a, p[1] - b) >= required
            })
            .then_some(p)
    }

    pub fn tick(&self, job: Job, left: u32) -> Completion {
        use Completion as C;
        if left > 1 {
            return C::Waiting(production_left(left, false));
        }
        match job {
            Job::Land => self.land_exit(&RING).map_or(C::Waiting(1), C::Recruit),
            Job::MotorBoat | Job::Boat | Job::Ferry | Job::Warship => self
                .launch(job, &[], false)
                .map_or(C::Waiting(1), C::Launch),
            Job::Research => C::Research,
            Job::Age => C::Age,
            Job::FishingRefit => C::FishingRefit,
            Job::FerryRefit => C::FerryRefit,
            Job::FleetRefit => C::FleetRefit,
            Job::HunterRefit => C::HunterRefit,
            Job::Upgrade => C::Upgrade,
        }
    }
}

// V8 angles in the original alternating search order. Axis residuals are
// part of existing replay hashes. Relocated workers use their own bearing.
#[allow(clippy::approx_constant)] // Preserve host rounding on both sides of each axis.
const RING: [Point; 24] = [
    [1., 0.],
    [0.9659258262890683, 0.25881904510252074],
    [0.9659258262890683, -0.25881904510252074],
    [0.8660254037844387, 0.49999999999999994],
    [0.8660254037844387, -0.49999999999999994],
    [0.7071067811865476, 0.7071067811865475],
    [0.7071067811865476, -0.7071067811865475],
    [0.5000000000000001, 0.8660254037844386],
    [0.5000000000000001, -0.8660254037844386],
    [0.25881904510252074, 0.9659258262890683],
    [0.25881904510252074, -0.9659258262890683],
    [6.123233995736766e-17, 1.],
    [6.123233995736766e-17, -1.],
    [-0.25881904510252063, 0.9659258262890683],
    [-0.25881904510252063, -0.9659258262890683],
    [-0.4999999999999998, 0.8660254037844387],
    [-0.4999999999999998, -0.8660254037844387],
    [-0.7071067811865475, 0.7071067811865476],
    [-0.7071067811865475, -0.7071067811865476],
    [-0.8660254037844387, 0.49999999999999994],
    [-0.8660254037844387, -0.49999999999999994],
    [-0.9659258262890682, 0.258819045102521],
    [-0.9659258262890682, -0.258819045102521],
    [-1., 1.2246467991473532e-16],
];

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::{Cell, RefCell};
    thread_local! {
        static BLOCKS:RefCell<Vec<Obstacle>>=const{RefCell::new(Vec::new())};
        static DIRECTIONS:Cell<[Point;24]>=const{Cell::new(RING)};
        static EXIT:Cell<Point>=const{Cell::new([0.;2])};
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn exit_blocks(len: usize) -> *mut f64 {
        BLOCKS.with_borrow_mut(|rows| {
            rows.resize(len, [0.; 3]);
            rows.as_mut_ptr().cast()
        })
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn exit_angles() -> *mut f64 {
        DIRECTIONS.with(|d| d.as_ptr().cast())
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn exit_point() -> *const f64 {
        EXIT.with(|p| p.as_ptr().cast())
    }

    // Negative values count remaining ticks. Zero denotes a blocked relocation.
    #[unsafe(no_mangle)]
    pub extern "C" fn production_tick(
        tag: u32,
        left: u32,
        x: f64,
        z: f64,
        radius: f64,
        river: bool,
        generated: bool,
        len: usize,
    ) -> i32 {
        if left > 1 {
            return -(production_left(left, false) as i32);
        }
        BLOCKS.with_borrow(|blocks| {
            let resolve = |terrain: Option<&Terrain>| {
                let site = Site {
                    center: [x, z],
                    radius,
                    river,
                    terrain,
                    obstacles: &blocks[..len],
                };
                let job = match tag {
                    0 => {
                        return site.land_exit(&DIRECTIONS.with(Cell::get)).map_or(0, |p| {
                            EXIT.with(|e| e.set(p));
                            1
                        });
                    }
                    1 => Job::Land,
                    2 => Job::Boat,
                    3 => Job::Ferry,
                    4 => Job::Warship,
                    5 => Job::Research,
                    6 => Job::Age,
                    7 => Job::FishingRefit,
                    8 => Job::FerryRefit,
                    9 => Job::FleetRefit,
                    10 => Job::Upgrade,
                    11 => Job::HunterRefit,
                    12 => Job::MotorBoat,
                    13..=16 => {
                        return crate::terrain::wasm::with_piers(true, |piers| {
                            site.launch(
                                if tag >= 15 {
                                    Job::Warship
                                } else if tag == 14 {
                                    Job::Ferry
                                } else {
                                    Job::MotorBoat
                                },
                                piers,
                                tag == 16,
                            )
                            .map_or(-1, |p| {
                                EXIT.with(|e| e.set(p));
                                2
                            })
                        });
                    }
                    _ => return -1,
                };
                match site.tick(job, left) {
                    Completion::Waiting(n) => -(n as i32),
                    Completion::Recruit(p) => {
                        EXIT.with(|e| e.set(p));
                        1
                    }
                    Completion::Launch(p) => {
                        EXIT.with(|e| e.set(p));
                        2
                    }
                    Completion::Research => 3,
                    Completion::Age => 4,
                    Completion::FishingRefit => 5,
                    Completion::FerryRefit => 6,
                    Completion::FleetRefit => 7,
                    Completion::HunterRefit => 9,
                    Completion::Upgrade => 8,
                }
            };
            if generated {
                crate::terrain::wasm::with_land(|t| resolve(Some(t))).unwrap_or(if tag == 0 {
                    0
                } else {
                    -1
                })
            } else {
                resolve(None)
            }
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn continental_barracks_recruit_exits_outside_foundation_and_nearby_houses() {
        let radius = crate::terrain::barracks_radius();
        let terrain = Terrain::new(crate::terrain::Kind::Plains as u32, 8, 2, 42).unwrap();
        let site = Site {
            center: [0., 0.],
            radius,
            river: false,
            terrain: Some(&terrain),
            obstacles: &[
                [0., 0., radius],
                [10.25, 0., crate::terrain::housing_radius()],
            ],
        };
        let Completion::Recruit([x, z]) = site.tick(Job::Land, 1) else {
            panic!("expected a legal exit")
        };
        assert!((x.hypot(z) - 6.6).abs() < 1e-8);
        assert!((x - 10.25).hypot(z) >= 4.36);
    }

    #[test]
    fn release_one_recruit_only_after_space_opens() {
        let mut site = Site {
            center: [-12.25, 8.5],
            radius: 2.,
            river: true,
            terrain: None,
            obstacles: &[[-12.25, 8.5, 4.]],
        };
        assert_eq!(site.tick(Job::Land, 2), Completion::Waiting(1));
        assert_eq!(site.tick(Job::Land, 1), Completion::Waiting(1));
        assert_eq!(site.tick(Job::Age, 1), Completion::Age);
        site.obstacles = &[];
        assert_eq!(site.tick(Job::Land, 1), Completion::Recruit([-9.65, 8.5]));
        site.obstacles = &[[-9.65, 8.5, 0.35]];
        assert_eq!(
            site.tick(Job::Land, 1),
            Completion::Recruit([-12.25 + 2.6 * RING[3][0], 8.5 + 2.6 * RING[3][1]])
        );
    }
    #[test]
    fn only_own_boats_expand_the_historical_launch_check() {
        for (wide, hunter, ocean, radius) in [
            (false, false, false, 1.66),
            (true, false, false, 2.85),
            (false, true, false, 2.),
            (false, true, true, 6.65),
        ] {
            for yard in [false, true] {
                assert_eq!(launch_reserve(2, true, yard, wide, hunter, ocean), radius);
                let old = if !yard {
                    0.
                } else if ocean {
                    6.65
                } else {
                    2.85
                };
                assert_eq!(launch_reserve(1, true, yard, wide, hunter, ocean), old);
                assert_eq!(launch_reserve(2, false, yard, wide, hunter, ocean), old);
                assert_eq!(launch_reserve(6, false, yard, wide, hunter, ocean), old);
                assert_eq!(launch_reserve(7, false, yard, wide, hunter, ocean), radius);
            }
        }
    }

    #[test]
    fn launch_waits_for_a_clear_channel_and_refits_need_no_exit() {
        let mut site = Site {
            center: [15., -4.],
            radius: 2.,
            river: true,
            terrain: None,
            obstacles: &[[15.99, -1.4, 0.]],
        };
        for job in [Job::Boat, Job::Ferry, Job::Warship] {
            assert_eq!(site.tick(job, 1), Completion::Waiting(1));
        }
        assert_eq!(site.tick(Job::FerryRefit, 1), Completion::FerryRefit);
        site.obstacles = &[[16., -1.4, 0.]];
        assert_eq!(site.tick(Job::Boat, 1), Completion::Launch([15., -1.4]));
        site.river = false;
        assert_eq!(site.tick(Job::Ferry, 1), Completion::Waiting(1));
    }
}
