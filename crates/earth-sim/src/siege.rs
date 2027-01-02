//! Siege v1 (rams) v2 (stones), v3 (guns), v4 (base speed from spawn), v5 (towers). The first workshop lines share prices and timings across profiles.
//! Prices are per resource for the equal wood and gold amounts. Workshop wood only.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn siege_available(revision: u32, epoch: u32) -> bool {
    matches!((revision, epoch), (1 | 2, 4..=6) | (3..=5, 4..=15))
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
        (103 | 308, false) => 60,
        (308, true) => 80,
        (141 | 107 | 602 | 603 | 106 | 142, false) => 110,
        (187 | 143 | 101, false) => 120,
        (91 | 18 | 248 | 174, false) => 80,
        (107 | 602 | 603 | 142, true) => 160,
        (143 | 101, true) => 180,
        (18 | 248 | 174, true) => 120,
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
        141 => 360,
        107 => 405,
        602 => 500,
        603 => 800,
        106 => 215,
        142 => 280,
        187 => 175,
        143 => 225,
        101 => 300,
        91 => 440,
        18 => 455,
        248 => 550,
        174 => 680,
        104 => 160,
        105 => 215,
        14 => 180,
        144 => 200,
        63 => 1250,
        102 => 275,
        103 => 675,
        308 => 720,
        287 => 325,
        _ => 0,
    }
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn siege_attack(object: u32) -> u32 {
    match object {
        141 => 145,
        107 => 205,
        602 => 250,
        603 => 425,
        106 => 80,
        142 => 90,
        187 => 140,
        143 => 175,
        101 => 200,
        91 => 35,
        18 => 44,
        248 => 52,
        174 => 62,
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
        141 => 8.0,
        107 => 9.0,
        602 => 9.0,
        603 => 10.0,
        106 => 7.0,
        142 => 8.0,
        187 => 10.0,
        143 => 12.0,
        101 => 14.0,
        91 => 6.0,
        18 => 6.0,
        248 => 6.0,
        174 => 6.0,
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
        102 | 287 | 91 | 18 | 248 | 174 => 4,
        187 | 143 | 101 => 12,
        104 | 105 | 141 | 107 | 602 | 603 => 8,
        14 | 144 | 106 | 142 => 10,
        _ => 0,
    }
}

/// Transport slots, distinct from the space an empty tower occupies on a ferry.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn siege_tower_capacity(object: u32) -> u32 {
    match object {
        103 => 8,
        308 => 12,
        _ => 0,
    }
}

/// Non-uniform workshop prices. Resource index: food, wood, gold, iron.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn gun_cost(object: u32, upgrade: bool, resource: u32) -> u32 {
    match (object, upgrade, resource) {
        (103 | 308, false, 1) => 80,
        (103 | 308, false, 2) => 25,
        (308, true, 1 | 2) => 40,
        (141 | 107 | 602 | 603, false, 1 | 3) => 170,
        (106 | 142, false, 1) => 200,
        (106 | 142, false, 3) => 175,
        (187 | 143 | 101, false, 1 | 3) => 200,
        (91 | 18 | 248 | 174, false, 1) => 70,
        (91 | 18 | 248 | 174, false, 2) => 55,
        (107 | 143, true, 1 | 3) => 85,
        (602, true, 1 | 3) => 65,
        (603, true, 1 | 3) => 160,
        (142, true, 1 | 3) => 105,
        (101, true, 1 | 3) => 145,
        (18, true, 0 | 2) => 160,
        (248, true, 0 | 2) => 115,
        (174, true, 0 | 2) => 120,
        _ => 0,
    }
}

/// Metres per 100 ms simulation step. Pending comparison in a running match.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn siege_speed(object: u32) -> f64 {
    match object {
        102 | 105 | 287 | 308 | 141 | 107 | 602 | 603 | 106 | 142 | 187 | 143 | 101 => 0.25,
        91 | 18 => 0.3,
        248 | 174 => 0.4,
        14 | 103 | 104 | 144 => 0.2,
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
/// First and last age in free play and the machine it replaces, zero for none.
/// The culverin line stays open through IX until the original is measured.
pub fn siege_line(object: u32) -> Option<(u32, u32, u32)> {
    Some(match object {
        102 => (4, 6, 0),
        287 => (6, 6, 102),
        104 => (4, 6, 0),
        105 => (6, 6, 104),
        14 => (4, 6, 0),
        144 => (6, 6, 14),
        141 => (7, 15, 0),
        107 => (9, 15, 141),
        602 => (10, 15, 107),
        603 => (13, 15, 602),
        106 => (7, 9, 0),
        142 => (9, 9, 106),
        187 => (8, 15, 0),
        143 => (10, 15, 187),
        101 => (13, 15, 143),
        91 => (10, 15, 0),
        18 => (12, 15, 91),
        248 => (13, 15, 18),
        174 => (14, 15, 248),
        _ => return None,
    })
}

/// Food, wood, gold and iron for a machine or its improvement.
pub fn siege_price(object: u32, upgrade: bool) -> [u32; 4] {
    let price = std::array::from_fn(|i| gun_cost(object, upgrade, i as u32));
    if price != [0; 4] {
        return price;
    }
    let equal = siege_cost(object, upgrade);
    [0, equal, equal, 0]
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn towers_transport_without_attacking() {
        for (object, hp, slots, speed) in [(103, 675, 8, 0.2), (308, 720, 12, 0.25)] {
            assert_eq!(siege_tower_capacity(object), slots);
            assert_eq!(siege_speed(object), speed);
            assert_eq!(siege_ticks(object, false), 60);
            assert_eq!(siege_hp(object), hp);
            assert_eq!(siege_attack(object), 0);
            assert_eq!(siege_reach(object), 0.);
            assert_eq!(siege_interval(object), 0);
            assert_eq!(crate::transport::transport_slots(5, object), 1);
            assert_eq!(gun_cost(object, false, 1), 80);
            assert_eq!(gun_cost(object, false, 2), 25);
        }
        assert_eq!(siege_tower_capacity(102), 0);
        assert_eq!(gun_cost(308, true, 1), 40);
        assert_eq!(gun_cost(308, true, 2), 40);
        assert_eq!(siege_ticks(308, true), 80);
    }
    #[test]
    fn workshop_is_versioned_and_bounded() {
        assert!(!siege_available(0, 4));
        for era in 1..=15 {
            assert_eq!(siege_available(1, era), (4..=6).contains(&era));
            assert_eq!(siege_available(2, era), (4..=6).contains(&era));
            assert_eq!(siege_available(3, era), era >= 4);
            assert_eq!(siege_available(4, era), era >= 4);
            assert_eq!(siege_available(5, era), era >= 4);
            assert!(!siege_available(6, era));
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
