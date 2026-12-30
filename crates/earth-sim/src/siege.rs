//! Siege v1. The first workshop lines share prices and timings across profiles.
//! Prices are per resource for the equal wood and gold amounts. Workshop wood only.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn siege_available(revision: u32, epoch: u32) -> bool {
    revision == 1 && matches!(epoch, 4..=6)
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn siege_cost(object: u32, upgrade: bool) -> u32 {
    match (object, upgrade) {
        (63, false) => 275,
        (102 | 287, false) => 80,
        (287, true) => 50,
        _ => 0,
    }
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn siege_ticks(object: u32, upgrade: bool) -> u32 {
    match (object, upgrade) {
        (63, false) => 110,
        (102 | 287, false) => 80,
        (287, true) => 120,
        _ => 0,
    }
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn siege_hp(object: u32) -> u32 {
    match object {
        63 => 1250,
        102 => 275,
        287 => 325,
        _ => 0,
    }
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn ram_attack(object: u32) -> u32 {
    match object {
        102 => 125,
        287 => 200,
        _ => 0,
    }
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn ram_reach(object: u32) -> f64 {
    match object {
        102 => 0.7,
        287 => 1.1,
        _ => 0.,
    }
}
/// Target family 30. Only attack classes already represented in the land battle.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn ram_incoming(class: u32) -> u32 {
    match class {
        7 | 9 | 11 | 12 | 18 | 19 | 36 | 37 | 59..=61 | 63 | 65.. => 0,
        1..=3 | 21 | 22 | 25 | 34 | 44 | 54 => 10,
        14 | 16 | 32 => 20,
        26 => 200,
        _ => 100,
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn workshop_is_versioned_and_bounded() {
        assert!(!siege_available(0, 4));
        for era in 1..=15 {
            assert_eq!(siege_available(1, era), (4..=6).contains(&era));
        }
        assert_eq!(siege_cost(102, true), 0);
        assert_eq!(siege_ticks(287, true), 120);
        assert_eq!(siege_hp(63), 1250);
    }
    #[test]
    fn ram_is_resistant_to_archers_but_not_swords() {
        assert_eq!(ram_incoming(21), 10);
        assert_eq!(ram_incoming(48), 100);
        assert_eq!(ram_incoming(19), 0);
        assert_eq!(ram_attack(102), 125);
        assert_eq!(ram_attack(287), 200);
        assert!(ram_reach(287) > ram_reach(102));
    }
}
