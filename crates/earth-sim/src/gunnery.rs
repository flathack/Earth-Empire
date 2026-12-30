//! Workshop guns from epoch VII. Combat profiles are identical in EE and AoC.
//! Weapon order matches the direct-hit calculation in the damage module.
use crate::forts::{GATE_OBJECT, TOWER_OBJECT, WALL_OBJECT};
use crate::siege::launcher_percent;

struct Gun {
    class: u32,
    family: u32,
    armour: [u32; 6],
}

fn gun(object: u32) -> Option<Gun> {
    let (class, family, armour) = match object {
        141 => (6, 31, [0, 13, 0, 13, 0, 10]),
        107 => (6, 31, [0, 0, 0, 13, 0, 10]),
        602 => (45, 31, [0, 0, 0, 13, 0, 15]),
        603 => (45, 31, [0, 50, 50, 18, 0, 25]),
        106 => (10, 11, [0, 11, 0, 43, 0, 0]),
        142 => (10, 11, [0, 10, 0, 43, 0, 0]),
        187 | 143 => (6, 53, [0, 0, 0, 20, 0, 8]),
        101 => (6, 53, [0, 0, 0, 20, 0, 10]),
        91 => (5, 4, [0, 0, 0, 8, 0, 0]),
        18 => (5, 4, [0, 0, 0, 10, 25, 0]),
        248 => (5, 4, [0, 0, 0, 12, 33, 0]),
        174 => (5, 4, [0, 50, 50, 15, 40, 5]),
        _ => return None,
    };
    Some(Gun {
        class,
        family,
        armour,
    })
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn gun_class(object: u32) -> u32 {
    gun(object).map_or(0, |g| g.class)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn gun_family(object: u32) -> u32 {
    gun(object).map_or(0, |g| g.family)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn gun_armour(object: u32, weapon: u32) -> u32 {
    gun(object)
        .and_then(|g| g.armour.get(weapon as usize).copied())
        .unwrap_or(0)
}

/// Additional target families and all workshop ranged attackers. Existing
/// infantry sharing class 45 keep their legacy building rules on old maps.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn gun_percent(class: u32, family: u32, target: u32) -> u32 {
    match (class, family) {
        (7 | 19, 4 | 11 | 53) => 0,
        (2 | 14 | 32, 4) => 125,
        (5, 4) => 175,
        (6 | 45, 4) => 50,
        (10, 4) => 45,
        (39, 4) => 85,
        (52, 4) => 80,
        (55, 4) => 40,
        (57, 4) => 150,
        (6 | 56 | 57, 11) => 135,
        (14, 11) => 105,
        (21 | 54, 11) => 10,
        (39, 11) => 20,
        (49, 11 | 53) => 125,
        (2 | 5, 53) => 150,
        (_, 4 | 11 | 53) => 100,
        (6 | 10, _) => launcher_percent(class, family, target),
        (5 | 45, 5) => 0,
        (5, 3) => match target {
            WALL_OBJECT | GATE_OBJECT => 50,
            TOWER_OBJECT => 100,
            _ => 40,
        },
        (45, 3) => match target {
            WALL_OBJECT | GATE_OBJECT => 360,
            TOWER_OBJECT => 300,
            _ => 150,
        },
        (5, 15) => 200,
        (5, 31) => 150,
        (5, 38) => 110,
        (5 | 45, _) => 100,
        _ => 0,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn coverage_and_armour_are_weapon_specific() {
        for object in [
            141, 107, 602, 603, 106, 142, 187, 143, 101, 91, 18, 248, 174,
        ] {
            assert_ne!(gun_family(object), 0);
            assert_ne!(gun_class(object), 0);
            assert_eq!(gun_armour(object, 6), 0);
        }
        assert_eq!(gun_class(149), 0);
        assert_eq!(gun_armour(174, 1), 50);
        assert_eq!(gun_armour(174, 4), 40);
        assert_eq!(gun_armour(174, 5), 5);
    }

    #[test]
    fn fortification_modifiers_differ_between_gun_lines() {
        for (target, early, late, field, anti) in [
            (WALL_OBJECT, 350, 360, 100, 50),
            (GATE_OBJECT, 350, 360, 100, 50),
            (TOWER_OBJECT, 300, 300, 100, 100),
            (35, 150, 150, 100, 40),
        ] {
            for (class, expected) in [(6, early), (45, late), (10, field), (5, anti)] {
                assert_eq!(gun_percent(class, 3, target), expected);
            }
        }
    }
}
