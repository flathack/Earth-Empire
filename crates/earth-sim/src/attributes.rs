//! Per-line improvements. Two bits per attribute in save revision 1.
//! Prices, rounding, 10-step budget and 5 s duration are scenario rules.
const COUNT: u32 = 7;
const LIMIT: u32 = 10;

/// Keep the v1 order surface unchanged when loading older matches.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn attribute_allowed(version: u32, object: u32) -> bool {
    match attribute_profile(object) {
        0 => false,
        45 => version == 2,
        _ => matches!(version, 1 | 2),
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn attribute_profile(object: u32) -> u32 {
    match object {
        11 | 12 | 277 => 45,
        513 => 68,
        311 | 2 => 46,
        136 | 138 => 42,
        137 | 139 => 43,
        13 => 44,
        236 | 312 => 62,
        102 | 287 => 12,
        103 | 308 => 34,
        104 | 105 => 33,
        14 | 144 => 35,
        91 | 18 | 248 | 174 => 10,
        141 | 107 | 602 | 603 | 106 | 142 | 187 | 143 => 36,
        101 => 37,
        24 => 15,
        170 | 207 | 10 | 15 | 17 => 16,
        296 | 96 => 17,
        25 | 26 | 368 => 19,
        20..=23 | 262 | 677 | 678 => 20,
        28..=30 | 679 => 21,
        657 | 92 => 22,
        512 | 121 => 25,
        204 | 31 | 149 | 19 | 150 | 151 | 788 => 26,
        673 | 674 | 16 => 65,
        676 | 152 | 219 => 67,
        _ => 0,
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn attribute_percent(object: u32, stat: u32) -> u32 {
    let profile = attribute_profile(object);
    match (profile, stat) {
        (0, _) | (34, 0 | 3) => 0,
        (_, 0 | 1) => 15,
        (_, 2) => 10,
        (12 | 15 | 19 | 20 | 42..=44 | 62, 3) => 0,
        (_, 3) => 15,
        (46, 4) | (68, 4 | 6) => 15,
        (42, 5) => 25,
        (62, 5) => 15,
        (15 | 19 | 43 | 44, 4 | 6)
        | (12 | 16 | 33 | 34 | 45, 5 | 6)
        | (35, 4 | 5)
        | (17 | 20, 4) => 15,
        (20, 5) => 40,
        _ => 0,
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn attribute_factor(object: u32, stat: u32) -> u32 {
    if attribute_percent(object, stat) == 0 {
        return 0;
    }
    match (attribute_profile(object), stat) {
        (46, 2) => 110,
        (46, 4) => 50,
        (46, _) => 90,
        (68, 2) => 133,
        (68, 6) => 67,
        (42 | 43, 2) => 133,
        (42, 5) => 65,
        (42, _) => 125,
        (43, 6) => 67,
        (44, 2) => 65,
        (44, 4 | 6) => 50,
        (44, _) => 75,
        (62, 2) => 125,
        (62, 5) => 25,
        (10, _) => 125,
        (36, _) => 40,
        (37, 2) => 60,
        (37, _) => 44,
        (33, 4..) => 34,
        (33, _) => 67,
        (35, 4..) => 25,
        (35, _) => 50,
        (45, 4..) => 65,
        (45, 2) => 125,
        (34, 1) => 25,
        (12 | 34, 4..) => 33,
        (12 | 34, 2) => 65,
        (12, _) => 50,
        (_, 4..) => 75,
        (17, 2) => 225,
        (15..=20, _) => 200,
        (25 | 26 | 67, 2) => 175,
        (21 | 26 | 67, _) => 150,
        (65, 2) => 75,
        (65, _) => 60,
        _ => 100,
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn attribute_ticks() -> u32 {
    50
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn attribute_limit() -> u32 {
    LIMIT
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn attribute_rank(levels: u32, stat: u32) -> u32 {
    if stat < COUNT {
        levels >> (stat * 2) & 3
    } else {
        0
    }
}

/// Reject unknown flags, overfilled ranks and unavailable armour channels.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn attribute_steps(object: u32, levels: u32) -> i32 {
    if levels >> (2 * COUNT) != 0 || attribute_profile(object) == 0 {
        return -1;
    }
    let mut total = 0;
    for stat in 0..COUNT {
        let rank = attribute_rank(levels, stat);
        if rank > 2 || (rank > 0 && attribute_percent(object, stat) == 0) {
            return -1;
        }
        total += rank * if stat < 4 { 2 } else { 1 };
    }
    if total > LIMIT { -1 } else { total as i32 }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn attribute_next(object: u32, levels: u32, stat: u32) -> u32 {
    if stat >= COUNT || attribute_steps(object, levels) < 0 || attribute_rank(levels, stat) >= 2 {
        return 0;
    }
    let next = levels + (1 << (stat * 2));
    if attribute_steps(object, next) < 0 {
        0
    } else {
        next
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn attribute_price(object: u32, stat: u32, base: u32) -> u32 {
    (base.saturating_mul(attribute_factor(object, stat))).div_ceil(100)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn attribute_value(object: u32, levels: u32, stat: u32, base: f64) -> f64 {
    let rank = attribute_rank(levels, stat);
    let pct = attribute_percent(object, stat);
    if rank == 0 || pct == 0 {
        return base;
    }
    let bonus = base * f64::from(rank * pct) / 100.;
    if stat == 2 || stat == 3 {
        base + bonus
    } else {
        base + bonus.round().max(f64::from(rank))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn mounted_training_is_versioned() {
        for object in [11, 12, 277] {
            assert!(!attribute_allowed(1, object));
            assert!(attribute_allowed(2, object));
            assert_eq!(attribute_percent(object, 4), 0);
            assert_eq!(attribute_price(object, 2, 60), 75);
            assert_eq!(attribute_price(object, 5, 45), 30);
        }
    }
    #[test]
    fn step_budget_and_weapon_limits() {
        let mut levels = 0;
        for (i, stat) in [0, 1, 2, 4, 5, 0].into_iter().enumerate() {
            levels = attribute_next(20, levels, stat);
            assert_eq!(attribute_steps(20, levels), [2, 4, 6, 7, 8, 10][i]);
        }
        assert_eq!(attribute_next(20, levels, 1), 0);
        assert_eq!(attribute_next(20, 0, 3), 0);
        assert_eq!(attribute_next(20, 0, u32::MAX), 0);
        assert_eq!(attribute_steps(20, 3), -1);
        assert_eq!(attribute_steps(20, 1 << 14), -1);
        assert_eq!(attribute_steps(999, 0), -1);
        assert_eq!(attribute_next(10, 2, 0), 0);
        assert_eq!(attribute_value(20, 1, 0, 8.), 9.);
        assert_eq!(attribute_value(20, 4, 1, 135.), 155.);
        assert_eq!(attribute_price(20, 4, 30), 23);
    }
}
