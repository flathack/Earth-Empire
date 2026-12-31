//! Live temple rules, revision 2 adds the two space-age successors. Ages follow the research matrix.
//! Shared research costs and durations match both profiles. Baselines follow the duel.
pub mod effects;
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
    &[1, 5, 8, 15],
    &[1, 4, 7],
    &[2, 5, 7],
    &[2, 4, 6, 9],
    &[2, 6, 9, 12, 15],
    &[3, 6, 10, 13],
    &[3, 5, 8, 11],
    &[7, 8],
    &[14],
];

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn faith_enabled(revision: u32, expansion: bool, epoch: u32) -> bool {
    match revision {
        1 => (1..=14).contains(&epoch),
        2 => expansion && (1..=15).contains(&epoch),
        3..=8 => (1..=14).contains(&epoch) || expansion && epoch == 15,
        _ => false,
    }
}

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
pub extern "C" fn faith_cost(line: u32, rank: u32, field: u32) -> u32 {
    // Food and gold including the two AoC successors, in LINES order.
    const COSTS: [&[[u32; 2]]; 9] = [
        &[[0, 50], [0, 75], [0, 100], [0, 100]],
        &[[75, 0], [150, 0], [150, 0]],
        &[[50, 50], [0, 125], [0, 150]],
        &[[125, 50], [150, 50], [175, 75], [200, 100]],
        &[[0, 50], [0, 75], [0, 100], [0, 125], [0, 125]],
        &[[100, 0], [125, 0], [150, 0], [175, 0]],
        &[[100, 50], [125, 75], [150, 100], [175, 125]],
        &[[0, 75], [0, 175]],
        &[[0, 150]],
    ];
    COSTS
        .get(line as usize)
        .and_then(|row| row.get(rank.wrapping_sub(1) as usize))
        .and_then(|cost| cost.get(field as usize))
        .copied()
        .unwrap_or(0)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn faith_ticks() -> u32 {
    30 // 15,000 source time units at 500 per simulation tick
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn faith_hp(prophet: bool, rank: u32) -> u32 {
    if prophet {
        150 + 15 * rank.min(4)
    } else {
        100 + 10 * rank.min(5)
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
pub extern "C" fn faith_near(dx: f64, dz: f64, radius: f64) -> bool {
    radius.is_finite() && radius >= 0. && dx * dx + dz * dz <= radius.powi(2)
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
pub extern "C" fn faith_regenerate(power: u32, prophet_rank: u32) -> u32 {
    power
        .saturating_add(if prophet_rank == 4 { 3 } else { 2 })
        .min(100)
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
pub extern "C" fn disaster_stat(kind: u32, index: u32) -> u32 {
    // Revision 6 playtest values. Plague damage is a percentage of maximum HP.
    if kind == 4 || kind == 5 {
        let pattern = if kind == 4 {
            [50, 4, 8, 6]
        } else {
            [75, 2, 20, 5]
        };
        return pattern.get(index as usize).copied().unwrap_or(0);
    }
    // Revision 5: preview covers all impacts, not just one blast.
    if kind == 3 {
        return [100, 7, EJECTA.len() as u32, 24, BLAST]
            .get(index as usize)
            .copied()
            .unwrap_or(0);
    }
    // Revision 4 playtest values pending original timing measurements.
    if kind == 2 {
        return [80, 3, 10, 8].get(index as usize).copied().unwrap_or(0);
    }
    let p = if kind == 1 {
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
    if !eligible || !(1..=45).contains(&left) {
        -1
    } else {
        left as i32 - 1
    }
}

/// Earliest usable simulation tick relative to the current snapshot.
/// Recovery and energy regeneration run concurrently. Regeneration is
/// synchronized to the match clock, even after an interrupted invocation.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn invocation_wait(
    power: u32,
    rank: u32,
    cooldown: u32,
    tick: u32,
    kind: u32,
) -> u32 {
    invocation_wait_with_research(power, rank, cooldown, tick, kind, 0)
}

/// Fortitude IV completes before the energy pulse in the same tick.
/// A zero delay means that no completion is currently predictable.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn invocation_wait_with_research(
    power: u32,
    rank: u32,
    cooldown: u32,
    tick: u32,
    kind: u32,
    research_left: u32,
) -> u32 {
    let missing = disaster_stat(kind, 0).saturating_sub(power);
    let rate = faith_regenerate(0, rank);
    let mut pulses = missing.div_ceil(rate);
    if research_left > 0 && rank == 3 {
        let before = (research_left - 1).saturating_add(tick % 10) / 10;
        if before < pulses {
            pulses = before + (missing - before * rate).div_ceil(faith_regenerate(0, 4));
        }
    }
    cooldown.max((pulses * 10).saturating_sub(tick % 10))
}

/// The reservation is made once on issue. Interruptions do not refund energy.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn faith_spend(power: u32, kind: u32) -> i32 {
    power
        .checked_sub(disaster_stat(kind, 0))
        .map_or(-1, |remaining| remaining as i32)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn disaster_hit(hp: f64, kind: u32, dx: f64, dz: f64, protected: bool) -> f64 {
    let radius = if kind == 3 {
        BLAST
    } else {
        disaster_stat(kind, 1)
    };
    if protected || hp <= 0. || !faith_near(dx, dz, radius.into()) {
        return hp;
    }
    (hp - f64::from(disaster_stat(kind, 3))).max(0.)
}

/// Revision 6 status clocks follow a land unit, independently of its orders.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn affliction_ticks(kind: u32) -> u32 {
    if matches!(kind, 4 | 5) {
        10 * disaster_stat(kind, 2)
    } else {
        0
    }
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn affliction_hit(kind: u32, left: u32, hp: f64, max_hp: f64, ward: bool) -> f64 {
    if ward || hp <= 0. || left == 0 || left > affliction_ticks(kind) || left % 10 != 1 {
        return hp;
    }
    let amount = f64::from(disaster_stat(kind, 3));
    if kind == 4 {
        (hp - amount).max(1.).min(hp)
    } else {
        (hp - (amount * max_hp / 100.).ceil()).max(0.)
    }
}
/// A single contact wave after two seconds. New recipients start next tick.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn plague_wave(left: u32, ward: bool) -> bool {
    !ward && left == affliction_ticks(5) - 19
}

// Absolute offsets in metres, independent of terrain and the room's RNG.
// The browser seeks directly to the same shot after reconnect or replay.
const BLAST: u32 = 2;
const EJECTA: [[i8; 2]; 8] = [
    [3, 0],
    [-4, 3],
    [0, -4],
    [2, 3],
    [-3, -2],
    [4, -3],
    [-1, 4],
    [0, 0],
];
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn volcano_impact(left: u32, axis: u32, center: f64, half: f64) -> f64 {
    let Some(offset) = EJECTA
        .len()
        .checked_sub(left as usize)
        .and_then(|i| EJECTA.get(i))
        .and_then(|p| p.get(axis as usize))
    else {
        return f64::NAN;
    };
    if !half.is_finite() || half <= 0. {
        return f64::NAN;
    }
    (center + f64::from(*offset)).clamp(-half, half)
}

/// Temple v3, manual pp. 132–134 and Gold readme section M.
/// 1 = ordinary structure, 2 = fortification, 3 = vessel. 0 = land unit.
/// Exclude resources and unbuilt plans before classification.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn calamity_target(kind: u32, category: u32) -> bool {
    matches!(
        (kind, category),
        (0 | 1, 1) | (1, 2) | (0 | 2, 3) | (3, 0..=3)
    )
}

/// Revision 8: preview and order validation may only use public information.
/// Resolve with the full rank at the end of the cast.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn temple_blocks(
    dx: f64,
    dz: f64,
    rank: u32,
    own: bool,
    visible: bool,
    resolving: bool,
) -> bool {
    (own || visible || resolving)
        && faith_near(
            dx,
            dz,
            temple_radius(if own || resolving { rank } else { 0 }).into(),
        )
}

/// Revision 7. A direct hit starts one finite clock. The next wave
/// inherits the remaining pulses, so adjacent buildings cannot refuel it.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn fire_clock() -> u32 {
    1 + (disaster_stat(0, 2) - 1) * 10
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn fire_pulse(left: u32) -> bool {
    left <= fire_clock() && left % 10 == 1
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn fire_contact(left: u32, dx: f64, dz: f64, category: u32) -> u32 {
    if category == 1
        && left < fire_clock()
        && fire_pulse(left)
        && faith_near(dx, dz, disaster_stat(0, 1).into())
    {
        left
    } else {
        0
    }
}

/// Fraction of the remaining water course covered at 10 Hz.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn hurricane_step(dx: f64, dz: f64) -> f64 {
    (0.3 / dx.hypot(dz)).min(1.)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn status_clocks_keep_malaria_nonlethal_and_plague_lethal() {
        assert!(faith_enabled(6, true, 15));
        let mut hp = 35.;
        for left in (1..=affliction_ticks(4)).rev() {
            hp = affliction_hit(4, left, hp, 65., false);
        }
        assert_eq!(hp, 1.);
        assert_eq!(affliction_hit(4, 1, 0., 65., false), 0.);
        let mut hp = 200.;
        for left in (1..=affliction_ticks(5)).rev() {
            assert_eq!(affliction_hit(5, left, hp, 200., true), hp);
            assert_eq!(plague_wave(left, false), left == 181);
            assert!(!plague_wave(left, true));
            hp = affliction_hit(5, left, hp, 200., false);
            assert_eq!(hp, 200. - 10. * f64::from((201 - left) / 10));
        }
    }
    #[test]
    fn ward_visibility_does_not_disclose_research_or_hidden_buildings() {
        assert!(faith_enabled(8, true, 15));
        for rank in 0..=4 {
            assert!(!temple_blocks(0., 0., rank, false, false, false));
            assert!(temple_blocks(8., 0., rank, false, true, false));
            assert!(!temple_blocks(8.001, 0., rank, false, true, false));
            let edge = f64::from(temple_radius(rank));
            assert!(temple_blocks(edge, 0., rank, true, false, false));
            assert!(temple_blocks(edge, 0., rank, false, false, true));
            assert!(!temple_blocks(edge + 0.001, 0., rank, false, false, true));
        }
    }
    #[test]
    fn fire_spreads_only_on_following_pulses_to_adjacent_structures() {
        assert!(faith_enabled(7, true, 15));
        let pulses: Vec<_> = (0..=fire_clock())
            .rev()
            .filter(|n| fire_pulse(*n))
            .collect();
        assert_eq!(pulses, [31, 21, 11, 1]);
        assert_eq!(fire_contact(31, 0., 0., 1), 0);
        assert_eq!(fire_contact(21, 3., 4., 1), 21);
        assert_eq!(fire_contact(21, 3.001, 4., 1), 0);
        assert_eq!(fire_contact(11, 0., 0., 3), 0);
        assert_eq!(fire_contact(1, 0., 0., 2), 0);
        assert_eq!(fire_contact(10, 0., 0., 1), 0);
    }
    #[test]
    fn volcano_bounds_and_damage() {
        assert!(faith_enabled(5, true, 15));
        assert!(volcano_impact(0, 0, 0., 50.).is_nan());
        assert_eq!(volcano_impact(8, 0, 49., 50.), 50.);
        for left in 1..=disaster_stat(3, 2) {
            let x = volcano_impact(left, 0, 0., 50.);
            let z = volcano_impact(left, 1, 0., 50.);
            assert!(x.hypot(z) + f64::from(BLAST) <= f64::from(disaster_stat(3, 1)));
        }
        assert_eq!(disaster_hit(100., 3, 2., 0., false), 76.);
        assert_eq!(disaster_hit(100., 3, 2.001, 0., false), 100.);
        assert_eq!(disaster_hit(100., 3, 0., 0., true), 100.);
    }
    #[test]
    fn invocation_wait_matches_tick_by_tick_regeneration() {
        for kind in 0..=5 {
            for rank in [0, 4] {
                for tick in 0..10 {
                    for power in 0..=100 {
                        for cooldown in [0, 1, 40] {
                            let mut charge = power;
                            let mut elapsed = 0;
                            while elapsed < cooldown || faith_spend(charge, kind) < 0 {
                                elapsed += 1;
                                if (tick + elapsed) % 10 == 0 {
                                    charge = faith_regenerate(charge, rank);
                                }
                            }
                            assert_eq!(invocation_wait(power, rank, cooldown, tick, kind), elapsed);
                        }
                    }
                }
            }
        }
    }

    #[test]
    fn fortitude_completion_on_a_pulse_uses_the_new_rate() {
        for phase in 0..10 {
            for left in 1..=60 {
                for power in [0, 38, 40, 69, 98, 100] {
                    let mut energy = power;
                    let mut elapsed = 0;
                    while energy < 100 || elapsed < 12 {
                        elapsed += 1;
                        if (phase + elapsed) % 10 == 0 {
                            energy = faith_regenerate(energy, if elapsed < left { 3 } else { 4 });
                        }
                    }
                    assert_eq!(
                        invocation_wait_with_research(power, 3, 12, phase, 3, left),
                        elapsed
                    );
                }
            }
        }
    }

    #[test]
    fn expansion_excludes_older_rules_and_caps_energy() {
        assert!(!faith_enabled(1, true, 15));
        assert!(!faith_enabled(2, false, 15));
        assert!(faith_enabled(2, true, 15));
        assert!(faith_enabled(1, true, 14));
        assert_eq!(faith_cost(0, 4, 1), 100);
        assert_eq!(faith_cost(4, 5, 1), 125);
        assert_eq!(faith_regenerate(45, 3), 47);
        assert_eq!(faith_regenerate(45, 4), 48);
        assert_eq!(faith_regenerate(98, 4), 100);
    }
    #[test]
    fn each_stage_has_a_price_and_a_three_second_duration() {
        assert_eq!(faith_ticks(), 30);
        for line in 0..=9 {
            for rank in 0..=5 {
                let food = faith_cost(line, rank, 0);
                let gold = faith_cost(line, rank, 1);
                assert_eq!(food + gold > 0, faith_epoch(line, rank) > 0);
                assert_eq!(faith_cost(line, rank, 2), 0);
            }
        }
        assert_eq!(faith_cost(1, 2, 0), 150);
        assert_eq!(faith_cost(7, 1, 1), 75);
        assert_eq!(faith_cost(7, 2, 1), 175);
    }
    #[test]
    fn two_independent_permissions_and_twenty_edges() {
        assert_eq!(EPOCHS.iter().map(|line| line.len()).sum::<usize>(), 30);
        assert_eq!(
            (0..9)
                .flat_map(|l| (1..=5).map(move |r| faith_linked(l, r)))
                .filter(|linked| *linked)
                .count(),
            20
        );
        assert!(faith_permit(3, false, true, 0, 1));
        assert!(!faith_permit(2, false, true, 1, 1));
        assert!(faith_permit(2, true, false, 1, 1));
        assert!(!faith_permit(3, true, false, 1, 1));
        assert!(!faith_permit(1, true, true, 1, 2));
    }
    #[test]
    fn calamity_targets_and_research_versions() {
        for quake in [true, false] {
            for category in 0..=4 {
                assert_eq!(
                    calamity_target(quake.into(), category),
                    category == 1 || category == if quake { 2 } else { 3 }
                );
            }
        }
        assert!(faith_enabled(4, true, 15));
        assert_eq!(hurricane_step(0., 0.), 1.);
        assert_eq!(hurricane_step(0.6, 0.), 0.5);
        for category in 0..=4 {
            assert_eq!(calamity_target(2, category), category == 3);
        }
        assert!(faith_enabled(3, false, 14));
        assert!(!faith_enabled(3, false, 15));
        assert!(faith_enabled(3, true, 15));
    }
    #[test]
    fn interruption_and_pulses() {
        assert_eq!(faith_progress(1, false), -1);
        assert_eq!(faith_progress(1, true), 0);
        assert_eq!(faith_progress(10, true), 9);
        assert_eq!(faith_progress(45, true), 44);
        assert_eq!(faith_progress(46, true), -1);
        assert_eq!(faith_spend(69, 1), -1);
        assert_eq!(faith_spend(70, 1), 0);
        assert_eq!(disaster_hit(8., 1, 0., 7., false), 0.);
        assert_eq!(disaster_hit(8., 0, 0., 7., false), 8.);
        assert_eq!(disaster_hit(8., 0, 3., 4., false), 2.);
        assert_eq!(disaster_hit(8., 0, 3., 4., true), 8.);
    }
    #[test]
    fn range_and_recovery_boundaries() {
        assert!(faith_near(0., 12., faith_range(false, 4).into()));
        assert!(!faith_near(0., 12.001, temple_radius(4).into()));
        assert!(!faith_near(f64::NAN, 0., 12.));
        assert!(faith_near(0., 9.6, 9.6));
        assert!(!faith_near(0., 9.601, 9.6));
        assert_eq!(faith_regenerate(99, 0), 100);
        assert_eq!(faith_recovery(false, true), 40);
        assert_eq!(disaster_stat(0, 3), 6);
        assert_eq!(disaster_stat(1, 3), 12);
    }
}
