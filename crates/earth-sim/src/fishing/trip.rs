//! One worker's fishing order. Resolve boats in entity order so the final
//! fish and the food deposited at a dock are credited exactly once.
use super::{
    catch_with_civilization, dock_exit, vessel_speed,
    voyage::{Route, RouteChange, Voyage},
};
use crate::{
    civilization::{CIV_SPEED, civ_value},
    navigation::{Obstacle, Point},
    terrain::Terrain,
};

// Revision 6 reserves the same envelope for oars, sails and motors.
// Earlier saves gain clearance only with the first engine refit.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn fishing_lane(revision: u32, level: u32) -> bool {
    revision >= 6 || (revision >= 2 && level >= 3)
}

#[derive(Clone, Copy, Debug)]
pub enum Target {
    School(Point, u32),
    Unload(Point),
    Lost,
}

#[derive(Clone, Copy, Debug)]
pub struct Trip {
    pub position: Point,
    pub level: u32,
    pub civilian: u32,
    pub third: u32,
    pub load: u32,
    pub returning: bool,
    pub effort: u32,
    pub route: Option<Route>,
}

#[derive(Debug, PartialEq)]
pub enum Work {
    Wait,
    Finish,
    Catch {
        effort: u32,
        load: u32,
        stock: u32,
        returning: bool,
    },
    Deliver {
        food: u32,
        resume: bool,
    },
}

#[derive(Debug, PartialEq)]
pub struct Step {
    pub position: Point,
    pub route: RouteChange,
    pub work: Work,
}

fn landing(
    map: Option<&Terrain>,
    dock: Point,
    motor: bool,
    piers: &[Obstacle],
    traffic: bool,
) -> Option<Point> {
    match map {
        Some(t) if motor => t.delivery_berth(dock, piers, traffic),
        Some(t) => t.landing(dock),
        None => Some([dock[0], dock_exit(dock[1])]),
    }
}

impl Trip {
    // Prefer the nearest reachable exit, preserving entity order on ties.
    // Keep the winning route instead of running the same path search again.
    fn nearest(
        &self,
        voyage: &Voyage,
        docks: &[Point],
        motor: bool,
        piers: &[Obstacle],
        traffic: bool,
    ) -> Option<(Point, RouteChange)> {
        let mut best = None;
        let mut distance = f64::INFINITY;
        for &dock in docks {
            let Some(point) = landing(voyage.map, dock, motor, piers, traffic) else {
                continue;
            };
            let d = (self.position[0] - point[0]).powi(2) + (self.position[1] - point[1]).powi(2);
            if d < distance
                && let Some(route) = voyage.route_for(point, motor, piers)
            {
                best = Some((point, route));
                distance = d;
            }
        }
        best
    }

