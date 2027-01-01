//! Occupied buildings, their promotion thresholds and delivery bonuses.
//! Rates are marginal additions per occupant in parts per thousand.

struct Stage {
    object: u32,
    min: u32,
    max: u32,
    hp: u32,
    rate: u32,
    next: u32,
}

const SETTLEMENT: Stage = Stage {
    object: 43,
    min: 0,
    max: 5,
    hp: 2000,
    rate: 50,
    next: 35,
};
const TOWN: Stage = Stage {
    object: 35,
    min: 5,
    max: 15,
    hp: 4000,
    rate: 25,
    next: 41,
};
const CAPITAL: Stage = Stage {
    object: 41,
    min: 15,
    max: 50,
    hp: 5000,
    rate: 15,
    next: 0,
};
const GRANARY: Stage = Stage {
    object: 52,
    min: 0,
    max: 8,
    hp: 2000,
    rate: 30,
    next: 0,
};
const STAGES: [Stage; 4] = [SETTLEMENT, TOWN, CAPITAL, GRANARY];

fn stage(object: u32) -> Option<&'static Stage> {
    STAGES.iter().find(|s| s.object == object)
}

/// Free play uses the passive power from the first epoch. Orbit has its own
/// timed action. Earlier construction revisions always found settlements.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civic_foundation(revision: u32, expansion: bool, preset: u32) -> u32 {
    use crate::orbit::powers::Power;
    if revision == 3 && Power::for_preset(expansion, preset) == Some(Power::Expansionism) {
        TOWN.object
    } else {
        SETTLEMENT.object
    }
}

#[test]
fn only_expansionists_found_towns_directly() {
    for preset in 0..=23 {
        assert_eq!(civic_foundation(3, false, preset), 43);
        assert_eq!(
            civic_foundation(3, true, preset),
            if preset == 19 { 35 } else { 43 }
        );
        for revision in 0..=2 {
            assert_eq!(civic_foundation(revision, true, preset), 43);
        }
    }
}

/// Read-only metadata for the UI, catalogue checks and order validation.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civic_field(index: u32, field: u32) -> u32 {
    let Some(s) = STAGES.get(index as usize) else {
        return 0;
    };
    match field {
        0 => s.object,
        1 => s.min,
        2 => s.max,
        3 => s.hp,
        4 => s.rate,
        5 => s.next,
        _ => 0,
    }
}

