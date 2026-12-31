//! Coordinate an island crossing from the current seat's own fleet and troops.
//! No separate ferry clock or hidden enemy state is required.
use super::expedition::{
    Ferry, expedition_convoy, expedition_depart, expedition_ferry, expedition_home,
    expedition_rescue, expedition_size,
};
use super::{Kind, Terrain, sites::distance};
use crate::navigation::Point;
use crate::transport::{shore_offset, shore_transfer};
use serde::{Deserialize, Serialize};

// Keep the immediate approach clear for two turning circles and room to pass.
const APPROACH: f64 = 14.;

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn ferry_reserved(to_goal: f64, separation: f64) -> bool {
    to_goal < 2. * super::travel::FERRY_TURN && separation < APPROACH
}

#[derive(Deserialize, Default)]
struct Unit {
    id: u32,
    at: Point,
    moving_to: Option<Point>,
}

#[derive(Deserialize, Default)]
struct Ship {
    ramp: Option<Point>,
    id: u32,
    at: Point,
    busy: bool,
    passengers: u32,
}

#[derive(Deserialize, Default)]
struct Crossing {
    port: Point,
    sea: Point,
    rally: Point,
    beach: Point,
    launch: u32,
    epoch: u32,
    guard: Option<u32>,
    raid: bool,
    defenders: Vec<Unit>,
}

#[derive(Deserialize)]
struct Survivor {
    id: u32,
    at: Point,
    owner: u32,
    busy: bool,
    contacts: Vec<Point>,
}

#[derive(Deserialize)]
pub struct Fleet {
    #[serde(default)]
    single_berth: bool,
    #[serde(default)]
    traffic: bool,
    #[serde(default)]
    guarded: bool,
    tick: u32,
    ships: Vec<Ship>,
    crossing: Option<Crossing>,
    survivor: Option<Survivor>,
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum Order {
    Board {
        ids: Vec<u32>,
        target: u32,
    },
    Move {
        ids: Vec<u32>,
        x: f64,
        z: f64,
        #[serde(skip_serializing_if = "Option::is_none")]
        engage: Option<bool>,
    },
    Land {
        ship: usize,
        points: Vec<Point>,
    },
}

fn movement(ids: Vec<u32>, [x, z]: Point, rescue: bool) -> Order {
    Order::Move {
        ids,
        x,
        z,
        engage: (!rescue).then_some(false),
    }
}

fn near(map: &Terrain, ship: &Ship, at: Point) -> bool {
    let [x, z] = ship.ramp.unwrap_or(ship.at);
    shore_transfer(x, z, at[0], at[1], false) && map.surface(at, 0.35, false)
}

impl Fleet {
    pub fn plan(&self, map: &Terrain) -> Vec<Order> {
        if let Some(c) = &self.crossing {
            return self.cross(map, c);
        }
        self.survivor
            .as_ref()
            .and_then(|u| self.rescue(map, u))
            .unwrap_or_default()
    }

