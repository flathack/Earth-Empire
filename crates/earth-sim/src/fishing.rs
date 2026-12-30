//! Both profiles use the same dock and ordered fishing upgrades.
//! Timings are source milliseconds, independent of the host's game speed.

pub mod trip;

pub const SCHOOL_FOOD: u32 = 450;
pub const DOCK_HP: u32 = 2000;
pub const DOCK_WOOD: u32 = 175;
pub const DOCK_MS: u32 = 45000;
pub const BOAT_WOOD: u32 = 50;
pub const BOAT_MS: u32 = 30000;
pub const UPGRADE_MS: u32 = 45000;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Boat {
    pub object: u32,
    pub first_epoch: u32,
    pub hp: u32,
    pub speed_hundredths: u32,
}

pub const BOATS: [Boat; 5] = [
    Boat {
        object: 108,
        first_epoch: 2,
        hp: 120,
        speed_hundredths: 65,
    },
    Boat {
        object: 109,
        first_epoch: 4,
        hp: 280,
        speed_hundredths: 70,
    },
    Boat {
        object: 365,
        first_epoch: 8,
        hp: 420,
        speed_hundredths: 75,
    },
    Boat {
        object: 211,
        first_epoch: 11,
        hp: 700,
        speed_hundredths: 80,
    },
    Boat {
        object: 332,
        first_epoch: 13,
        hp: 900,
        speed_hundredths: 80,
    },
];

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Upgrade {
    pub to: Boat,
    pub food: u32,
    pub wood: u32,
}

/// The host supplies the number of completed consecutive upgrades, never the
/// highest epoch reached. A late start does not imply free research here.
pub fn available(epoch: u32, expansion: bool, completed: u32) -> Option<Boat> {
    let boat = *BOATS.get(completed as usize)?;
    (boat.first_epoch..=if expansion { 15 } else { 14 })
        .contains(&epoch)
        .then_some(boat)
}

