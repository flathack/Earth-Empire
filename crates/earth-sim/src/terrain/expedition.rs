//! Duel scouting policy for islands. Only a friendly rally point and public ground
//! elevation enter the plan. No spawn table, opposing seat or entity list.
use super::{Kind, Terrain};
use crate::fishing::DOCK_WOOD;
use crate::navigation::Point;
use crate::transport::{shore_transfer, transport_wood};

// Tactics use detachments of four, even on a larger carrier. Four
// mounted units fit the new hold and legacy games count heads.
const DETACHMENT: u32 = 4;

impl Terrain {
    /// Idle landing parties can see a defender boxed in by buildings.
    /// Keep a valid shot or walking route. Otherwise try a reachable
    /// enemy structure next to the defender, nearest edge first.
    pub fn breach_target(
        &self,
        start: Point,
        enemy: Point,
        range: f64,
        blocks: &[crate::navigation::Obstacle],
        hostile: usize,
    ) -> Option<usize> {
        let candidates = blocks.get(..hostile)?;
        let distance = |a: Point, b: Point| (a[0] - b[0]).hypot(a[1] - b[1]);
        if distance(start, enemy) <= crate::ballistics::weapon_reach(range, 0.35) + 1e-8 {
            return None;
        }
        let mut cover: Vec<_> = candidates
            .iter()
            .enumerate()
            .filter_map(|(i, &[x, z, r])| {
                let gap = distance(enemy, [x, z]) - r;
                (gap <= 2.).then_some((i, gap))
            })
            .collect();
        if cover.is_empty() || self.path(start, enemy, false, blocks).is_some() {
            return None;
        }
        cover.sort_by(|a, b| a.1.total_cmp(&b.1));
        cover.into_iter().map(|(i, _)| i).find(|&i| {
            let [x, z, r] = blocks[i];
            if distance(start, [x, z]) <= crate::ballistics::weapon_reach(range, r) + 1e-8 {
                return true;
            }
            let mut other = blocks.to_vec();
            other.remove(i);
            self.path(start, [x, z], false, &other).is_some()
        })
    }

    /// A stranded ferry has no fixed destination. Search from a visible
    /// land contact towards the sea, with at most one water path per ray.
    /// No starting coordinates or hidden occupancy are consulted.
    pub fn relief_shore(&self, ship: Point, target: Point) -> Option<Point> {
        self.relief_route(ship, target, false)
    }
    pub fn relief_route(&self, ship: Point, target: Point, guarded: bool) -> Option<Point> {
        if !matches!(self.kind, Kind::SmallIslands | Kind::LargeIslands)
            || !self.surface(ship, 0.4, true)
            || !self.surface(target, 0.35, false)
        {
            return None;
        }
        let mut stops = Vec::new();
        for [dx, dz] in super::RING {
            let unit = dx.hypot(dz);
            for step in 1..=self.width.ceil() as u32 {
                let d = f64::from(step) / unit;
                let beach = [target[0] + dx * d, target[1] + dz * d];
                if !self.surface(beach, 0.35, false) {
                    break;
                }
                let sea = [beach[0] + dx * 3.5 / unit, beach[1] + dz * 3.5 / unit];
                if self.surface(sea, 0.4, true) && self.segment(target, beach, false) {
                    let sea = if guarded {
                        let Some(p) = self.ferry_stop(beach, sea) else {
                            continue;
                        };
                        p
                    } else {
                        sea
                    };
                    let distance = (ship[0] - sea[0]).hypot(ship[1] - sea[1]);
                    if distance > 0.5 {
                        stops.push((distance, sea));
                    }
                    break;
                }
            }
        }
        stops.sort_by(|a, b| a.0.total_cmp(&b.0));
        stops.into_iter().map(|(_, point)| point).find(|&point| {
            if guarded {
                self.ferry_route(ship, point, &[]).is_some()
            } else {
                self.path(ship, point, true, &[]).is_some()
            }
        })
    }

