//! Strategist line, sharing the warrior succession rules since heroes v3.
//! The field treatment cadence is provisional for Flusswacht.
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

#[cfg(test)]
mod tests {
    use super::*;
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
