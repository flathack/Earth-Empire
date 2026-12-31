//! Short, deterministic diversions for ships on an explicit movement order.
//! The caller supplies owned vessels and visible contacts and a prefix of the current route.
use super::{Lane, Obstacle, Point, Terrain, UNIT, clear, motor_clear};

#[derive(Debug, PartialEq)]
pub(crate) enum Passage {
    Keep,
    Wait,
    Via { skip: usize, point: Point },
}

impl Terrain {
    // Two convoys can meet inside a channel with no single waypoint
    // that clears both fleets. Move aside first and re-evaluate the other
    // vessels on arrival. The rejoin leg must still clear all fixed sites.
    #[cfg(any(test, target_arch = "wasm32"))]
    fn make_room(
        &self,
        start: Point,
        route: &[Point],
        ships: &[Obstacle],
        piers: &[Obstacle],
    ) -> Passage {
        let [x, z] = start;
        let Some(&next) = route.first() else {
            return Passage::Wait;
        };
        let Some(&[a, b, _]) = ships
            .iter()
            .filter(|s| !motor_clear(start, next, std::slice::from_ref(*s)))
            .min_by(|a, b| {
                (a[0] - x)
                    .hypot(a[1] - z)
                    .total_cmp(&(b[0] - x).hypot(b[1] - z))
            })
        else {
            return Passage::Wait;
        };
        let d = (a - x).hypot(b - z);
        if d < 0.01 {
            return Passage::Wait;
        }
        let (u, v) = ((a - x) / d, (b - z) / d);
        let safe = |a, b| clear(b, b, piers, false) && self.diversion_leg(a, b, Lane::Ferry, piers);
        for side in [1., -1.] {
            for back in [0., 2., 4., 6.] {
                for shift in [7., 5., 3.] {
                    let p = [
                        x - u * back - v * side * shift,
                        z - v * back + u * side * shift,
                    ];
                    if motor_clear(start, p, ships)
                        && safe(start, p)
                        && let Some(skip) = route.iter().position(|&end| safe(p, end))
                    {
                        return Passage::Via { skip, point: p };
                    }
                }
            }
        }
        Passage::Wait
    }

    fn diversion_leg(&self, a: Point, b: Point, lane: Lane, piers: &[Obstacle]) -> bool {
        motor_clear(a, b, piers)
            && if lane == Lane::Motor {
                self.turn_clear(b) && self.motor_leg(a, b)
            } else {
                self.hull_leg(a, b, lane)
            }
    }

    pub(crate) fn pass_ship(
        &self,
        lane: Lane,
        start: Point,
        step: Point,
        route: &[Point],
        ships: &[Obstacle],
        piers: &[Obstacle],
    ) -> Passage {
        let Some(&next) = route.first() else {
            return Passage::Keep;
        };
        // Choose the closest hull cutting the leg. The same entity order breaks
        // ties in the server and replay. Distant traffic can move before arrival.
        let mut nearest = None;
        let mut best = f64::INFINITY;
        for ship @ &[x, z, r] in ships {
            let d = (x - start[0]).hypot(z - start[1]);
            if d < best
                && d <= 3. * (r + UNIT) + 1.
                && !motor_clear(start, next, std::slice::from_ref(ship))
            {
                best = d;
                nearest = Some(*ship);
            }
        }
        let Some([x, z, r]) = nearest else {
            return Passage::Keep;
        };
        let radius = r + UNIT;
        let safe = |a, b| clear(b, b, piers, false) && self.diversion_leg(a, b, lane, piers);
        // Try the same relative side for both headings. Rejoining a later
        // waypoint is necessary when a ship occupies the next lattice cell.
        for (skip, &end) in route.iter().enumerate() {
            let (dx, dz) = (end[0] - start[0], end[1] - start[1]);
            let len = dx.hypot(dz);
            if len < 0.01 {
                continue;
            }
            let (u, v) = (dx / len, dz / len);
            let along = (x - start[0]) * u + (z - start[1]) * v;
            if along <= 0. {
                continue;
            }
            // If the destination is occupied, approach it and wait outside the
            // turning circle. Never replace the player's actual destination.
            if !clear(end, end, ships, false) {
                continue;
            }
            for offset in [1.32, -1.32, 1.8, -1.8, 2.4, -2.4] {
                // Near contact a diagonal toward the other ship cuts its
                // turning circle. First move sideways from our own bow.
                let [cx, cz] = if best < 1.18 * radius { start } else { [x, z] };
                let p = [cx - v * radius * offset, cz + u * radius * offset];
                if motor_clear(start, p, ships)
                    && clear(p, end, ships, false)
                    && safe(start, p)
                    && safe(p, end)
                {
                    return Passage::Via { skip, point: p };
                }
            }
        }
        if motor_clear(start, step, ships) {
            Passage::Keep
        } else {
            Passage::Wait
        }
    }
}