pub fn next_upgrade(epoch: u32, expansion: bool, completed: u32) -> Option<Upgrade> {
    let cost = *[50, 105, 150, 130].get(completed as usize)?;
    let to = available(epoch, expansion, completed + 1)?;
    Some(Upgrade {
        to,
        food: cost,
        wood: cost,
    })
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn fishing_boat(epoch: u32, expansion: bool, completed: u32) -> u32 {
    available(epoch, expansion, completed).map_or(0, |b| b.object)
}

// Match the scenario's existing production clock. The speed conversion,
// capacity and work interval still require a live reference measurement.
const MS_PER_TICK: u32 = 500;
const CAPACITY: u32 = 20;
const CATCH_TICKS: u32 = 2;

/// Each improvement costs equal amounts of wood and food. Zero means
/// the next hull is unavailable or the final improvement is complete.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn boat_upgrade_cost(epoch: u32, expansion: bool, level: u32) -> u32 {
    next_upgrade(epoch, expansion, level).map_or(0, |u| u.food)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn boat_upgrade_ticks() -> u32 {
    UPGRADE_MS / MS_PER_TICK
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn dock_wood() -> u32 {
    DOCK_WOOD
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn dock_ticks() -> u32 {
    DOCK_MS / MS_PER_TICK
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn dock_hp() -> u32 {
    DOCK_HP
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn boat_wood() -> u32 {
    BOAT_WOOD
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn boat_ticks() -> u32 {
    BOAT_MS / MS_PER_TICK
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn boat_hp(level: u32) -> u32 {
    BOATS.get(level as usize).map_or(0, |boat| boat.hp)
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn fish_food() -> u32 {
    SCHOOL_FOOD
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn boat_capacity() -> u32 {
    CAPACITY
}

/// Keep the entire footprint clear of the ford and preserve the exact hit point.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn dock_site(x: f64, z: f64, river: bool) -> bool {
    river && (8.0..=47.0).contains(&x.abs()) && (3.8..=5.5).contains(&z.abs())
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn dock_exit(z: f64) -> f64 {
    1.4_f64.copysign(z)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn boat_water(x: f64, z: f64) -> bool {
    (6.0..=49.0).contains(&x.abs()) && z.abs() <= 2.0
}

/// Each side of the ford is a convex channel. A straight segment between
/// two legal points on the same side stays in that channel for its full length.
pub fn sail(x: f64, z: f64, tx: f64, tz: f64, reach: f64, level: u32) -> [f64; 3] {
    river_step(x, z, tx, tz, reach, vessel_speed(level, false))
}

fn vessel_speed(level: u32, ferry: bool) -> u32 {
    if ferry {
        crate::transport::ferry_speed(level)
    } else {
        BOATS.get(level as usize).map_or(0, |b| b.speed_hundredths)
    }
}

pub(crate) fn river_step(x: f64, z: f64, tx: f64, tz: f64, reach: f64, speed: u32) -> [f64; 3] {
    let idle = [x, z, 0.];
    if !boat_water(x, z)
        || !boat_water(tx, tz)
        || x.signum() != tx.signum()
        || !reach.is_finite()
        || reach < 0.
    {
        return idle;
    }
    advance(x, z, tx, tz, reach, speed)
}

// The terrain planner has already checked each segment of a coastal route.
fn advance(x: f64, z: f64, tx: f64, tz: f64, reach: f64, speed: u32) -> [f64; 3] {
    if speed == 0 {
        return [x, z, 0.];
    }
    let (dx, dz) = (tx - x, tz - z);
    let distance = (dx * dx + dz * dz).sqrt();
    if distance <= reach {
        return [x, z, 1.];
    }
    let speed = f64::from(speed) * f64::from(MS_PER_TICK) / 100_000.;
    let remaining = distance - reach;
    if remaining <= speed && reach == 0. {
        return [tx, tz, 1.];
    }
    let ratio = remaining.min(speed) / distance;
    [
        x + ratio * dx,
        z + ratio * dz,
        f64::from(remaining <= speed),
    ]
}

/// The host debits a shared shoal in stable entity order. Never overfill or
/// send an empty boat home if another boat takes the last fish first.
pub fn catch(effort: u32, load: u32, stock: u32) -> [f64; 4] {
    catch_with_civilization(effort, load, stock, 0)
}

// Progress is persistent while the same fishing order is active.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn boat_valid_effort(effort: u32, third: u32) -> bool {
    if crate::civilization::fishing_bonus(third) == 0 {
        effort < CATCH_TICKS
    } else {
        effort < CATCH_TICKS * 100 && effort.is_multiple_of(40)
    }
}

// Preserve whole-tick effort for old replays. A boosted fishing order instead
// keeps hundredths of a tick, including the remainder during the return trip.
fn catch_with_civilization(effort: u32, load: u32, stock: u32, third: u32) -> [f64; 4] {
    if load >= CAPACITY || stock == 0 {
        return [0., load.into(), stock.into(), f64::from(load > 0)];
    }
    let bonus = crate::civilization::fishing_bonus(third);
    let scale = if bonus == 0 { 1 } else { 100 };
    let threshold = CATCH_TICKS * scale;
    let progress = effort.min(threshold - 1) + scale + bonus;
    if progress < threshold {
        return [progress.into(), load.into(), stock.into(), 0.];
    }
    [
        (progress - threshold).into(),
        (load + 1).into(),
        (stock - 1).into(),
        f64::from(load + 1 == CAPACITY || stock == 1),
    ]
}

// Borrowed WASM results must be read before the next call of the same kind.
#[cfg(target_arch = "wasm32")]
#[unsafe(no_mangle)]
pub extern "C" fn boat_step(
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
) -> *const f64 {
    use std::cell::Cell;
    thread_local! {static OUTPUT: Cell<[f64;3]>=const {Cell::new([0.;3])};}
    OUTPUT.with(|buf| {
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
        buf.set(if coastal {
            advance(x, z, tx, tz, reach, speed)
        } else {
            river_step(x, z, tx, tz, reach, speed)
        });
        buf.as_ptr().cast()
    })
}

#[cfg(target_arch = "wasm32")]
#[unsafe(no_mangle)]
pub extern "C" fn boat_fish(effort: u32, load: u32, stock: u32, third: u32) -> *const f64 {
    use std::cell::Cell;
    thread_local! {static OUTPUT: Cell<[f64;4]>=const {Cell::new([0.;4])};}
    OUTPUT.with(|buf| {
        buf.set(catch_with_civilization(effort, load, stock, third));
        buf.as_ptr().cast()
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn epoch_alone_never_skips_an_upgrade() {
        for expansion in [false, true] {
            assert_eq!(fishing_boat(1, expansion, 0), 0);
            assert_eq!(fishing_boat(14, expansion, 0), 108);
            for (i, (epoch, object, cost)) in
                [(4, 109, 50), (8, 365, 105), (11, 211, 150), (13, 332, 130)]
                    .into_iter()
                    .enumerate()
            {
                let level = i as u32;
                assert_eq!(next_upgrade(epoch - 1, expansion, level), None);
                assert_eq!(fishing_boat(epoch - 1, expansion, level + 1), 0);
                let u = next_upgrade(epoch, expansion, level).unwrap();
                assert_eq!((u.to.object, u.food, u.wood), (object, cost, cost));
                assert_eq!(fishing_boat(epoch, expansion, level + 1), object);
            }
            assert_eq!(next_upgrade(14, expansion, 4), None);
            assert_eq!(next_upgrade(14, expansion, u32::MAX), None);
            assert_eq!(
                fishing_boat(15, expansion, 4),
                if expansion { 332 } else { 0 }
            );
            assert_eq!(fishing_boat(16, expansion, 4), 0);
        }
    }

    #[test]
    fn exact_shore_and_launch_limits() {
        for sign in [-1., 1.] {
            for x in [8., 11.123456, 47.] {
                for z in [3.8, 4.234567, 5.5] {
                    assert!(dock_site(sign * x, sign * z, true));
                    assert!(!dock_site(sign * x, sign * z, false));
                    let exit = dock_exit(sign * z);
                    assert_eq!(exit, sign * 1.4);
                    assert!(boat_water(sign * x, exit));
                }
            }
        }
        for (x, z) in [
            (7.99999, 4.),
            (47.00001, -4.),
            (9., 3.79999),
            (9., 5.50001),
            (f64::NAN, 4.),
            (9., f64::INFINITY),
        ] {
            assert!(!dock_site(x, z, true));
        }
    }

    #[test]
    fn ferries_follow_hull_speed_without_crossing_the_ford() {
        for (level, dx) in [0.30, 0.35, 0.325, 0.35, 0.35, 0.35]
            .into_iter()
            .enumerate()
        {
            let speed = vessel_speed(level as u32, true);
            assert_eq!(river_step(10., 1., 11., 1., 0., speed), [10. + dx, 1., 0.]);
            assert_eq!(river_step(10., 1., -11., 1., 0., speed), [10., 1., 0.]);
            assert_eq!(advance(55., 20., 55., 21., 0., speed), [55., 20. + dx, 0.]);
        }
        assert_eq!(vessel_speed(6, true), 0);
    }

    #[test]
    fn sailing_respects_the_ford_and_stops_in_range() {
        for (tx, tz) in [
            (-10., 0.),
            (5.99999, 1.),
            (49.00001, 0.),
            (20., -2.00001),
            (f64::NAN, 0.),
        ] {
            assert_eq!(sail(10., 1., tx, tz, 100., 0), [10., 1., 0.]);
        }
        assert_eq!(sail(10., 1., 11., 1., 0., 0), [10.325, 1., 0.]);
        assert_eq!(sail(10., 1., 11., 1., 0.75, 0), [10.25, 1., 1.]);
        assert_eq!(sail(10., 1., 11., 1., 1., 0), [10., 1., 1.]);
        assert_eq!(sail(10., 1., 11., 1., 0., 5), [10., 1., 0.]);
        for sign in [-1., 1.] {
            let mut step = [sign * 6., -2., 0.];
            for _ in 0..150 {
                step = sail(step[0], step[1], sign * 49., 2., 0., 0);
                assert!(boat_water(step[0], step[1]));
                assert_eq!(step[0].signum(), sign);
            }
            assert_eq!(step, [sign * 49., 2., 1.]);
        }
    }

    #[test]
    fn catch_conserves_food_and_returns_partial_cargo() {
        assert_eq!(catch(0, 0, 450), [1., 0., 450., 0.]);
        assert_eq!(catch(1, 0, 450), [0., 1., 449., 0.]);
        assert_eq!(catch(1, 19, 431), [0., 20., 430., 1.]);
        assert_eq!(catch(0, 20, 430), [0., 20., 430., 1.]);
        assert_eq!(catch(1, 9, 1), [0., 10., 0., 1.]);
        assert_eq!(catch(1, 7, 0), [0., 7., 0., 1.]);
        assert_eq!(catch(1, 0, 0), [0., 0., 0., 0.]);
    }

    #[test]
    fn boosted_orders_keep_fractional_effort_between_trips() {
        let (mut effort, mut load, mut stock) = (0, 0, 450);
        let mut trips = Vec::new();
        for tick in 1..=100 {
            let result = catch_with_civilization(effort, load, stock, 32);
            [effort, load, stock, _] = result.map(|v| v as u32);
            assert_eq!(450 - stock, tick * 6 / 10);
            if result[3] == 1. {
                trips.push(tick);
                assert_eq!(load, CAPACITY);
                load = 0;
            }
        }
        assert_eq!(trips, [34, 67, 100]);
        assert_eq!(catch_with_civilization(80, 19, 1, 32), [0., 20., 0., 1.]);
        assert_eq!(catch_with_civilization(120, 0, 0, 32), [0.; 4]);
    }
}