    /// A pickup next to the last soldier needs a destination before boarding.
    /// From a central islet the normal dock search can miss both large shores.
    pub fn rescue_stop(&self, ship: Point, origin: Point) -> Option<Point> {
        self.rescue_route(ship, origin, false)
    }
    pub fn rescue_route(&self, ship: Point, origin: Point, guarded: bool) -> Option<Point> {
        if !matches!(self.kind, Kind::SmallIslands | Kind::LargeIslands)
            || !self.surface(origin, 0.35, false)
            || !self.surface(ship, 0.4, true)
            || !shore_transfer(ship[0], ship[1], origin[0], origin[1], false)
        {
            return None;
        }
        let opposite = |[x, z]: Point| !expedition_home(x, z, origin[0], origin[1]);
        let valid = |stop: Point, beach: Point| {
            opposite(stop)
                && opposite(beach)
                && (self.kind != Kind::SmallIslands
                    || expedition_outer_shore(beach[0], beach[1], self.width))
                && (if guarded {
                    self.ferry_route(ship, stop, &[]).is_some()
                } else {
                    self.path(ship, stop, true, &[]).is_some()
                })
                && self.path(origin, beach, false, &[]).is_none()
        };
        for attempt in 0..8 {
            if let Some([_, _, _, sea, beach]) = self.expedition(origin, attempt)
                && let Some(sea) = if guarded {
                    self.ferry_stop(beach, sea)
                } else {
                    Some(sea)
                }
                && valid(sea, beach)
            {
                return Some(sea);
            }
        }
        // Scan public terrain from the centre out. Each accepted stop is
        // exactly one of the offsets probed by the disembarkation planner.
        for [dx, dz] in super::RING {
            if !opposite([dx, dz]) {
                continue;
            }
            for step in 1..=self.width.ceil() as u32 {
                let d = f64::from(step) / dx.hypot(dz);
                let beach = [dx * d, dz * d];
                if let Some(stop) = self.landing(beach)
                    && let Some(stop) = if guarded {
                        self.ferry_stop(beach, stop)
                    } else {
                        Some(stop)
                    }
                    && valid(stop, beach)
                {
                    return Some(stop);
                }
            }
        }
        None
    }

    // Rescue landings probe these same two distances on the eight bearings.
    fn ferry_stop(&self, land: Point, exit: Point) -> Option<Point> {
        if self.ferry_turn(exit) {
            return Some(exit);
        }
        for [dx, dz] in super::RING {
            let d = 5.5 / dx.hypot(dz);
            let stop = [land[0] + dx * d, land[1] + dz * d];
            if self.ferry_turn(stop) && self.interior(exit, stop, 0.4, true) {
                return Some(stop);
            }
        }
        None
    }

    pub fn ferry_expedition(&self, home: Point, attempt: u32, docked: bool) -> Option<[Point; 5]> {
        self.crossing(home, attempt, true, docked)
    }

    pub fn expedition(&self, home: Point, attempt: u32) -> Option<[Point; 5]> {
        self.crossing(home, attempt, false, false)
    }