    fn cross(&self, map: &Terrain, c: &Crossing) -> Vec<Order> {
        let mut pool: Vec<_> = c.defenders.iter().collect();
        // Preserve seat order on equal distances and leave the relay guard last.
        pool.sort_by(|a, b| {
            let guard = |u: &Unit| Some(u.id) == c.guard;
            guard(a)
                .cmp(&guard(b))
                .then_with(|| distance(a.at, c.rally).total_cmp(&distance(b.at, c.rally)))
        });
        let mut remaining = pool.as_slice();
        let mut out = Vec::new();
        // A convoy cannot muster at one ramp when hulls must stay apart.
        let waiting = !c.raid
            && self.ships.iter().any(|s| s.passengers == 0)
            && !(self.single_berth
                && self
                    .ships
                    .iter()
                    .any(|s| s.passengers == 0 && distance(s.at, c.port) <= APPROACH));
        for (index, s) in self.ships.iter().enumerate() {
            let port = distance(s.at, c.port);
            match expedition_ferry(
                s.busy,
                s.passengers > 0,
                distance(s.at, c.sea),
                port,
                self.tick >= c.launch,
            ) {
                Ferry::Wait => (),
                Ferry::Sail => {
                    if !waiting
                        || !expedition_convoy(
                            map.kind == Kind::SmallIslands,
                            c.epoch,
                            pool.len() as u32,
                            port,
                            self.tick,
                        )
                    {
                        out.push(movement(vec![s.id], c.sea, false))
                    }
                }
                Ferry::Return => out.push(movement(vec![s.id], c.port, false)),
                Ferry::Land => {
                    let length = distance(c.beach, s.at);
                    if length == 0. {
                        continue;
                    }
                    let dx = c.beach[0] - s.at[0];
                    let dz = c.beach[1] - s.at[1];
                    let mut points: Vec<Point> = (0..13)
                        .map(|i| {
                            let offset = shore_offset(i) / length;
                            [c.beach[0] + dz * offset, c.beach[1] - dx * offset]
                        })
                        .collect();
                    if self.guarded {
                        // A longer hull can leave the old transverse line entirely
                        // behind an occupied pier. Sweep nearby dry positions on
                        // the same beach without reserving or revealing occupants.
                        for radius in [4.5, 5., 5.5, 5.95] {
                            for i in 0..super::RING.len() {
                                let [a, b] = super::RING[i];
                                let [next, d] = super::RING[(i + 1) % super::RING.len()];
                                for [x, z] in [[a, b], [a + next, b + d]] {
                                    let scale = radius / x.hypot(z);
                                    let p = [s.at[0] + x * scale, s.at[1] + z * scale];
                                    if map.surface(p, 0.35, false) && map.segment(c.beach, p, false)
                                    {
                                        points.push(p)
                                    }
                                }
                            }
                        }
                    }
                    // A convoy can fill the only clear stretch of beach
                    // between two of the original radial samples. Keep all
                    // previous choices first and stay on this land mass.
                    if self.traffic {
                        for i in 0..super::RING.len() {
                            let [a, b] = super::RING[i];
                            let [u, v] = super::RING[(i + 1) % super::RING.len()];
                            for step in 0..8 {
                                let t = f64::from(step) / 8.;
                                let (x, z) = (a + (u - a) * t, b + (v - b) * t);
                                for radius in
                                    [5.75, 5.95, 5.25, 4.75, 4.25, 4., 3.75, 3.5, 3.25, 3.]
                                {
                                    let scale = radius / x.hypot(z);
                                    let p = [s.at[0] + x * scale, s.at[1] + z * scale];
                                    if map.surface(p, 0.35, false) && map.segment(c.beach, p, false)
                                    {
                                        points.push(p)
                                    }
                                }
                            }
                        }
                    }
                    out.push(Order::Land {
                        ship: index,
                        points,
                    });
                }
                Ferry::Muster => {
                    let count = expedition_size(remaining.len() as u32, c.raid);
                    let (group, rest) = remaining.split_at(count as usize);
                    remaining = rest;
                    let mut ready = Vec::new();
                    let mut walk = Vec::new();
                    for u in group {
                        if near(map, s, u.at) {
                            ready.push(u.id)
                        } else if u.moving_to.is_none_or(|p| distance(p, c.rally) > 1.) {
                            walk.push(u.id)
                        }
                    }
                    if expedition_depart(ready.len() as u32, count, self.tick - c.launch) {
                        out.push(Order::Board {
                            ids: ready,
                            target: s.id,
                        });
                    } else if !walk.is_empty() {
                        out.push(movement(walk, c.rally, false));
                    }
                }
            }
        }
        out
    }