/// Zero rejects a worker arriving after another worker filled the last slot.
/// Otherwise return the building type after accepting exactly one worker.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civic_accept(object: u32, staff: u32) -> u32 {
    let Some(s) = stage(object) else { return 0 };
    if staff >= s.max {
        return 0;
    }
    if staff + 1 == s.max && s.next != 0 {
        s.next
    } else {
        object
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civic_health(hp: f64, old_max: f64, new_max: f64) -> f64 {
    (new_max * hp / old_max).round().max(1.0)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civic_bonus(object: u32, staff: u32) -> u32 {
    if object == GRANARY.object {
        return staff.min(GRANARY.max) * GRANARY.rate;
    }
    if stage(object).is_none() {
        return 0;
    }
    [SETTLEMENT, TOWN, CAPITAL]
        .iter()
        .map(|s| staff.min(s.max).saturating_sub(s.min) * s.rate)
        .sum()
}

// Cargo and source tags shared with src/civic.js. Zero represents all
// non-bonus goods, unknown origins and invalidated source associations.
const GOLD: u32 = 1;
const IRON: u32 = 2;
const STONE: u32 = 3;
const FOOD: u32 = 4;
const FARM: u32 = 5;

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civic_delivery(
    object: u32,
    staff: u32,
    cargo: u32,
    source: u32,
    dx: f64,
    dz: f64,
    load: f64,
) -> f64 {
    if staff == 0 || dx * dx + dz * dz > 20.0 {
        return load;
    }
    delivery(object, staff, cargo, source, load)
}

/// Version 5 moves mine bonuses out with the larger wall. A linked field
/// must benefit over the entire legal growing area, including its edge.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn continental_delivery(
    object: u32,
    staff: u32,
    cargo: u32,
    source: u32,
    dx: f64,
    dz: f64,
    load: f64,
    wide: bool,
) -> f64 {
    let reach = if object == GRANARY.object {
        crate::workforce::plot_reach(true, wide)
    } else {
        20_f64.sqrt() + crate::terrain::barracks_radius() - 3.
    };
    if staff == 0 || dx.hypot(dz) > reach {
        return load;
    }
    delivery(object, staff, cargo, source, load)
}

fn delivery(object: u32, staff: u32, cargo: u32, source: u32, load: f64) -> f64 {
    let eligible = if object == GRANARY.object {
        source == FARM && cargo == FOOD
    } else {
        matches!(cargo, GOLD | IRON | STONE) && source == cargo
    };
    if !eligible {
        return load;
    }
    // Round at the same two single-precision boundaries as the original
    // scenario, then use nearest-even for the final integer stock change.
    let factor = (1.0 + f64::from(civic_bonus(object, staff)) / 1000.0) as f32;
    f64::from(((load * f64::from(factor)) as f32).round_ties_even())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn promotion_preserves_damage_and_rejects_overflow() {
        for stage in STAGES {
            assert_eq!(civic_accept(stage.object, stage.max), 0);
            assert_eq!(civic_accept(stage.object, stage.min), stage.object);
        }
        assert_eq!(civic_accept(43, 4), 35);
        assert_eq!(civic_accept(35, 14), 41);
        assert_eq!(civic_accept(41, 49), 41);
        assert_eq!(civic_accept(52, 7), 52);
        assert_eq!(civic_health(10., 4000., 5000.), 13.);
        assert_eq!(civic_health(2000., 4000., 5500.), 2750.);
    }
    #[test]
    fn cumulative_marginal_rates_and_ties() {
        for (stage, staff, bonus) in [
            (43, 1, 50),
            (35, 5, 250),
            (35, 10, 375),
            (41, 15, 500),
            (41, 50, 1025),
            (52, 8, 240),
        ] {
            assert_eq!(civic_bonus(stage, staff), bonus);
        }
        assert_eq!(civic_delivery(43, 1, IRON, IRON, 4., 2., 10.), 10.);
        assert_eq!(civic_delivery(43, 1, STONE, STONE, 4., 2., 30.), 31.);
        assert_eq!(civic_delivery(35, 5, STONE, STONE, 4., 2., 6.), 8.);
        assert_eq!(civic_delivery(35, 5, GOLD, GOLD, 4., 2., 10.), 12.);
    }
    #[test]
    fn only_nearby_matching_sources_qualify() {
        assert_eq!(civic_delivery(52, 8, FOOD, FARM, 4., 2., 10.), 12.);
        assert_eq!(civic_delivery(52, 8, FOOD, FARM, 4., 2.001, 10.), 10.);
        assert_eq!(civic_delivery(52, 8, GOLD, GOLD, 0., 0., 10.), 10.);
        assert_eq!(civic_delivery(35, 5, GOLD, IRON, 0., 0., 10.), 10.);
        assert_eq!(civic_delivery(35, 0, GOLD, GOLD, 0., 0., 10.), 10.);
    }
}

/// Live Exploration. F132 is provisionally interpreted as a radius in metres.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civic_survey(
    revision: u32,
    expansion: bool,
    preset: u32,
    epoch: u32,
    stage: u32,
) -> u32 {
    use crate::orbit::powers::Power;
    if revision == 1
        && Power::for_preset(expansion, preset) == Some(Power::Exploration)
        && (6..=10).contains(&epoch)
        && (stage == TOWN.object || stage == CAPITAL.object)
    {
        50
    } else {
        0
    }
}

#[test]
fn exploration_windows_are_isolated() {
    for epoch in 1..=15 {
        for stage in [35, 41, 43, 52] {
            let expected = if (6..=10).contains(&epoch) && matches!(stage, 35 | 41) {
                50
            } else {
                0
            };
            assert_eq!(civic_survey(1, true, 8, epoch, stage), expected);
            assert_eq!(civic_survey(1, false, 8, epoch, stage), 0);
            assert_eq!(civic_survey(0, true, 8, epoch, stage), 0);
            assert_eq!(civic_survey(1, true, 9, epoch, stage), 0);
        }
    }
}