    fn crossing(
        &self,
        home: Point,
        attempt: u32,
        guarded: bool,
        docked: bool,
    ) -> Option<[Point; 5]> {
        if !matches!(self.kind, Kind::SmallIslands | Kind::LargeIslands) || attempt >= 8 {
            return None;
        }
        let [x, z] = home;
        let length = x.hypot(z);
        if length < 1. || !self.surface(home, 0., false) {
            return None;
        }
        let (u, v) = (-x / length, -z / length);
        // Keep outgoing and incoming beaches apart. Try another bearing
        // when a visible resource or building already occupies the dock.
        let side = [6., -6., 4., -4., 8., -8., 2., -2.][attempt as usize];
        let shore = |sign: f64| {
            for step in 0..(2. * length) as u32 {
                let d = f64::from(step) * 0.5;
                let land = [sign * (x + u * d) - v * side, sign * (z + v * d) + u * side];
                if let Some(water) = self.landing(land) {
                    let pier = guarded && docked && sign > 0.;
                    let stop = if pier {
                        let mut blocks = Vec::new();
                        self.ship_obstacles(land, &mut blocks, true);
                        let Some(p) = self.ferry_berth(land, &blocks) else {
                            continue;
                        };
                        p
                    } else if guarded {
                        let Some(p) = self.ferry_stop(land, water) else {
                            continue;
                        };
                        p
                    } else {
                        water
                    };
                    // Wait beside the dock, clear of its two-metre footprint.
                    let dx = (land[0] - water[0]) / 3.5;
                    let dz = (land[1] - water[1]) / 3.5;
                    for k in [3., -3.] {
                        let wait = [land[0] + dx - dz * k, land[1] + dz + dx * k];
                        if self.surface(wait, 0.5, false)
                            && shore_transfer(water[0], water[1], wait[0], wait[1], false)
                        {
                            let rally = if !pier
                                && guarded
                                && !shore_transfer(stop[0], stop[1], wait[0], wait[1], false)
                            {
                                land
                            } else {
                                wait
                            };
                            return Some((land, stop, rally));
                        }
                    }
                }
            }
            None
        };
        let (dock, port, rally) = shore(1.)?;
        let (beach, sea, _) = shore(-1.)?;
        if guarded {
            let mut piers = Vec::new();
            if docked {
                self.ship_obstacles(dock, &mut piers, true);
            }
            self.ferry_route(port, sea, &piers)?;
            self.ferry_route(sea, port, &piers)?;
        }
        if self.segment(dock, beach, false) || self.path(port, sea, true, &[]).is_none() {
            return None;
        }
        Some([dock, port, rally, sea, beach])
    }
}

#[repr(u32)]
#[derive(Debug, PartialEq, Eq)]
pub enum Ferry {
    Wait,
    Sail,
    Land,
    Return,
    Muster,
}

/// Derive the next order from the owned boat rather than a separate clock
/// or queue. A lost dock need not strand troops already in transit.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn expedition_ferry(
    busy: bool,
    loaded: bool,
    at_sea: f64,
    at_port: f64,
    launched: bool,
) -> Ferry {
    match () {
        _ if busy => Ferry::Wait,
        _ if loaded && at_sea > 0.1 => Ferry::Sail,
        _ if loaded => Ferry::Land,
        _ if at_port > 0.1 => Ferry::Return,
        _ if launched => Ferry::Muster,
        _ => Ferry::Wait,
    }
}

const OPENING_TICKS: u32 = 3000;

// Give the first waves time to establish a beachhead. A Bronze Age
// army can otherwise be stuck using one boat while saving for four
// barracks. Keep the same replacement budget as later periods.
fn reinforcement_window(epoch: u32, tick: u32) -> bool {
    epoch >= 5 || (epoch == 4 && tick >= OPENING_TICKS)
}

/// On larger land masses defenders can reach the beach before the first wave
/// clears it. On smaller ones wait until both detachments are ready while
/// leaving a full detachment to defend the home shore. Smaller forces
/// use the lower threshold during the reinforcement window if they can replace the dock
/// and both boats even after paying for a second ferry.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn expedition_fleet(
    short_crossing: bool,
    troops: u32,
    wood: u32,
    epoch: u32,
    tick: u32,
    modern: bool,
) -> u32 {
    let price = if modern {
        crate::transport::ferry_wood()
    } else {
        transport_wood()
    };
    expedition_fleet_quote(short_crossing, troops, wood, epoch, tick, price, DOCK_WOOD)
}

/// Reserve the actual dock and ferry prices for this seat.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn expedition_fleet_quote(
    short_crossing: bool,
    troops: u32,
    wood: u32,
    epoch: u32,
    tick: u32,
    price: u32,
    dock: u32,
) -> u32 {
    let capacity = DETACHMENT;
    let surplus =
        reinforcement_window(epoch, tick) && wood >= dock.saturating_add(price.saturating_mul(3));
    let required = if short_crossing || surplus {
        capacity + 2
    } else {
        3 * capacity
    };
    // A long late crossing can consume two full waves before a single
    // defender falls. Keep two guards and the full fleet replacement cost.
    if !short_crossing
        && tick >= 4 * OPENING_TICKS
        && troops >= 3 * capacity + 2
        && wood >= dock.saturating_add(price.saturating_mul(4))
    {
        return 3;
    }
    1 + u32::from(troops >= required)
}

