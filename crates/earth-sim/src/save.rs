//! Bindings for the JSON host. Do not truncate invalid numbers into valid
//! versions or allow 32-bit tick wrapping at the WebAssembly boundary.
use earth_protocol::save::{self, Component};

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn save_version() -> u32 {
    save::VERSION
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn save_interval() -> u32 {
    save::INTERVAL
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn save_slots() -> u32 {
    save::SLOTS
}

/// AoC hospital catalogue before fcd22d1. Only for checkpoint-verified
/// playback of the unversioned price change, never for a live purchase.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn legacy_dock_repair_cost(field: u32) -> u32 {
    [250, 200].get(field as usize).copied().unwrap_or(0)
}

fn tick(n: f64) -> Option<u64> {
    ((0.0..=save::MAX_TICK as f64).contains(&n) && n.fract() == 0.).then_some(n as u64)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn save_slot(n: f64) -> u32 {
    tick(n).and_then(save::autosave_slot).unwrap_or(0)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn save_tick(previous: f64, entry: f64, end: f64, strict: bool) -> bool {
    match (tick(previous), tick(entry), tick(end)) {
        (Some(p), Some(t), Some(e)) => save::accepts_tick(p, t, e, strict),
        _ => false,
    }
}

/// Wire code zero denotes a missing legacy field. The host rejects explicit zero.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn save_revision(id: u32, current: u32, initial: u32) -> bool {
    let component = match id {
        0 => Component::Movement,
        1 => Component::Construction,
        2 => Component::Harvest,
        3 => Component::Hunting,
        4 => Component::Fishing,
        5 => Component::Map,
        6 => Component::Ballistics,
        7 => Component::Transport,
        8 => Component::Foraging,
        9 => Component::Shipyard,
        10 => Component::Attributes,
        11 => Component::Ward,
        12 => Component::Medicine,
        13 => Component::Faith,
        14 => Component::Scenario,
        15 => Component::Diplomacy,
        16 => Component::Wonders,
        17 => Component::Forts,
        18 => Component::Heroes,
        19 => Component::Siege,
        20 => Component::Navy,
        21 => Component::Stable,
        22 => Component::ContactVision,
        23 => Component::MarchRouting,
        24 => Component::Volley,
        25 => Component::Submarines,
        26 => Component::Aviation,
        27 => Component::ShoreSites,
        28 => Component::Housing,
        29 => Component::MapShape,
        30 => Component::FootPace,
        _ => return false,
    };
    component.compatible(
        (current != 0).then_some(current),
        (initial != 0).then_some(initial),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn invalid_numbers_do_not_wrap() {
        for bad in [f64::NAN, f64::INFINITY, -1., 3.5, 9007199254740992.] {
            assert!(!save_tick(0., bad, 500., false));
            assert_eq!(save_slot(bad), 0);
        }
        assert_eq!(save_slot(4294967300.), 2);
        assert!(save_revision(14, 1, 1));
        assert!(save_revision(14, 2, 2));
        assert!(save_revision(14, 3, 3));
        assert!(!save_revision(14, 2, 1));
        assert!(!save_revision(14, 3, 2));
        assert!(save_revision(14, 4, 4));
        assert!(!save_revision(14, 5, 5));
        assert!(save_revision(15, 1, 1));
        assert!(save_revision(16, 1, 1));
        assert!(save_revision(17, 1, 1));
        assert!(save_revision(17, 2, 2));
        assert!(!save_revision(17, 1, 2));
        assert!(save_revision(17, 3, 3));
        assert!(!save_revision(17, 2, 3));
        assert!(save_revision(17, 4, 4));
        assert!(!save_revision(17, 5, 5));
        assert!(save_revision(18, 1, 1));
        assert!(!save_revision(18, 1, 0));
        assert!(save_revision(18, 2, 2));
        assert!(!save_revision(18, 2, 1));
        assert!(save_revision(18, 3, 3));
        assert!(!save_revision(18, 3, 2));
        assert!(save_revision(18, 4, 4));
        assert!(!save_revision(18, 4, 3));
        assert!(save_revision(18, 5, 5));
        assert!(!save_revision(18, 6, 6));
        assert!(save_revision(19, 1, 1));
        assert!(!save_revision(19, 1, 0));
        assert!(save_revision(19, 2, 2));
        assert!(!save_revision(19, 1, 2));
        assert!(save_revision(19, 3, 3));
        assert!(save_revision(19, 4, 4));
        assert!(!save_revision(19, 3, 4));
        assert!(save_revision(19, 5, 5));
        assert!(!save_revision(19, 5, 4));
        assert!(!save_revision(19, 6, 6));
        assert!(save_revision(20, 1, 1));
        assert!(!save_revision(20, 1, 0));
        assert!(save_revision(20, 2, 2));
        assert!(!save_revision(20, 1, 2));
        assert!(save_revision(20, 3, 3));
        assert!(!save_revision(20, 4, 4));
        assert!(save_revision(21, 1, 1));
        assert!(save_revision(21, 2, 2));
        assert!(!save_revision(21, 2, 1));
        assert!(save_revision(21, 3, 3));
        assert!(!save_revision(21, 3, 2));
        assert!(!save_revision(21, 4, 4));
        assert!(!save_revision(21, 1, 0));
        assert!(save_revision(23, 1, 1));
        assert!(!save_revision(23, 1, 0));
        assert!(save_revision(23, 2, 2));
        assert!(!save_revision(23, 2, 1));
        assert!(save_revision(23, 3, 3));
        assert!(!save_revision(23, 3, 2));
        assert!(!save_revision(23, 4, 4));
        assert!(save_revision(24, 1, 1));
        assert!(!save_revision(24, 1, 0));
        assert!(save_revision(24, 2, 2));
        assert!(!save_revision(24, 2, 1));
        assert!(!save_revision(24, 3, 3));
        assert!(save_revision(25, 1, 1));
        assert!(!save_revision(25, 1, 0));
        assert!(save_revision(25, 2, 2));
        assert!(save_revision(25, 3, 3));
        assert!(save_revision(25, 4, 4));
        assert!(!save_revision(25, 5, 5));
        assert!(save_revision(26, 1, 1));
        assert!(!save_revision(26, 1, 0));
        assert!(save_revision(26, 2, 2));
        assert!(!save_revision(26, 2, 1));
        assert!(save_revision(26, 3, 3));
        assert!(save_revision(26, 4, 4));
        assert!(!save_revision(26, 4, 3));
        assert!(!save_revision(26, 5, 5));
        assert!(save_revision(27, 1, 1));
        assert!(!save_revision(27, 1, 0));
        assert!(save_revision(27, 2, 2));
        assert!(!save_revision(27, 2, 1));
        assert!(save_revision(27, 3, 3));
        assert!(!save_revision(27, 3, 2));
        assert!(save_revision(27, 4, 4));
        assert!(!save_revision(27, 4, 3));
        assert!(save_revision(27, 5, 5));
        assert!(!save_revision(27, 5, 4));
        assert!(save_revision(27, 6, 6));
        assert!(!save_revision(27, 6, 5));
        assert!(save_revision(27, 7, 7));
        assert!(!save_revision(27, 7, 6));
        assert!(!save_revision(27, 8, 8));
        assert!(save_revision(28, 1, 1));
        assert!(!save_revision(28, 1, 0));
        assert!(save_revision(28, 2, 2));
        assert!(!save_revision(28, 2, 1));
        assert!(save_revision(28, 3, 3));
        assert!(!save_revision(28, 3, 2));
        assert!(save_revision(28, 4, 4));
        assert!(!save_revision(28, 4, 3));
        assert!(save_revision(28, 5, 5));
        assert!(!save_revision(28, 5, 4));
        assert!(save_revision(28, 6, 6));
        assert!(!save_revision(28, 6, 5));
        assert!(save_revision(28, 7, 7));
        assert!(!save_revision(28, 7, 6));
        assert!(save_revision(28, 8, 8));
        assert!(!save_revision(28, 8, 7));
        assert!(!save_revision(28, 9, 9));
        assert!(save_revision(29, 1, 1));
        assert!(!save_revision(29, 1, 0));
        assert!(!save_revision(29, 2, 2));
        assert!(save_revision(30, 1, 1));
        assert!(!save_revision(30, 1, 0));
        assert!(save_revision(30, 2, 2));
        assert!(!save_revision(30, 2, 1));
        assert!(save_revision(30, 3, 3));
        assert!(!save_revision(30, 3, 2));
        assert!(!save_revision(30, 4, 4));
        assert!(!save_revision(31, 1, 1));
    }
}