// Retry a route blocked by nearby hulls after one simulation second.
// Persist the deadline with the order so loading cannot advance a convoy.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn naval_retry_at(tick: u32) -> u32 {
    tick.saturating_add(10)
}

// Navigation adds UNIT when testing a segment against an obstacle.
pub(crate) fn moored_ship(x: f64, z: f64, turn: f64, lane: Lane) -> Obstacle {
    [x, z, turn + lane.turn() - UNIT]
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn fishing_reserved(to_goal: f64, separation: f64) -> bool {
    let radius = 2. * Lane::Motor.turn();
    to_goal < radius && separation < 1.6 * radius
}

impl Terrain {
    // When the destination is occupied, the vessel already at the ramp has
    // priority. Wait off its projected course. The original goal remains in
    // the order and is approached again as soon as the other hull clears it.
    fn yield_berth(
        &self,
        lane: Lane,
        start: Point,
        departure: [Point; 2],
        route: &[Point],
        ships: &[Obstacle],
        piers: &[Obstacle],
    ) -> Passage {
        let [x, z] = start;
        let [[a, b], [u, v]] = departure;
        let d = (u - a).hypot(v - b);
        if d < 0.01 {
            return Passage::Wait;
        }
        let (dx, dz) = ((u - a) / d, (v - b) / d);
        let lateral = (z - b) * dx - (x - a) * dz;
        let along = (x - a) * dx + (z - b) * dz;
        let radius = 2. * lane.turn();
        if along < 0. || lateral.abs() > radius * 1.1 {
            return Passage::Wait;
        }
        let safe = |a, b| self.diversion_leg(a, b, lane, piers);
        // Keep a previously selected escape point even when the departing
        // ship turns. Never append an identical point on every tick.
        if let Some(&next) = route.first()
            && ((next[1] - b) * dx - (next[0] - a) * dz).abs() >= 1.2 * radius
            && motor_clear(start, next, ships)
            && safe(start, next)
        {
            return Passage::Keep;
        }
        for side in [lateral.signum(), -lateral.signum()] {
            for back in [0., 0.5, 1., 1.5, 2.] {
                let shift = side * radius * 1.3 - lateral;
                let point = [
                    x - dz * shift + dx * back * radius,
                    z + dx * shift + dz * back * radius,
                ];
                if motor_clear(start, point, ships)
                    && safe(start, point)
                    && let Some(skip) = route.iter().position(|&end| safe(point, end))
                {
                    return Passage::Via { skip, point };
                }
            }
        }
        Passage::Wait
    }
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use crate::terrain::wasm::{with_land, with_piers};
    use std::cell::RefCell;
    thread_local! {
        static SHIPS:RefCell<Vec<Obstacle>>=const{RefCell::new(Vec::new())};
        static COURSE:RefCell<Vec<Point>>=const{RefCell::new(Vec::new())};
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn passing_ships(count: usize) -> *mut f64 {
        SHIPS.with_borrow_mut(|rows| {
            rows.resize(count, [0.; 3]);
            rows.as_mut_ptr().cast()
        })
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn passing_course(count: usize) -> *mut f64 {
        COURSE.with_borrow_mut(|rows| {
            rows.resize(count, [0.; 2]);
            rows.as_mut_ptr().cast()
        })
    }
    // -2 follows the current route, -1 waits. Otherwise replace the indicated
    // number of intermediate points with the diversion in the first slot.
    #[unsafe(no_mangle)]
    pub extern "C" fn passing_step(
        x: f64,
        z: f64,
        a: f64,
        b: f64,
        ferry: bool,
        hunter: u32,
        berth: usize,
        u: f64,
        v: f64,
        convoy: bool,
    ) -> i32 {
        let lane = if ferry {
            Lane::hull(hunter)
        } else {
            Lane::Motor
        };
        SHIPS.with_borrow_mut(|ships| {
            for row in ships.iter_mut() {
                row[2] += lane.turn() - UNIT;
            }
            COURSE.with_borrow_mut(|route| {
                let passage = with_land(|map| {
                    with_piers(true, |piers| {
                        if let Some(&[sx, sz, _]) = ships.get(berth) {
                            map.yield_berth(lane, [x, z], [[sx, sz], [u, v]], route, ships, piers)
                        } else {
                            let passage = map.pass_ship(lane, [x, z], [a, b], route, ships, piers);
                            if convoy && passage == Passage::Wait {
                                map.make_room([x, z], route, ships, piers)
                            } else {
                                passage
                            }
                        }
                    })
                });
                match passage {
                    Some(Passage::Keep) => -2,
                    Some(Passage::Via { skip, point }) => {
                        route[0] = point;
                        skip as i32
                    }
                    _ => -1,
                }
            })
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn yielding_ferry_keeps_a_safe_way_back_to_its_route() {
        let map = Terrain::new(1, 2, 2, 42).unwrap();
        let start = [-33., 4.78];
        let goal = [-18., 4.78];
        let ships = [moored_ship(-27., 4.78, Lane::Ferry.turn(), Lane::Ferry)];
        let Passage::Via { skip: 0, point } = map.make_room(start, &[goal], &ships, &[]) else {
            panic!("missing sidestep")
        };
        assert!(motor_clear(start, point, &ships));
        assert!(map.ferry_leg(start, point) && map.ferry_leg(point, goal));
        assert_eq!(map.make_room(start, &[], &ships, &[]), Passage::Wait);
        assert_eq!(
            map.make_room(start, &[goal], &ships, &[[goal[0], goal[1], 1.]]),
            Passage::Wait
        );
    }

    #[test]
    fn alternative_shore_stop_keeps_the_same_beach_and_avoids_the_moored_hull() {
        let map = Terrain::new(1, 2, 2, 42).unwrap();
        let start = [-46.9, 4.03];
        let beach = [-42.125, 27.];
        let [x, z] = map.ferry_approach(start, beach, &[]).unwrap();
        let ships = [moored_ship(x, z, Lane::Motor.turn(), Lane::Ferry)];
        let (path, goal) = map
            .approach_route(start, beach, Lane::Ferry, &ships)
            .unwrap();
        let mut from = start;
        for to in path.into_iter().rev().chain([goal]) {
            assert!(map.ferry_leg(from, to) && clear(from, to, &ships, false));
            from = to;
        }
        assert!((goal[0] - beach[0]).hypot(goal[1] - beach[1]) <= 6.);
        assert!((goal[0] - x).hypot(goal[1] - z) >= 4.51);
        assert_eq!(naval_retry_at(51), 61);
    }

    #[test]
    fn idle_boat_reserves_its_berth_for_fishing_returns() {
        let map = Terrain::new(1, 2, 2, 42).unwrap();
        let dock = [-52.65, 4.78];
        let mut piers = Vec::new();
        map.pier_obstacles(dock, &mut piers);
        let [x, z] = map.berth_among(dock, &piers).unwrap();
        piers.push(moored_ship(x, z, Lane::Motor.turn(), Lane::Motor));
        let [a, b] = map.delivery_berth(dock, &piers, true).unwrap();
        assert!((x - a).hypot(z - b) >= 3.32);
        assert!(fishing_reserved(0., 5.));
        assert!(!fishing_reserved(3.33, 5.));
    }

    #[test]
    fn give_way_until_the_departure_lane_is_clear() {
        let map = Terrain::new(1, 2, 2, 42).unwrap();
        let start = [-42., 4.78];
        let goal = [-33., 4.78];
        let ships = [[-33., 4.78, 5.7 - UNIT]];
        let departure = [goal, [-45., 4.78]];
        assert_eq!(
            map.yield_berth(Lane::Ferry, start, [goal, goal], &[goal], &ships, &[]),
            Passage::Wait
        );
        let Passage::Via { point, skip: 0 } =
            map.yield_berth(Lane::Ferry, start, departure, &[goal], &ships, &[])
        else {
            panic!()
        };
        assert!(motor_clear(start, point, &ships));
        assert_eq!(
            map.yield_berth(Lane::Ferry, start, departure, &[point, goal], &ships, &[]),
            Passage::Keep
        );
        assert_eq!(
            map.yield_berth(Lane::Ferry, point, departure, &[goal], &ships, &[]),
            Passage::Wait
        );
    }

    #[test]
    fn bypass_occupied_waypoint_but_keep_the_destination() {
        let map = Terrain::new(1, 2, 2, 42).unwrap();
        let ships = [[-33., 4.78, 3.32 - UNIT]];
        let start = [-42., 4.78];
        let step = [-41.675, 4.78];
        let route = [[-33., 4.78], [-18., 4.78]];
        let pass =
            |piers: &[Obstacle]| map.pass_ship(Lane::Motor, start, step, &route, &ships, piers);
        let Passage::Via { skip: 1, point } = pass(&[]) else {
            panic!()
        };
        assert!(point[1] > 4.78);
        assert!(clear(start, point, &ships, false) && clear(point, route[1], &ships, false));
        let pier = [[point[0], point[1], 2.]];
        let Passage::Via { skip: 1, point } = pass(&pier) else {
            panic!()
        };
        assert!(point[1] < 4.78);
    }
    #[test]
    fn wait_outside_occupied_goal_until_clear() {
        let map = Terrain::new(1, 2, 2, 42).unwrap();
        let pass = |ships: &[Obstacle]| {
            map.pass_ship(
                Lane::Motor,
                [-36.4, 4.78],
                [-36.1, 4.78],
                &[[-33., 4.78]],
                ships,
                &[],
            )
        };
        assert_eq!(pass(&[[-33., 4.78, 3.32 - UNIT]]), Passage::Wait);
        assert_eq!(pass(&[]), Passage::Keep);
    }
}
