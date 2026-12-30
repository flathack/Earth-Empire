//! Siege v1 (rams) and v2 (stone projectiles). The first workshop lines share prices and timings across profiles.
//! Prices are per resource for the equal wood and gold amounts. Workshop wood only.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn siege_available(revision: u32, epoch: u32) -> bool {
    matches!(revision, 1 | 2) && matches!(epoch, 4..=6)
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn siege_cost(object: u32, upgrade: bool) -> u32 {
    match (object, upgrade) {
        (104 | 105, false) => 150,
        (14 | 144, false) => 160,
        (105, true) => 70,
        (144, true) => 80,
        (63, false) => 275,
        (102 | 287, false) => 80,
        (287, true) => 50,
        _ => 0,
    }
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn siege_ticks(object: u32, upgrade: bool) -> u32 {
    match (object, upgrade) {
        (14 | 104 | 144, false) => 100,
        (105, true) => 160,
        (144, true) => 150,
        (63 | 105, false) => 110,
        (102 | 287, false) => 80,
        (287, true) => 120,
        _ => 0,
    }
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn siege_hp(object: u32) -> u32 {
    match object {
        104 => 160,
        105 => 215,
        14 => 180,
        144 => 200,
        63 => 1250,
        102 => 275,
        287 => 325,
        _ => 0,
    }
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn siege_attack(object: u32) -> u32 {
    match object {
        104 => 85,
        105 => 150,
        14 => 65,
        144 => 75,
        102 => 125,
        287 => 200,
        _ => 0,
    }
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn siege_reach(object: u32) -> f64 {
    match object {
        104 => 7.,
        105 => 8.,
        14 => 5.,
        144 => 6.,
        102 => 0.7,
        287 => 1.1,
        _ => 0.,
    }
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn siege_interval(object: u32) -> u32 {
    match object {
        102 | 287 => 4,
        104 | 105 => 8,
        14 | 144 => 10,
        _ => 0,
    }
}

/// Metres per 100 ms simulation step. Pending comparison in a running match.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn siege_speed(object: u32) -> f64 {
    match object {
        102 | 105 | 287 => 0.25,
        14 | 104 | 144 => 0.2,
        _ => 0.,
    }
}

/// Percentage before weapon, armour and morale. Forts use project IDs,
/// so apply wall and tower families only for these new attackers.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn launcher_percent(class: u32, family: u32, target: u32) -> u32 {
    match (class, family, target) {
        (6, _, crate::forts::WALL_OBJECT | crate::forts::GATE_OBJECT) => 350,
        (6, _, crate::forts::TOWER_OBJECT) => 300,
        (6, 3, _) => 150,
        (6, 8, _) => 50,
        (6, 10, _) | (10, 38, _) => 72,
        (6, 39, _) => 135,
        (10, 15, _) => 50,
        (10, 31, _) => 70,
        (6 | 10, 5, _) => 0,
        (6 | 10, _, _) => 100,
        _ => 0,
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
            assert_eq!(siege_available(2, era), (4..=6).contains(&era));
        }
        assert_eq!(siege_cost(102, true), 0);
        assert_eq!(siege_ticks(287, true), 120);
        assert_eq!(siege_hp(63), 1250);
        assert_eq!(siege_speed(105), 0.25);
        assert_eq!(siege_speed(144), 0.2);
    }
    #[test]
    fn siege_and_field_weapons_differ_on_fortifications() {
        assert_eq!(launcher_percent(6, 3, crate::forts::fort_object(1)), 350);
        assert_eq!(launcher_percent(6, 3, crate::forts::fort_object(2)), 350);
        assert_eq!(launcher_percent(6, 3, crate::forts::fort_object(3)), 300);
        assert_eq!(launcher_percent(10, 3, crate::forts::fort_object(3)), 100);
        assert_eq!(launcher_percent(6, 3, 63), 150);
        assert_eq!(launcher_percent(10, 31, 104), 70);
        assert_eq!(launcher_percent(6, 5, 5), 0);
    }
    #[test]
    fn ram_is_resistant_to_archers_but_not_swords() {
        assert_eq!(ram_incoming(21), 10);
        assert_eq!(ram_incoming(48), 100);
        assert_eq!(ram_incoming(19), 0);
        assert_eq!(siege_attack(102), 125);
        assert_eq!(siege_attack(287), 200);
        assert!(siege_reach(287) > siege_reach(102));
    }
}
