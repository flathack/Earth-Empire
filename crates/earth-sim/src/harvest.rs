//! Gathering rules. The effort scale is part of the save format.
/// Both profiles apply the same reductions to the two wild food jobs.
/// Index zero is the first purchase. Farms and fishing have separate rules.
const FORAGING: [(u32, u32, u32); 5] = [
    (3, 75, 15),
    (5, 100, 12),
    (8, 125, 9),
    (11, 150, 6),
    (13, 175, 5),
];

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn forage_epoch(index: u32) -> u32 {
    FORAGING.get(index as usize).map_or(0, |row| row.0)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn forage_food(index: u32) -> u32 {
    FORAGING.get(index as usize).map_or(0, |row| row.1)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn forage_percent(index: u32) -> u32 {
    FORAGING.get(index as usize).map_or(0, |row| row.2)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn forage_ticks() -> u32 {
    50 // 25 seconds at 1/5 scenario duration and 10 ticks per second
}

pub const CAPACITY: u32 = 10;
const BASE: u32 = 2000;

/// Only new reference-clock matches use three half-second steps per unit.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn gather_interval(revised: bool) -> u32 {
    if revised { 3000 } else { BASE }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn harvest_base() -> u32 {
    BASE
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn harvest_upgrade(cost: u32, reduction: u32) -> u32 {
    // Round at every link, including the half-way case.
    (cost * 100u32.saturating_sub(reduction) + 50) / 100
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn harvest_return(
    version: u32,
    load: u32,
    returning: bool,
    same_goods: bool,
) -> bool {
    returning || load > 0 && (!same_goods || version >= 1 && load >= CAPACITY)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn harvest_limit(revision: u32, expansion: bool, preset: u32, berries: bool) -> u32 {
    use crate::orbit::powers::Power;
    // In free play the bonus is passive from epoch I. Orbit has its own timer.
    if revision < 2 && berries {
        u32::MAX
    } else if revision >= 2 && Power::for_preset(expansion, preset) == Some(Power::DeepMining) {
        7
    } else {
        6
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn mine_open(assigned: u32, requested: u32, limit: u32) -> bool {
    requested <= limit && assigned <= limit - requested
}

#[derive(Debug, PartialEq)]
pub struct Progress {
    pub effort: f64,
    pub load: u32,
    pub stock: f64,
    pub returning: bool,
}

pub fn gather(
    effort: f64,
    load: u32,
    stock: f64,
    interval: u32,
    farm: bool,
    legacy: bool,
) -> Progress {
    let (increment, cost) = if legacy {
        (10., f64::from(interval) / 100.)
    } else {
        (1000., f64::from(interval))
    };
    let mut next = Progress {
        effort: effort + increment,
        load,
        stock,
        returning: false,
    };
    if next.effort >= cost && stock > 0. {
        next.effort -= cost;
        next.load += 1;
        if !farm {
            next.stock -= 1.;
        }
        next.returning = next.load >= CAPACITY || next.stock == 0.;
    }
    next
}

#[cfg(target_arch = "wasm32")]
#[unsafe(no_mangle)]
pub extern "C" fn harvest_tick(
    effort: f64,
    load: u32,
    stock: f64,
    interval: u32,
    farm: bool,
    legacy: bool,
) -> *const f64 {
    use std::cell::Cell;
    thread_local! {static OUTPUT:Cell<[f64;4]>=const {Cell::new([0.;4])};}
    let next = gather(effort, load, stock, interval, farm, legacy);
    OUTPUT.with(|buf| {
        buf.set([
            next.effort,
            next.load.into(),
            next.stock,
            u32::from(next.returning).into(),
        ]);
        buf.as_ptr().cast()
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn capacity_survives_reassignment() {
        assert!(harvest_return(1, 10, false, true));
        assert!(!harvest_return(0, 10, false, true));
        assert!(harvest_return(0, 3, false, false));
        assert!(!harvest_return(1, 3, false, true));
        assert!(mine_open(5, 1, 6));
        assert!(!mine_open(5, 2, 6));
    }
    #[test]
    fn last_unit_and_farm() {
        let last = gather(1000., 4, 1., BASE, false, false);
        assert_eq!(
            last,
            Progress {
                effort: 0.,
                load: 5,
                stock: 0.,
                returning: true
            }
        );
        let farm = gather(1000., 9, 100., BASE, true, false);
        assert_eq!(farm.stock, 100.);
        assert_eq!(farm.load, 10);
        assert!(farm.returning);
    }
    #[test]
    fn cumulative_research_preserves_remainders() {
        let axe = harvest_upgrade(BASE, 15);
        assert_eq!(axe, 1700);
        assert_eq!(harvest_upgrade(axe, 12), 1496);
        assert_eq!(harvest_upgrade(1250, 15), 1063);
        assert_eq!(gather(1000., 0, 500., axe, false, false).effort, 300.);
        assert_eq!(gather(10., 0, 500., axe, false, true).effort, 3.);
    }
}

#[test]
fn advanced_mining_only_for_the_expansion_preset_in_new_games() {
    for preset in 0..=24 {
        for berries in [false, true] {
            assert_eq!(harvest_limit(2, false, preset, berries), 6);
            assert_eq!(
                harvest_limit(2, true, preset, berries),
                if preset == 21 { 7 } else { 6 }
            );
            assert_eq!(
                harvest_limit(1, true, preset, berries),
                if berries { u32::MAX } else { 6 }
            );
        }
    }
    assert!(mine_open(6, 1, 7));
    assert!(!mine_open(6, 2, 7));
    assert!(!mine_open(u32::MAX, 1, 7));
}
