//! Strategist line, sharing the warrior succession rules since heroes v3.
//! The field treatment cadence is provisional for Flusswacht.
pub mod actions;
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn strategist_stat(epoch: u32, field: u32) -> u32 {
    let (object, hp, attack, shock, pierce) = match epoch {
        3 => (159, 900, 12, 2, 2),
        4 => (173, 1235, 14, 3, 3),
        5 => (167, 1575, 16, 4, 4),
        6 => (177, 1950, 19, 5, 5),
        7 => (186, 2300, 22, 6, 6),
        8 => (192, 2610, 25, 8, 7),
        9 => (197, 3000, 33, 10, 8),
        10 => (201, 3330, 43, 10, 9),
        11 => (203, 3650, 55, 10, 9),
        12 => (684, 4000, 60, 10, 9),
        13 => (218, 4725, 70, 10, 0),
        14 => (232, 5000, 85, 10, 0),
        15 => (817, 6000, 85, 10, 0),
        _ => return 0,
    };
    let (food, gold, ticks) = match epoch {
        3..=9 => (430, 360, 320),
        10..=12 => (480, 400, 360),
        13..=14 => (540, 450, 360),
        _ => (600, 500, 360),
    };
    [
        object,
        hp,
        attack,
        shock,
        pierce,
        food,
        gold,
        ticks,
        if epoch < 9 { 6 } else { 80 },
        if epoch > 3 { 100 } else { 0 },
    ]
    .get(field as usize)
    .copied()
    .unwrap_or_default()
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn strategist_pulse(tick: u32) -> bool {
    tick.is_multiple_of(30)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn strategist_radius() -> u32 {
    6
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn strategist_care(dx: f64, dz: f64, hp: f64, max: f64) -> f64 {
    if hp > 0. && hp < max && dx * dx + dz * dz <= f64::from(strategist_radius()).powi(2) {
        (max - hp).min(25.)
    } else {
        0.
    }
}

/// Heroes v5. 0 rejects or cancels, 1 follows, 2 holds for the shared pulse.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn strategist_order(
    revision: u32,
    eligible: bool,
    friendly: bool,
    hp: f64,
    max: f64,
    dx: f64,
    dz: f64,
) -> u32 {
    if revision != 5
        || !eligible
        || !friendly
        || !(hp > 0. && hp < max)
        || !max.is_finite()
        || !dx.is_finite()
        || !dz.is_finite()
    {
        return 0;
    }
    if strategist_care(dx, dz, hp, max) > 0. {
        2
    } else {
        1
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn directed_care_checks_revision_relation_and_range() {
        let state = |v, ally, hp, x| strategist_order(v, true, ally, hp, 100., x, 0.);
        assert_eq!(state(4, true, 1., 1.), 0);
        assert_eq!(state(5, false, 1., 1.), 0);
        assert_eq!(state(5, true, 0., 1.), 0);
        assert_eq!(state(5, true, 100., 1.), 0);
        assert_eq!(state(5, true, 1., f64::NAN), 0);
        assert_eq!(state(5, true, 1., 6.01), 1);
        assert_eq!(state(5, true, 1., 6.), 2);
    }
    #[test]
    fn care_requires_living_injured_patient_in_closed_radius() {
        assert!(!strategist_pulse(29));
        assert!(strategist_pulse(30));
        assert_eq!(strategist_care(6., 0., 1., 90.), 25.);
        assert_eq!(strategist_care(0., 6., 87., 90.), 3.);
        assert_eq!(strategist_care(0.01, 6., 1., 90.), 0.);
        assert_eq!(strategist_care(0., 0., 0., 90.), 0.);
        assert_eq!(strategist_care(f64::NAN, 0., 1., 90.), 0.);
    }
}

// Heroes v4. The manual specifies a targeted area. Distances and timers
// are provisional Flusswacht values based on the controlled encounter.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn cry_radius() -> u32 {
    8
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn cry_delay() -> u32 {
    5
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn cry_recovery() -> u32 {
    100
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn cry_duration() -> u32 {
    50
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn cry_reaches(dx: f64, dz: f64) -> bool {
    dx * dx + dz * dz <= f64::from(cry_radius()).powi(2)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn cry_valid(
    casting: u32,
    recovery: u32,
    shaken: u32,
    strategist: bool,
    land: bool,
) -> bool {
    (shaken == 0 || land && shaken <= cry_duration())
        && ((casting == 0 && recovery == 0)
            || strategist
                && recovery <= cry_delay() + cry_recovery()
                && (casting == 0 || casting <= cry_delay() && recovery == casting + cry_recovery()))
}

#[cfg(test)]
mod cry_tests {
    use super::*;
    #[test]
    fn boundary_and_timer_invariants() {
        assert!(cry_reaches(8., 0.));
        assert!(!cry_reaches(8., 0.01));
        assert!(!cry_reaches(f64::NAN, 0.));
        assert!(cry_valid(5, 105, 50, true, true));
        assert!(!cry_valid(3, 104, 50, true, true));
        assert!(cry_valid(0, 103, 0, true, true));
        assert!(!cry_valid(0, 10, 0, false, true));
        assert!(!cry_valid(0, 0, 1, false, false));
        assert!(!cry_valid(0, 0, 51, true, true));
    }
}
