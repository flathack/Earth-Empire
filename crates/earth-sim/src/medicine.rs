//! Hospital revision 1. Ages and population increments follow the public
//! research matrix. Other prices, durations and rates are scenario tuning.
pub const EPOCHS: [&[u32]; 4] = [
    &[3, 5, 7, 9, 11, 13],
    &[4, 7, 9, 12],
    &[5, 8, 10, 14],
    &[5, 8, 11, 14],
];
pub const LINES: [&str; 4] = ["citizenCombat", "healing", "citizenSpeed", "population"];

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn medicine_epoch(line: u32, rank: u32) -> u32 {
    EPOCHS
        .get(line as usize)
        .and_then(|ages| ages.get(rank.wrapping_sub(1) as usize))
        .copied()
        .unwrap_or(0)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn medicine_food(rank: u32) -> u32 {
    50 + 25 * rank.min(6)
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn medicine_gold(rank: u32) -> u32 {
    25 * rank.min(6)
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn medicine_ticks() -> u32 {
    60
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn medical_population(rank: u32) -> u32 {
    5 * rank.min(4)
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn medical_speed(rank: u32) -> f64 {
    0.36 * (1. + 0.05 * f64::from(rank.min(4)))
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn medical_attack(rank: u32) -> u32 {
    5 + rank.min(6)
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn medical_hp(base: u32, rank: u32) -> u32 {
    base.saturating_add(10 * rank.min(6))
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn medical_radius(rank: u32) -> u32 {
    5 + rank.min(4)
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn medical_rate(rank: u32) -> u32 {
    2 + rank.min(4)
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn medical_pulse(tick: f64) -> bool {
    tick > 0. && tick % 10. == 0.
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn medical_restore(rank: u32, hp: f64, limit: f64, dx: f64, dz: f64) -> f64 {
    let radius = f64::from(medical_radius(rank));
    if hp > 0. && hp < limit && dx * dx + dz * dz <= radius * radius {
        (hp + f64::from(medical_rate(rank))).min(limit)
    } else {
        hp
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn four_chains_and_eighteen_steps() {
        assert_eq!(EPOCHS.iter().map(|ages| ages.len()).sum::<usize>(), 18);
        for line in 0..4 {
            assert_eq!(medicine_epoch(line, 0), 0);
            assert_eq!(medicine_epoch(line, 7), 0);
            for (i, epoch) in EPOCHS[line as usize].iter().enumerate() {
                assert_eq!(medicine_epoch(line, (i + 1) as u32), *epoch);
            }
        }
        assert_eq!(medicine_epoch(4, 1), 0);
        assert_eq!(medical_population(4), 20);
        assert_eq!(medical_attack(6), 11);
        assert_eq!(medical_hp(65, 6), 125);
    }
    #[test]
    fn heal_at_edge_but_never_revive_or_exceed_cap() {
        assert!(medical_pulse(10.));
        assert!(!medical_pulse(11.));
        assert_eq!(medical_restore(0, 20., 65., 3., 4.), 22.);
        assert_eq!(medical_restore(0, 20., 65., 3., 4.001), 20.);
        assert_eq!(medical_restore(4, 0., 65., 0., 0.), 0.);
        assert_eq!(medical_restore(4, 64., 65., 9., 0.), 65.);
    }
}