    /// The caller supplies live completed docks belonging to this boat's owner.
    pub fn tick(&self, map: Option<&Terrain>, target: Target, docks: &[Point]) -> Step {
        self.tick_revision(map, target, docks, 1)
    }
    pub fn tick_revision(
        &self,
        map: Option<&Terrain>,
        target: Target,
        docks: &[Point],
        revision: u32,
    ) -> Step {
        self.tick_among(map, target, docks, revision, &[])
    }
    fn tick_among(
        &self,
        map: Option<&Terrain>,
        target: Target,
        docks: &[Point],
        revision: u32,
        piers: &[Obstacle],
    ) -> Step {
        let motor = revision >= 3 && fishing_lane(revision, self.level) && map.is_some();
        let mut step = Step {
            position: self.position,
            route: RouteChange::Keep,
            work: Work::Wait,
        };
        let stock = match target {
            Target::School(_, n) => n,
            _ => 0,
        };
        if stock == 0 && self.load == 0 {
            step.work = Work::Finish;
            return step;
        }
        let home = self.returning || stock == 0;
        let voyage = Voyage {
            map,
            position: self.position,
            route: self.route,
        };
        let direct = |p| voyage.route_for(p, motor, piers).map(|route| (p, route));
        let travel = match target {
            Target::Unload(dock) => {
                landing(map, dock, motor, piers, revision >= 7).and_then(direct)
            }
            Target::School(point, _) if !home && motor => map
                .and_then(|m| m.school_among(point, piers))
                .and_then(direct),
            Target::School(point, _) if !home => direct(point),
            _ => self.nearest(&voyage, docks, motor, piers, revision >= 7),
        };
        let Some((goal, route)) = travel else {
            return step;
        };
        step.route = route;
        let speed = civ_value(self.civilian, CIV_SPEED, vessel_speed(self.level, false));
        // The motor stops are already offset from the school and the pier.
        let reach = if motor {
            0.
        } else if home {
            0.4
        } else {
            0.8
        };
        let (position, arrived) = voyage.advance(goal, reach, speed, &mut step.route);
        step.position = position;
        if !arrived {
            return step;
        }
        if home {
            step.work = Work::Deliver {
                food: self.load,
                resume: stock > 0,
            };
        } else {
            let [effort, load, stock, returning] =
                catch_with_civilization(self.effort, self.load, stock, self.third);
            step.work = Work::Catch {
                effort: effort as u32,
                load: load as u32,
                stock: stock as u32,
                returning: returning != 0.,
            };
        }
        step
    }
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::RefCell;
    thread_local! {
        static DOCKS: RefCell<Vec<Point>>=const{RefCell::new(Vec::new())};
        static RESULT: RefCell<Vec<f64>>=const{RefCell::new(Vec::new())};
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn fishing_docks(count: usize) -> *mut f64 {
        DOCKS.with_borrow_mut(|docks| {
            docks.resize(count, [0.; 2]);
            docks.as_mut_ptr().cast()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn fishing_tick(
        coastal: bool,
        x: f64,
        z: f64,
        level: u32,
        civilian: u32,
        third: u32,
        load: u32,
        returning: bool,
        effort: u32,
        kind: u32,
        tx: f64,
        tz: f64,
        stock: u32,
        port_x: f64,
        port_z: f64,
        next_x: f64,
        next_z: f64,
        revision: u32,
    ) -> *const f64 {
        let target = match kind {
            1 => Target::School([tx, tz], stock),
            2 => Target::Unload([tx, tz]),
            _ => Target::Lost,
        };
        let route = Route::saved(port_x, port_z, next_x, next_z);
        let trip = Trip {
            position: [x, z],
            level,
            civilian,
            third,
            load,
            returning,
            effort,
            route,
        };
        let advance = |terrain: Option<&Terrain>| {
            crate::terrain::wasm::with_piers(
                revision >= 5 && fishing_lane(revision, level),
                |piers| {
                    DOCKS.with_borrow(|docks| {
                        trip.tick_among(terrain, target, docks, revision, piers)
                    })
                },
            )
        };
        let step = if coastal {
            let Some(step) = crate::terrain::wasm::with_land(|map| advance(Some(map))) else {
                return std::ptr::null();
            };
            step
        } else {
            advance(None)
        };
        RESULT.with_borrow_mut(|out| {
            out.clear();
            out.extend(step.position);
            out.extend(match step.work {
                Work::Wait => [0.; 5],
                Work::Finish => [1., 0., 0., 0., 0.],
                Work::Catch {
                    effort,
                    load,
                    stock,
                    returning,
                } => [
                    2.,
                    effort.into(),
                    load.into(),
                    stock.into(),
                    returning.into(),
                ],
                Work::Deliver { food, resume } => [3., food.into(), 0., 0., resume.into()],
            });
            step.route.write(out);
            out.as_ptr()
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn early_hulls_gain_turn_clearance_only_in_new_matches() {
        for level in 0..=4 {
            assert!(fishing_lane(6, level));
            assert!(!fishing_lane(1, level));
            for revision in 2..=5 {
                assert_eq!(fishing_lane(revision, level), level >= 3);
            }
        }
        let map = Terrain::new(1, 2, 2, 42).unwrap();
        let dock = [-52.65, 4.78];
        let mut piers = vec![];
        map.pier_obstacles(dock, &mut piers);
        let berth = map.berth_among(dock, &piers).unwrap();
        for level in 0..=4 {
            let mut trip = boat();
            trip.level = level;
            trip.position = berth;
            trip.load = 7;
            let turn = trip.tick_among(Some(&map), Target::Unload(dock), &[], 6, &piers);
            assert_eq!(
                turn.work,
                Work::Deliver {
                    food: 7,
                    resume: false
                }
            );
        }
    }

    fn boat() -> Trip {
        Trip {
            position: [20., 1.4],
            level: 0,
            civilian: 0,
            third: 0,
            load: 0,
            returning: false,
            effort: 0,
            route: None,
        }
    }

    #[test]
    fn lost_school_or_dock_never_duplicates_food() {
        let mut trip = boat();
        assert_eq!(trip.tick(None, Target::Lost, &[]).work, Work::Finish);
        trip.load = 7;
        let wait = trip.tick(None, Target::Lost, &[[-20., 4.]]);
        assert_eq!(wait.position, trip.position);
        assert_eq!(wait.work, Work::Wait);
        assert_eq!(
            trip.tick(None, Target::Lost, &[[20., 4.]]).work,
            Work::Deliver {
                food: 7,
                resume: false
            }
        );
    }

    #[test]
    fn manual_destination_takes_priority_before_stable_nearest_exit() {
        let mut trip = boat();
        trip.load = 9;
        let docks = [[16., 4.], [24., 4.]];
        let first = trip.tick(None, Target::Unload(docks[1]), &docks);
        assert!(first.position[0] > 20.);
        let redirected = trip.tick(None, Target::Lost, &docks);
        assert!(redirected.position[0] < 20.);
    }

    #[test]
    fn partial_catch_conserves_stock_and_return_preserves_bonus() {
        let mut trip = boat();
        trip.third = 32;
        trip.effort = 120;
        let catch = trip.tick(None, Target::School(trip.position, 1), &[]);
        assert_eq!(
            catch.work,
            Work::Catch {
                effort: 40,
                load: 1,
                stock: 0,
                returning: true
            }
        );
        trip.load = 20;
        trip.returning = true;
        assert_eq!(
            trip.tick(None, Target::School([29., 0.], 1), &[[20., 4.]])
                .work,
            Work::Deliver {
                food: 20,
                resume: true
            }
        );
    }

    #[test]
    fn motor_berth_at_map_edge_and_legacy_unload_are_distinct() {
        let map = Terrain::new(4, 0, 8, 43).unwrap();
        let dock = [42.24, 58.74];
        let old = map.landing(dock).unwrap();
        let berth = map.motor_berth(dock).unwrap();
        assert_eq!(old, [42.24, 62.24]);
        assert!((berth[0] - old[0]).abs() > 2.);
        assert!(map.surface(berth, 1.66, true));
        let mut trip = boat();
        trip.level = 3;
        trip.position = old;
        trip.load = 7;
        let unload = Target::Unload(dock);
        let deliver = Work::Deliver {
            food: 7,
            resume: false,
        };
        assert_eq!(trip.tick_revision(Some(&map), unload, &[], 2).work, deliver);
        let step = trip.tick_revision(Some(&map), unload, &[], 3);
        assert!(matches!(step.route,RouteChange::Replace(p,_) if p==berth));
        assert_eq!(step.work, Work::Wait);
        trip.position = berth;
        assert_eq!(
            trip.tick_revision(Some(&map), Target::Lost, &[dock], 3)
                .work,
            deliver
        );
    }

    #[test]
    fn cached_waypoint_consumes_the_arrival_tick() {
        let map = Terrain::new(1, 2, 2, 42).unwrap();
        let mut trip = boat();
        trip.position = [-49.15, 4.78];
        let goal = [-49., 4.8];
        let target = Target::School(goal, 23);
        trip.route = Some(Route {
            destination: goal,
            next: Some(goal),
        });
        let step = trip.tick(Some(&map), target, &[]);
        assert_eq!(step.route, RouteChange::Pop);
        assert_eq!(step.work, Work::Wait);
        trip.position = step.position;
        trip.route.as_mut().unwrap().next = None;
        assert_eq!(
            trip.tick(Some(&map), target, &[]).work,
            Work::Catch {
                effort: 1,
                load: 0,
                stock: 23,
                returning: false
            }
        );
    }
}
