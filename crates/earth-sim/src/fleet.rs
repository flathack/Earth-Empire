//! Dock orders and hull changes. Codes match the production completion tags.
use crate::{civic, civilization, fishing, navy, transport};

const FISHING: u32 = 5;
const FERRY: u32 = 6;
const FRIGATE: u32 = 7;

/// Wood, food, iron, duration. Zero wood means unavailable.
pub fn quote(kind: u32, epoch: u32, expansion: bool, level: u32) -> [u32; 4] {
    match kind {
        FISHING => {
            let cost = fishing::boat_upgrade_cost(epoch, expansion, level);
            [cost, cost, 0, fishing::boat_upgrade_ticks()]
        }
        FERRY => [
            transport::ferry_upgrade(epoch, expansion, level),
            0,
            0,
            transport::ferry_upgrade_ticks(),
        ],
        FRIGATE => {
            let next = navy::frigate_upgrade(epoch, expansion, level);
            if next == 0 {
                return [0; 4];
            }
            let cost = navy::frigate_cost(next);
            [cost, 0, cost, navy::frigate_ticks(next)]
        }
        _ => [0; 4],
    }
}

#[cfg(target_arch = "wasm32")]
#[unsafe(no_mangle)]
pub extern "C" fn fleet_quote(kind: u32, epoch: u32, expansion: bool, level: u32) -> *const u32 {
    thread_local! {static RESULT:std::cell::Cell<[u32;4]>=const {std::cell::Cell::new([0;4])};}
    RESULT.with(|out| {
        out.set(quote(kind, epoch, expansion, level));
        out.as_ptr().cast()
    })
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn fleet_hp(kind: u32, level: u32, revision: u32, low: u32, third: u32) -> f64 {
    match kind {
        FISHING => civilization::civ_value(low, 9, fishing::boat_hp(level)).into(),
        FERRY if matches!(revision, 4..=6) => {
            civilization::civ_ferry(third, 3, transport::ferry_hp(level)).into()
        }
        FERRY => transport::transport_hp().into(),
        FRIGATE => civilization::civ_frigate(third, 5, navy::frigate_hp(level)),
        _ => 0.,
    }
}

/// Zero skips a vessel, including wrecks still awaiting cleanup.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn fleet_refit(
    owner: u32,
    kind: u32,
    new_max: f64,
    ship_owner: u32,
    ship_kind: u32,
    hp: f64,
    max: f64,
) -> f64 {
    if owner == ship_owner && kind == ship_kind && hp > 0. && max > 0. && new_max > 0. {
        civic::civic_health(hp, max, new_max)
    } else {
        0.
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn orders_respect_profile_and_level() {
        for kind in [FISHING, FERRY, FRIGATE] {
            assert_eq!(quote(kind, 15, false, 0)[0], 0);
            assert_eq!(quote(kind, 15, true, 99)[0], 0);
            let [wood, food, iron, ticks] = quote(kind, 15, true, 0);
            assert!(wood > 0 && ticks > 0);
            assert_eq!(food, if kind == FISHING { wood } else { 0 });
            assert_eq!(iron, if kind == FRIGATE { wood } else { 0 });
        }
    }
    #[test]
    fn legacy_ferries_ignore_bonuses_and_levels() {
        assert_eq!(
            fleet_hp(FERRY, 2, 3, 0, u32::MAX),
            f64::from(transport::transport_hp())
        );
        assert!(fleet_hp(FISHING, 1, 5, 512, 0) > fleet_hp(FISHING, 1, 5, 0, 0));
    }
    #[test]
    fn only_living_matching_hulls_change() {
        let apply = |owner, kind, hp| fleet_refit(1, FERRY, 201., owner, kind, hp, 100.);
        assert_eq!(apply(1, FERRY, 50.), 101.);
        assert_eq!(apply(1, FERRY, 0.), 0.);
        assert_eq!(apply(0, FERRY, 50.), 0.);
        assert_eq!(apply(1, FRIGATE, 50.), 0.);
    }
}