/// Without a base, only tie down a guard when a second soldier can board
/// at this shore or a loaded ferry still needs its destination.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn expedition_relay(idle: bool, local: u32, aboard: u32) -> bool {
    idle && local > 0 && (local > 1 || aboard > 0)
}

/// A sole survivor cannot leave a home guard. Alternate the search
/// window by seat so two stranded armies do not simply exchange islands.
/// Only an idle soldier without a local contact may start a rescue.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn expedition_rescue(seat: u32, tick: u32, idle: bool, local_contact: bool) -> bool {
    idle && !local_contact && seat == (tick / 1200) % 2
}

/// After losing the town, a relay calculated from a soldier's position
/// can stop on the central islet. Aim for one of the two outer shores.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn expedition_outer_shore(x: f64, z: f64, width: f64) -> bool {
    width > 0. && x.hypot(z) >= width * 0.15
}

/// Scout already charted land when the remaining troops are spread
/// over both islands. Vary bearings by squad and every 20 seconds.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn expedition_patrol(tick: u32, leader: u32, attempt: u32) -> u32 {
    (tick / 200 + leader % 16 + attempt % 16) % 16
}

/// After losing the final outpost there is no longer a rendezvous point.
/// Probe two rings within transfer distance around a stopped ferry.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn expedition_beach(attempt: usize, axis: usize) -> f64 {
    let Some(radius) = [3.5, 5.5].get(attempt / super::RING.len()) else {
        return f64::NAN;
    };
    let direction = super::RING[attempt % super::RING.len()];
    let Some(component) = direction.get(axis) else {
        return f64::NAN;
    };
    component * radius / direction[0].hypot(direction[1])
}

/// Keep a guard on the home island. Suspend new departures during a raid.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn expedition_size(home: u32, raid: bool) -> u32 {
    if raid {
        0
    } else {
        home.saturating_sub(1).min(DETACHMENT)
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn expedition_home(x: f64, z: f64, tx: f64, tz: f64) -> bool {
    x * tx + z * tz >= 0.
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn expedition_withdraw(hp: u32, max_hp: u32, allies: u32, foes: u32) -> bool {
    hp.saturating_mul(4) <= max_hp && foes > allies
}

/// A land detachment cannot follow a boat into open water. Take a shot
/// only from the current position, and keep the nearest eligible contact.
/// Distances are in metres, including the target footprint in reach.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn expedition_shot(distance: f64, reach: f64, nearest: f64) -> bool {
    distance >= 0. && reach.is_finite() && distance <= reach + 1e-8 && distance < nearest
}

/// Weight damage per attack interval by the number of hits a recruit
/// could withstand against this observed unit. Ignore invalid matchups.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn expedition_score(dealt: u32, taken: u32, interval: f64, hp: u32) -> f64 {
    if interval <= 0. || !interval.is_finite() {
        return 0.;
    }
    f64::from(dealt) * f64::from(hp) / (interval * f64::from(taken.max(1)))
}

fn coordinate_crossing(long_crossing: bool, tick: u32) -> bool {
    long_crossing || tick >= 2 * OPENING_TICKS
}

/// Keep the fast first-contact order during the opening rush.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn expedition_coordinate(long_crossing: bool, tick: u32, contacts: u32) -> bool {
    coordinate_crossing(long_crossing, tick) && tick >= OPENING_TICKS && contacts > 1
}

/// Compare visible combatants on the landing shore. Prefer a target
/// that the whole group can close on. Finishing a wounded opponent is
/// worth up to four metres of extra travel, retaining a lock one metre.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn expedition_target(
    mean_distance: f64,
    hp: u32,
    max_hp: u32,
    engaged: bool,
) -> f64 {
    let fraction = f64::from(hp.min(max_hp)) / f64::from(max_hp.max(1));
    mean_distance + 4. * fraction - f64::from(engaged)
}

/// Pair late reinforcements on long crossings. Release the lead boat on
/// the next half-minute boundary even if the second one cannot return.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn expedition_convoy(
    long_crossing: bool,
    epoch: u32,
    reserve: u32,
    port_distance: f64,
    tick: u32,
) -> bool {
    coordinate_crossing(long_crossing, tick)
        && reinforcement_window(epoch, tick)
        && reserve > 1
        && port_distance <= 0.1
        && !tick.is_multiple_of(300)
}