    fn rescue(&self, map: &Terrain, u: &Survivor) -> Option<Vec<Order>> {
        let home = |[x, z]: Point| expedition_home(x, z, u.at[0], u.at[1]);
        // A passenger retains the last point on land, even after reloading.
        if let Some(s) = self.ships.iter().find(|s| s.passengers > 0) {
            if s.busy || !home(s.at) {
                return None;
            }
            return Some(vec![movement(
                vec![s.id],
                map.rescue_route(s.at, u.at, self.guarded)?,
                true,
            )]);
        }
        let ship = self
            .ships
            .iter()
            .min_by(|a, b| distance(a.at, u.at).total_cmp(&distance(b.at, u.at)))?;
        if !expedition_rescue(
            u.owner,
            self.tick,
            !u.busy && !ship.busy,
            u.contacts.iter().copied().any(home),
        ) {
            return None;
        }
        if near(map, ship, u.at) {
            map.rescue_route(ship.at, u.at, self.guarded)?;
            return Some(vec![Order::Board {
                ids: vec![u.id],
                target: ship.id,
            }]);
        }
        let [_, port, rally, _, _] = (0..8).find_map(|i| {
            if self.guarded {
                map.ferry_expedition(u.at, i, false)
            } else {
                map.expedition(u.at, i)
            }
        })?;
        Some(vec![
            movement(vec![ship.id], port, true),
            movement(vec![u.id], rally, true),
        ])
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn setup() -> (Terrain, Fleet) {
        let map = Terrain::new(5, 0, 2, 42).unwrap();
        let [_, port, rally, sea, beach] = (0..8)
            .find_map(|i| map.expedition(map.starts[0], i))
            .unwrap();
        let defenders = (1..=7)
            .map(|id| Unit {
                id,
                at: rally,
                moving_to: None,
            })
            .collect();
        let crossing = Crossing {
            port,
            rally,
            sea,
            beach,
            launch: 300,
            epoch: 5,
            guard: Some(1),
            raid: false,
            defenders,
        };
        let ships = (11..=12)
            .map(|id| Ship {
                id,
                at: port,
                ..Default::default()
            })
            .collect();
        (
            map,
            Fleet {
                traffic: false,
                guarded: false,
                single_berth: false,
                tick: 300,
                ships,
                crossing: Some(crossing),
                survivor: None,
            },
        )
    }

    #[test]
    fn stable_detachments_leave_the_designated_guard() {
        let (map, mut f) = setup();
        assert_eq!(
            f.plan(&map),
            [
                Order::Board {
                    ids: vec![2, 3, 4, 5],
                    target: 11
                },
                Order::Board {
                    ids: vec![6, 7],
                    target: 12
                }
            ]
        );
        f.crossing.as_mut().unwrap().raid = true;
        assert!(f.plan(&map).is_empty());
    }

    #[test]
    fn partial_departure_keeps_marching_orders_and_waits_for_deadline() {
        let (map, mut f) = setup();
        f.ships.truncate(1);
        let c = f.crossing.as_mut().unwrap();
        c.defenders.truncate(4);
        for u in &mut c.defenders[2..] {
            u.at = c.sea
        }
        c.defenders[2].moving_to = Some(c.rally);
        let rally = c.rally;
        f.tick = 409;
        assert_eq!(f.plan(&map), [movement(vec![4], rally, false)]);
        f.tick = 410;
        assert_eq!(
            f.plan(&map),
            [Order::Board {
                ids: vec![2],
                target: 11
            }]
        );
    }

    #[test]
    fn loaded_ferry_vacates_ramp_only_when_return_is_near() {
        let (map, mut f) = setup();
        f.single_berth = true;
        f.tick = 6299;
        f.ships[0].passengers = 3;
        f.ships[1].busy = true;
        let c = f.crossing.as_ref().unwrap();
        let [x, z] = c.port;
        f.ships[1].at = [x + 15., z];
        assert!(f.plan(&map).is_empty());
        f.ships[1].at = [x + 13., z];
        assert_eq!(f.plan(&map), [movement(vec![11], c.sea, false)]);
        assert!(ferry_reserved(5.69, 13.));
        assert!(!ferry_reserved(5.71, 13.));
        assert!(!ferry_reserved(0., 15.));
    }

    #[test]
    fn convoy_releases_at_deadline_then_offers_ordered_exits() {
        let (map, mut f) = setup();
        f.ships[0].passengers = 3;
        f.ships[1].busy = true;
        f.tick = 6299;
        assert!(f.plan(&map).is_empty());
        f.tick = 6300;
        let c = f.crossing.as_ref().unwrap();
        assert_eq!(f.plan(&map), [movement(vec![11], c.sea, false)]);
        f.ships[0].at = c.sea;
        let orders = f.plan(&map);
        let [Order::Land { ship, points }] = orders.as_slice() else {
            panic!("expected a landing")
        };
        assert_eq!((*ship, points.len(), points[0]), (0, 13, c.beach));
    }

    #[test]
    fn a_local_contact_or_wrong_search_window_prevents_pickup() {
        let (map, mut f) = setup();
        let c = f.crossing.take().unwrap();
        f.survivor = Some(Survivor {
            id: 7,
            at: c.rally,
            owner: 1,
            busy: false,
            contacts: vec![],
        });
        assert!(f.plan(&map).is_empty());
        f.tick = 1200;
        assert_eq!(
            f.plan(&map),
            [Order::Board {
                ids: vec![7],
                target: 11
            }]
        );
        f.survivor.as_mut().unwrap().contacts.push(c.rally);
        assert!(f.plan(&map).is_empty());
        f.ships[0].passengers = 1;
        assert_eq!(
            f.plan(&map),
            [movement(
                vec![11],
                map.rescue_stop(c.port, c.rally).unwrap(),
                true
            )]
        );
    }
}
