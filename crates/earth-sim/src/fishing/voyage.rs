//! One tick of vessel navigation. A cached coastal route belongs to its exact destination.
use super::{advance, river_step};
use crate::{navigation::Point, terrain::Terrain};

/// A saved route is a stack. Only its endpoint and top are needed until a
/// change of destination, even for long trips along a generated coastline.
#[derive(Clone, Copy, Debug)]
pub struct Route {
    pub destination: Point,
    pub next: Option<Point>,
}

#[derive(Debug, PartialEq)]
pub enum RouteChange {
    Keep,
    Pop,
    Replace(Point, Vec<Point>),
}

pub struct Voyage<'a> {
    pub map: Option<&'a Terrain>,
    pub position: Point,
    pub route: Option<Route>,
}

impl Voyage<'_> {
    pub fn route_to(&self, goal: Point) -> Option<RouteChange> {
        self.route_for(goal, false, &[])
    }

    pub(super) fn route_for(
        &self,
        goal: Point,
        motor: bool,
        piers: &[crate::navigation::Obstacle],
    ) -> Option<RouteChange> {
        let Some(map) = self.map else {
            return (goal[0] * self.position[0] > 0.).then_some(RouteChange::Keep);
        };
        if self.route.is_some_and(|r| {
            r.destination == goal
                && (!motor
                    || (crate::navigation::clear(goal, goal, piers, false)
                        && crate::terrain::travel::motor_clear(
                            self.position,
                            r.next.unwrap_or(goal),
                            piers,
                        )))
        }) {
            return Some(RouteChange::Keep);
        }
        if motor {
            map.motor_route(self.position, goal, piers)
        } else {
            map.path(self.position, goal, true, &[])
        }
        .map(|path| RouteChange::Replace(goal, path))
    }

    /// A waypoint consumes the tick even when it was the last on the stack.
    /// Only the final destination uses the requested stopping distance.
    pub fn advance(
        &self,
        goal: Point,
        reach: f64,
        speed: u32,
        change: &mut RouteChange,
    ) -> (Point, bool) {
        let waypoint = match &*change {
            RouteChange::Replace(_, path) => path.last().copied(),
            RouteChange::Keep if self.map.is_some() => self.route.and_then(|r| r.next),
            _ => None,
        };
        let [x, z] = self.position;
        let [tx, tz] = waypoint.unwrap_or(goal);
        let reach = if waypoint.is_some() { 0. } else { reach };
        let step = if self.map.is_some() {
            advance
        } else {
            river_step
        };
        let [x, z, arrived] = step(x, z, tx, tz, reach, speed);
        if arrived != 0. && waypoint.is_some() {
            if let RouteChange::Replace(_, path) = change {
                path.pop();
            } else {
                *change = RouteChange::Pop;
            }
        }
        ([x, z], arrived != 0. && waypoint.is_none())
    }
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::super::vessel_speed;
    use super::*;
    use std::cell::RefCell;

    impl Route {
        pub(crate) fn saved(x: f64, z: f64, nx: f64, nz: f64) -> Option<Self> {
            x.is_finite().then_some(Self {
                destination: [x, z],
                next: nx.is_finite().then_some([nx, nz]),
            })
        }
    }
    impl RouteChange {
        pub(crate) fn write(self, out: &mut Vec<f64>) {
            match self {
                RouteChange::Keep => out.push(-1.),
                RouteChange::Pop => out.push(-2.),
                RouteChange::Replace(goal, path) => {
                    out.push(path.len() as f64);
                    out.extend(goal);
                    out.extend(path.into_iter().flatten());
                }
            }
        }
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn voyage_tick(
        x: f64,
        z: f64,
        tx: f64,
        tz: f64,
        reach: f64,
        level: u32,
        coastal: bool,
        ferry: bool,
        war_raft: bool,
        civilian_mask: u32,
        third: u32,
        hunter: bool,
        port_x: f64,
        port_z: f64,
        next_x: f64,
        next_z: f64,
    ) -> *const f64 {
        thread_local! {static OUTPUT: RefCell<Vec<f64>>=const{RefCell::new(Vec::new())};}
        let speed = if hunter {
            crate::civilization::civ_ferry(third, 2, crate::submarine::SPEED)
        } else if war_raft {
            crate::civilization::civ_frigate(third, 2, crate::navy::frigate_speed(level)) as u32
        } else {
            let base = vessel_speed(level, ferry);
            if ferry {
                crate::civilization::civ_ferry(third, 2, base)
            } else {
                crate::civilization::civ_value(civilian_mask, crate::civilization::CIV_SPEED, base)
            }
        };

        let run = |map: Option<&Terrain>| {
            let voyage = Voyage {
                position: [x, z],
                map,
                route: Route::saved(port_x, port_z, next_x, next_z),
            };
            let goal = [tx, tz];
            let Some(mut change) = voyage.route_to(goal) else {
                return std::ptr::null();
            };
            let (position, arrived) = voyage.advance(goal, reach, speed, &mut change);
            OUTPUT.with_borrow_mut(|out| {
                out.clear();
                out.extend(position);
                out.push(arrived.into());
                change.write(out);
                out.as_ptr()
            })
        };
        if coastal {
            crate::terrain::wasm::with_land(|map| run(Some(map))).unwrap_or(std::ptr::null())
        } else {
            run(None)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn a_new_path_can_lose_its_first_waypoint_immediately() {
        let map = Terrain::new(1, 2, 2, 42).unwrap();
        let voyage = Voyage {
            map: Some(&map),
            position: [-49.15, 4.78],
            route: None,
        };
        let goal = [-49., 4.8];
        let mut change = RouteChange::Replace(goal, vec![goal]);
        assert_eq!(voyage.advance(goal, 5., 65, &mut change), (goal, false));
        assert_eq!(change, RouteChange::Replace(goal, vec![]));
        assert_eq!(
            voyage.advance(goal, 5., 65, &mut change),
            (voyage.position, true)
        );
    }
    #[test]
    fn a_river_route_never_uses_a_cached_coastal_waypoint() {
        let goal = [14., 1.];
        let voyage = Voyage {
            map: None,
            position: [10., 1.],
            route: Some(Route {
                destination: goal,
                next: Some([10., 2.]),
            }),
        };
        assert_eq!(voyage.route_to([-14., 1.]), None);
        let mut change = voyage.route_to(goal).unwrap();
        assert_eq!(
            voyage.advance(goal, 3.75, 65, &mut change),
            ([10.25, 1.], true)
        );
        assert_eq!(change, RouteChange::Keep);
    }
}