/// After twenty minutes, a group that can spare two soldiers beyond
/// the local defenders may disrupt production instead of chasing guards.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn expedition_raid(tick: u32, group: u32, defenders: u32) -> bool {
    tick >= 4 * OPENING_TICKS && group >= defenders.saturating_add(2)
}

/// At ten ticks per second allow a partial load at twelve-second intervals.
/// The schedule uses the simulation clock and needs no extra state on reload.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn expedition_depart(ready: u32, wanted: u32, elapsed: u32) -> bool {
    ready > 0 && ready <= wanted && (ready == wanted || elapsed % 120 == 110)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn idle_melee_party_breaks_cover_only_if_necessary() {
        let map = Terrain::new(5, 0, 2, 211).unwrap();
        let start = [7.803122292025696, -35.0431222920257];
        let enemy = [11.557017308206632, -37.791999968103056];
        let walls = [[9.238795325112868, -38.4131656763491, 2.], [6., -33.24, 2.]];
        assert!(map.path(start, enemy, false, &[]).is_some());
        assert_eq!(map.breach_target(start, enemy, 0.7, &walls, 1), Some(0));
        assert_eq!(map.breach_target(start, enemy, 0.7, &walls, 0), None);
        assert_eq!(map.breach_target(start, enemy, 5., &walls, 1), None);
        assert_eq!(map.breach_target(start, enemy, 0.7, &walls, 3), None);
        assert_eq!(
            map.breach_target(start, [7.6, -36.35], 0.7, &walls, 1),
            None
        );
    }

    #[test]
    fn rescue_leaves_the_islet_for_a_reachable_outer_beach() {
        let map = Terrain::new(5, 0, 2, 73).unwrap();
        for (ship, origin) in [
            (
                [-4.809324201738113, -10.176490482596996],
                [-4.809324201738113, -6.676490482596996],
            ),
            (
                [6.429776085016734, 10.676767998170678],
                [6.429776085016734, 7.1767679981706785],
            ),
        ] {
            let stop = map.rescue_stop(ship, origin).unwrap();
            assert!(map.path(ship, stop, true, &[]).is_some());
            assert!(!expedition_home(stop[0], stop[1], origin[0], origin[1]));
            assert!((0..16).any(|i| {
                let p = [
                    stop[0] + expedition_beach(i, 0),
                    stop[1] + expedition_beach(i, 1),
                ];
                map.surface(p, 0.35, false)
                    && expedition_outer_shore(p[0], p[1], map.width)
                    && map.path(origin, p, false, &[]).is_none()
            }));
            assert!(map.rescue_stop(origin, ship).is_none());
        }
    }

    #[test]
    fn relief_ferry_reaches_a_beach_connected_to_the_contact() {
        for seed in [17, 42, 73, 137] {
            let map = Terrain::new(5, 0, 2, seed).unwrap();
            let target = map.starts[1];
            let ship = (0..8)
                .find_map(|i| map.expedition(map.starts[0], i))
                .unwrap()[1];
            let stop = map.relief_shore(ship, target).unwrap();
            assert!(map.path(ship, stop, true, &[]).is_some());
            assert!((0..16).any(|i| {
                let point = [
                    stop[0] + expedition_beach(i, 0),
                    stop[1] + expedition_beach(i, 1),
                ];
                map.path(point, target, false, &[]).is_some()
            }));
            assert_eq!(map.relief_shore(target, ship), None);
            assert_eq!(map.relief_shore(ship, [f64::NAN, 0.]), None);
        }
    }

    #[test]
    fn lone_survivors_alternate_search_without_interrupting_a_fight() {
        for tick in [0, 1199, 1200, 2399, 2400] {
            let seat = (tick / 1200) % 2;
            assert!(expedition_rescue(seat, tick, true, false));
            assert!(!expedition_rescue(1 - seat, tick, true, false));
            assert!(!expedition_rescue(seat, tick, true, true));
            assert!(!expedition_rescue(seat, tick, false, false));
        }
    }

    #[test]
    fn patrol_covers_every_bearing_and_rotates() {
        let mask = (0..16).fold(0, |mask, i| mask | (1 << expedition_patrol(199, 31, i)));
        assert_eq!(mask, 0xffff);
        assert!(!expedition_outer_shore(4., -6., 100.));
        assert!(expedition_outer_shore(0., 15., 100.));
        assert!(!expedition_outer_shore(0., 15., 200.));
        assert_eq!(expedition_patrol(199, 31, 0), 15);
        assert_eq!(expedition_patrol(200, 31, 0), 0);
        assert!(expedition_patrol(u32::MAX, u32::MAX, u32::MAX) < 16);
    }

    #[test]
    fn short_crossing_waits_for_sustained_pressure() {
        assert!(!expedition_coordinate(false, 5999, 2));
        assert!(expedition_coordinate(false, 6000, 2));
        assert!(!expedition_convoy(false, 4, 2, 0., 5990));
        assert!(expedition_convoy(false, 4, 2, 0., 6010));
        assert!(!expedition_raid(11999, 5, 2));
        assert!(!expedition_raid(12000, 3, 2));
        assert!(expedition_raid(12000, 4, 2));
    }

    #[test]
    fn third_ferry_requires_reserves_and_a_long_crossing() {
        let wood = DOCK_WOOD + 4 * transport_wood();
        assert_eq!(expedition_fleet(false, 14, wood, 5, 12000, false), 3);
        assert_eq!(expedition_fleet(false, 14, wood - 1, 5, 12000, false), 2);
        assert_eq!(expedition_fleet(false, 13, wood, 5, 12000, false), 2);
        assert_eq!(expedition_fleet(true, 14, wood, 5, 12000, false), 2);
        assert_eq!(expedition_fleet(false, 14, wood, 5, 11999, false), 2);
    }

    #[test]
    fn landing_group_finishes_nearby_targets_without_a_long_chase() {
        assert!(!expedition_coordinate(true, 2999, 2));
        assert!(expedition_coordinate(true, 3000, 2));
        assert!(!expedition_coordinate(false, 3000, 2));
        assert!(!expedition_coordinate(true, 3000, 1));
        let nearby = expedition_target(2., 100, 100, false);
        assert!(expedition_target(4., 25, 100, false) < nearby);
        assert!(expedition_target(7., 1, 100, true) > nearby);
        assert!(expedition_target(2.5, 100, 100, true) < nearby);
    }

    #[test]
    fn reinforcement_waits_only_at_the_home_port_and_has_a_deadline() {
        assert!(expedition_convoy(true, 5, 2, 0.1, 2990));
        assert!(!expedition_convoy(true, 5, 2, 0., 3000));
        assert!(!expedition_convoy(true, 5, 2, 1., 2990));
        assert!(!expedition_convoy(true, 5, 1, 0., 2990));
        assert!(!expedition_convoy(true, 4, 2, 0., 2990));
        assert!(!expedition_convoy(true, 4, 2, 0., 3000));
        assert!(expedition_convoy(true, 4, 2, 0., 3010));
        assert!(!expedition_convoy(false, 5, 2, 0., 2990));
    }
    #[test]
    fn second_ferry_needs_a_spare_detachment() {
        assert_eq!(expedition_fleet(true, 5, 0, 5, 0, false), 1);
        assert_eq!(expedition_fleet(true, 6, 0, 5, 0, false), 2);
        assert_eq!(expedition_fleet(false, 11, 0, 5, 0, false), 1);
        assert_eq!(expedition_fleet(false, 12, 0, 5, 0, false), 2);
        let surplus = DOCK_WOOD + 3 * transport_wood();
        assert_eq!(expedition_fleet(false, 8, surplus - 1, 5, 0, false), 1);
        assert_eq!(expedition_fleet(false, 8, surplus, 4, 0, false), 1);
        assert_eq!(expedition_fleet(false, 8, surplus - 1, 4, 3000, false), 1);
        assert_eq!(expedition_fleet(false, 8, surplus, 4, 2999, false), 1);
        assert_eq!(expedition_fleet(false, 8, surplus, 4, 3000, false), 2);
        assert_eq!(expedition_fleet(false, 8, surplus, 5, 0, false), 2);
        assert_eq!(expedition_fleet(false, 5, surplus, 5, 0, false), 1);
        assert!(!expedition_relay(false, 3, 0));
        assert!(!expedition_relay(true, 1, 0));
        assert!(expedition_relay(true, 2, 0));
        assert!(expedition_relay(true, 1, 1));
        for i in 0..16 {
            let (x, z) = (expedition_beach(i, 0), expedition_beach(i, 1));
            assert!(shore_transfer(0., 0., x, z, false));
            assert!((x.hypot(z) - if i < 8 { 3.5 } else { 5.5 }).abs() < 1e-8);
        }
        assert!(expedition_beach(16, 0).is_nan());
        assert!(expedition_beach(0, 2).is_nan());
    }
    #[test]
    fn coastal_targets_require_an_immediate_shot() {
        assert!(expedition_shot(1.05, 1.05, f64::INFINITY));
        assert!(!expedition_shot(1.051, 1.05, f64::INFINITY));
        assert!(!expedition_shot(1., 1.05, 1.));
        assert!(!expedition_shot(f64::NAN, 1.05, f64::INFINITY));
        assert!(expedition_shot(3., 5., 4.));
    }

    #[test]
    fn both_boat_endpoints_and_waiting_place_are_legal() {
        for kind in [4, 5] {
            for size in 0..crate::terrain::terrain_size_count() {
                for seed in [42, 73] {
                    let map = Terrain::new(kind, size, 2, seed).unwrap();
                    for &home in &map.starts {
                        let [dock, port, rally, sea, beach] =
                            (0..8).find_map(|i| map.expedition(home, i)).unwrap();
                        assert_eq!(map.landing(dock), Some(port));
                        assert_eq!(map.landing(beach), Some(sea));
                        assert!(shore_transfer(port[0], port[1], rally[0], rally[1], false));
                        assert!(!expedition_home(beach[0], beach[1], home[0], home[1]));
                    }
                }
            }
        }
        let map = Terrain::new(3, 0, 2, 42).unwrap();
        assert_eq!(map.expedition(map.starts[0], 0), None);
    }
    #[test]
    fn home_guard_and_outnumbered_retreat() {
        assert_eq!(expedition_ferry(true, true, 20., 0., true), Ferry::Wait);
        assert_eq!(expedition_ferry(false, true, 20., 0., true), Ferry::Sail);
        assert_eq!(expedition_ferry(false, true, 0., 20., true), Ferry::Land);
        assert_eq!(expedition_ferry(false, false, 0., 20., true), Ferry::Return);
        assert_eq!(expedition_ferry(false, false, 20., 0., true), Ferry::Muster);
        assert_eq!(expedition_size(4, false), 3);
        assert_eq!(expedition_size(10, false), 4);
        assert_eq!(expedition_size(4, true), 0);
        assert!(expedition_depart(4, 4, 0));
        assert!(!expedition_depart(1, 4, 100));
        assert!(expedition_depart(1, 4, 110));
        assert!(!expedition_depart(0, 4, 110));
        assert!(expedition_withdraw(25, 100, 1, 2));
        assert!(!expedition_withdraw(26, 100, 1, 2));
        assert!(!expedition_withdraw(25, 100, 2, 2));
        assert!(expedition_score(22, 5, 2., 90) > expedition_score(22, 10, 2., 90));
    }

    #[test]
    fn fleet_reserves_use_the_effective_dock_and_ferry_prices() {
        for (dock, price) in [(DOCK_WOOD, 200), (DOCK_WOOD, 250), (149, 200), (149, 250)] {
            let reserve = dock + 3 * price;
            assert_eq!(
                expedition_fleet_quote(false, 8, reserve - 1, 5, 0, price, dock),
                1
            );
            assert_eq!(
                expedition_fleet_quote(false, 8, reserve, 5, 0, price, dock),
                2
            );
            let late = dock + 4 * price;
            assert_eq!(
                expedition_fleet_quote(false, 14, late - 1, 5, 12000, price, dock),
                2
            );
            assert_eq!(
                expedition_fleet_quote(false, 14, late, 5, 12000, price, dock),
                3
            );
        }
    }
}
