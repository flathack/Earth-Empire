//! Live temple rules, revision 1. Ages follow the research matrix.
//! Costs and deltas are scenario settings. Baselines follow the duel.
use crate::abilities::Disaster;

pub const LINES: [&str; 9] = [
    "prophetHp",
    "prophetSpeed",
    "prophetRange",
    "templeWard",
    "priestHp",
    "priestSpeed",
    "conversionRange",
    "conversionTarget",
    "conversionCooldown",
];
pub const EPOCHS: [&[u32]; 9] = [
    &[1, 5, 8],
    &[1, 4, 7],
    &[2, 5, 7],
    &[2, 4, 6, 9],
    &[2, 6, 9, 12],
    &[3, 6, 10, 13],
    &[3, 5, 8, 11],
    &[7, 8],
    &[14],
];

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn faith_epoch(line: u32, rank: u32) -> u32 {
    EPOCHS
        .get(line as usize)
        .and_then(|ages| ages.get(rank.wrapping_sub(1) as usize))
        .copied()
        .unwrap_or(0)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn faith_linked(line: u32, rank: u32) -> bool {
    // Converting priests and converting buildings are independent permissions.
    line != 7 && rank > 1 && faith_epoch(line, rank) > 0
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn faith_gold(rank: u32) -> u32 {
    25 + 25 * rank.min(4)
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn faith_wood(rank: u32) -> u32 {
    50 + 25 * rank.min(4)
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn faith_ticks() -> u32 {
    60
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn faith_hp(prophet: bool, rank: u32) -> u32 {
    if prophet {
        80 + 15 * rank.min(3)
    } else {
        65 + 10 * rank.min(4)
    }
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn faith_speed(prophet: bool, rank: u32) -> f64 {
    let extra = rank.min(if prophet { 3 } else { 4 });
    (if prophet { 0.30 } else { 0.32 }) + 0.02 * f64::from(extra)
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn faith_range(prophet: bool, rank: u32) -> u32 {
    if prophet {
        16 + 2 * rank.min(3)
    } else {
        8 + rank.min(4)
    }
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn temple_radius(rank: u32) -> u32 {
    8 + rank.min(4)
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn faith_near(dx: f64, dz: f64, radius: u32) -> bool {
    dx * dx + dz * dz <= f64::from(radius).powi(2)
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn faith_delay(prophet: bool) -> u32 {
    if prophet { 10 } else { 30 }
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn faith_recovery(prophet: bool, trained: bool) -> u32 {
    if prophet {
        30
    } else if trained {
        40
    } else {
        60
    }
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn faith_regenerate(power: u32) -> u32 {
    power.saturating_add(2).min(100)
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn faith_permit(
    target: u32,
    priests: bool,
    buildings: bool,
    places: i32,
    cost: u32,
) -> bool {
    match target {
        1 | 2 => (target == 1 || priests) && cost > 0 && places >= 0 && places as u32 >= cost,
        3 => buildings,
        _ => false,
    }
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn disaster_stat(quake: bool, index: u32) -> u32 {
    let p = if quake {
        Disaster::Quake
    } else {
        Disaster::Storm
    }
    .pattern();
    match index {
        0 => p.cost,
        1 => p.radius,
        2 => p.seconds,
        3 => p.damage,
        _ => 0,
    }
}

/// A negative value cancels the order. Revalidate on the final tick, too.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn faith_progress(left: u32, eligible: bool) -> i32 {
    if !eligible || !(1..=30).contains(&left) {
        -1
    } else {
        left as i32 - 1
    }
}

/// The reservation is made once on issue. Interruptions do not refund energy.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn faith_spend(power: u32, quake: bool) -> i32 {
    power
        .checked_sub(disaster_stat(quake, 0))
        .map_or(-1, |remaining| remaining as i32)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn disaster_hit(hp: f64, quake: bool, dx: f64, dz: f64, protected: bool) -> f64 {
    if protected || hp <= 0. || !faith_near(dx, dz, disaster_stat(quake, 1)) {
        return hp;
    }
    (hp - f64::from(disaster_stat(quake, 3))).max(0.)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn two_independent_permissions_and_eighteen_edges() {
        assert_eq!(EPOCHS.iter().map(|line| line.len()).sum::<usize>(), 28);
        assert_eq!(
            (0..9)
                .flat_map(|l| (1..=4).map(move |r| faith_linked(l, r)))
                .filter(|linked| *linked)
                .count(),
            18
        );
        assert!(faith_permit(3, false, true, 0, 1));
        assert!(!faith_permit(2, false, true, 1, 1));
        assert!(faith_permit(2, true, false, 1, 1));
        assert!(!faith_permit(3, true, false, 1, 1));
        assert!(!faith_permit(1, true, true, 1, 2));
    }
    #[test]
    fn interruption_and_pulses() {
        assert_eq!(faith_progress(1, false), -1);
        assert_eq!(faith_progress(1, true), 0);
        assert_eq!(faith_progress(10, true), 9);
        assert_eq!(faith_spend(69, true), -1);
        assert_eq!(faith_spend(70, true), 0);
        assert_eq!(disaster_hit(8., true, 0., 7., false), 0.);
        assert_eq!(disaster_hit(8., false, 0., 7., false), 8.);
        assert_eq!(disaster_hit(8., false, 3., 4., false), 2.);
        assert_eq!(disaster_hit(8., false, 3., 4., true), 8.);
    }
    #[test]
    fn range_and_recovery_boundaries() {
        assert!(faith_near(0., 12., faith_range(false, 4)));
        assert!(!faith_near(0., 12.001, temple_radius(4)));
        assert!(!faith_near(f64::NAN, 0., 12));
        assert_eq!(faith_regenerate(99), 100);
        assert_eq!(faith_recovery(false, true), 40);
        assert_eq!(disaster_stat(false, 3), 6);
        assert_eq!(disaster_stat(true, 3), 12);
    }
}
