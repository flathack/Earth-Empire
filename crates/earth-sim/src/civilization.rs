//! Civilizations v1 through v20. The wire mask is a set, never a client-supplied price.
//! Both catalogue order and bit positions are persistent.
const COST: [u32; 100] = [
    11, 13, 9, 11, 11, 9, 1, 20, 25, 3, 9, 4, 3, 8, 4, 4, 5, 4, 2, 3, 8, 4, 4, 5, 4, 2, 4, 9, 5, 5,
    6, 5, 3, 2, 7, 3, 3, 3, 2, 2, 7, 3, 3, 3, 2, 1, 3, 2, 2, 2, 2, 1, 3, 8, 4, 4, 5, 4, 2, 2, 4, 2,
    4, 2, 1, 3, 2, 4, 2, 9, 10, 4, 2, 7, 3, 3, 4, 3, 2, 7, 3, 3, 3, 4, 11, 4, 11, 2, 2, 7, 3, 3, 3,
    2, 2, 7, 3, 3, 3, 2,
];
const PERCENT: [u32; 100] = [
    20, 15, 20, 15, 15, 20, 30, 10, 20, 30, 15, 20, 30, 20, 20, 20, 20, 25, 20, 30, 20, 20, 20, 20,
    25, 20, 30, 20, 20, 20, 20, 25, 20, 30, 20, 20, 25, 20, 20, 30, 20, 20, 25, 20, 20, 30, 20, 25,
    25, 20, 30, 20, 30, 20, 20, 20, 20, 25, 20, 30, 20, 20, 20, 20, 30, 20, 20, 20, 20, 20, 50, 20,
    30, 20, 20, 20, 20, 25, 30, 20, 20, 25, 20, 20, 50, 30, 15, 35, 30, 20, 20, 25, 20, 20, 30, 20,
    20, 25, 20, 20,
];
const BUDGET: u32 = 100;

const fn picks(ids: &[u32]) -> u32 {
    let mut mask = 0;
    let mut i = 0;
    while i < ids.len() {
        mask |= 1 << ids[i];
        i += 1;
    }
    mask
}
// The Spanish preset spans three words of the existing v16 wire format.
// Keep the original one-word catalogue stable for every older save.
pub const SPAIN: u32 = 24;
const SPANISH: [u32; 3] = [
    picks(&[5, 11, 21, 23, 26, 29, 31]),
    picks(&[42 - 32, 43 - 32, 44 - 32, 62 - 32, 63 - 32]),
    picks(&[75 - 64, 77 - 64, 79 - 64, 83 - 64]),
];

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_preset_word(expansion: bool, id: u32, word: u32) -> u32 {
    if expansion && id == SPAIN {
        SPANISH.get(word as usize).copied().unwrap_or(0)
    } else if word == 0 {
        civ_preset(expansion, id)
    } else {
        0
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_extended_preset(
    expansion: bool,
    id: u32,
    low: u32,
    high: u32,
    third: u32,
) -> bool {
    expansion && id == SPAIN && [low, high, third] == SPANISH
}

#[test]
fn spanish_bonus_set_is_exact_and_within_budget() {
    let [a, b, c] = SPANISH;
    assert_eq!(civ_points_extended(a, b, c), 100);
    assert!(civ_extended_preset(true, SPAIN, a, b, c));
    assert!(!civ_extended_preset(false, SPAIN, a, b, c));
    assert!(!civ_extended_preset(true, 22, a, b, c));
    assert!(!civ_extended_preset(true, SPAIN, a, b, c ^ 1));
    assert_eq!(civ_preset(false, SPAIN), 0);
    assert_eq!(civ_preset(true, SPAIN), 0);
    for (i, word) in SPANISH.into_iter().enumerate() {
        assert_eq!(civ_preset_word(true, SPAIN, i as u32), word);
        assert_eq!(civ_preset_word(false, SPAIN, i as u32), 0);
    }
}

// Original project presets with the same spending limit.
const PRESETS: [&[u32]; 2] = [
    &[
        picks(&[0, 1, 3, 5, 7]),        // Auenbund
        picks(&[1, 2, 3, 4, 7]),        // Bergstädte
        picks(&[0, 1, 6, 7, 8, 9, 10]), // Uferwache
        picks(&[0, 1, 2, 3, 7]),        // Waldtäler
        picks(&[0, 2, 3, 4, 7]),        // Erzgebirge
        picks(&[0, 1, 2, 5, 7]),        // Kalkhügel
        picks(&[0, 2, 3, 5, 7]),        // Seentäler
        picks(&[1, 2, 4, 5, 7]),        // Nadelwälder
        picks(&[0, 2, 3, 5, 6, 7]),     // Goldene Ebene
        picks(&[0, 1, 2, 7, 8]),        // Flussinseln
        picks(&[0, 1, 3, 7, 8]),        // Bernsteinküste
        picks(&[1, 2, 3, 7, 8]),        // Steintal
        picks(&[1, 2, 4, 7, 8]),        // Felsenland
        picks(&[0, 1, 5, 7, 8]),        // Waldsiedlungen
        picks(&[1, 3, 5, 7, 8]),        // Weinberge
        picks(&[0, 2, 5, 6, 7, 8]),     // Weideland
        picks(&[0, 1, 3, 6, 8, 9, 10]), // Tannenhain
        picks(&[1, 2, 6, 7, 8, 9, 10]), // Nordwald
        picks(&[0, 3, 6, 7, 8, 9, 10]), // Goldküste
        picks(&[0, 4, 6, 7, 8, 9, 10]), // Eisenhügel
        picks(&[1, 5, 6, 7, 8, 9, 10]), // Kornkammer
    ],
    &[
        picks(&[1, 3, 4, 5, 7]),        // Hochland
        picks(&[0, 1, 4, 7, 8]),        // Eisenhafen
        picks(&[1, 4, 6, 7, 8, 9, 10]), // Küstenbund
        picks(&[0, 1, 2, 4, 7]),        // Nördliche Seen
        picks(&[1, 2, 3, 5, 7]),        // Südhang
        picks(&[0, 1, 4, 5, 7]),        // Buchenland
        picks(&[0, 3, 4, 5, 7]),        // Sonnental
        picks(&[0, 2, 4, 5, 6, 7]),     // Hügelland
        picks(&[2, 3, 4, 5, 6, 7]),     // Basaltplateau
        picks(&[0, 2, 3, 7, 8]),        // Kupferküste
        picks(&[0, 3, 4, 7, 8]),        // Westufer
        picks(&[1, 3, 4, 7, 8]),        // Hochwald
        picks(&[1, 2, 5, 7, 8]),        // Grüne Hügel
        picks(&[1, 4, 5, 7, 8]),        // Eichental
        picks(&[2, 3, 5, 6, 7, 8]),     // Mühlental
        picks(&[2, 4, 5, 6, 7, 8]),     // Grenzmark
        picks(&[0, 1, 3, 4, 6, 9, 10]), // Seenbund
        picks(&[0, 1, 4, 6, 8, 9, 10]), // Inselstädte
        picks(&[1, 3, 4, 6, 8, 9, 10]), // Freihäfen
        picks(&[1, 3, 6, 7, 8, 9, 10]), // Handelsbund
        picks(&[2, 3, 6, 7, 8, 9, 10]), // Steilküste
        picks(&[3, 4, 6, 7, 8, 9, 10]), // Bergpässe
        picks(&[0, 5, 6, 7, 8, 9, 10]), // Flussdelta
    ],
];

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_budget() -> u32 {
    BUDGET
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_percent(index: u32) -> u32 {
    PERCENT.get(index as usize).copied().unwrap_or(0)
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_preset(expansion: bool, id: u32) -> u32 {
    PRESETS[expansion as usize]
        .get(id.wrapping_sub(1) as usize)
        .copied()
        .unwrap_or(0)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_points(mask: u32) -> i32 {
    if mask >> 26 != 0 {
        return -1;
    }
    civ_points_words(mask, 0)
}

fn join_words(low: u32, high: u32) -> u128 {
    u128::from(low) | (u128::from(high) << 32)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_points_words(low: u32, high: u32) -> i32 {
    if high >> 27 != 0 {
        return -1;
    }
    civ_points_extended(low, high, 0)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_points_extended(low: u32, high: u32, third: u32) -> i32 {
    if third >> 24 != 0 {
        return -1;
    }
    civ_points_full(low, high, third, 0)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_points_full(low: u32, high: u32, third: u32, fourth: u32) -> i32 {
    let mask = join_words(low, high) | (join_words(third, fourth) << 64);
    if mask >> COST.len() != 0 {
        return -1;
    }
    let mut spent = 0;
    let mut buildings = 0;
    let mut economy = 0;
    let mut civilian = 0;
    let mut ranged_counts = [0; 3];
    let mut faith_counts = [0; 2];
    let mut siege_counts = [0; 2];
    let mut ship_counts = [0; 2];
    let mut melee_counts = [0; 4];
    for (id, price) in COST.iter().enumerate() {
        if mask & (1 << id) == 0 {
            continue;
        }
        spent += price;
        match id {
            0..=5 | 69 => {
                spent += 6 * economy;
                economy += 1;
            }
            6..=9 | 11 | 87 => {
                spent += 2 * civilian;
                civilian += 1;
            }
            12..=32 => {
                let peers = &mut ranged_counts[(id - 12) / 7];
                spent += if id >= 26 { 5 } else { 4 } * *peers;
                *peers += 1;
            }
            33..=44 | 88..=99 => {
                let group = if id >= 88 {
                    2 + (id - 88) / 6
                } else {
                    (id - 33) / 6
                };
                let peers = &mut melee_counts[group];
                spent += 3 * *peers;
                *peers += 1;
            }
            45..=58 => {
                let group = (id - 45) / 7;
                spent += [2, 4][group] * siege_counts[group];
                siege_counts[group] += 1;
            }
            59..=68 => {
                let peers = &mut faith_counts[(id - 59) / 5];
                spent += 2 * *peers;
                *peers += 1;
            }
            72..=81 => {
                let peers = &mut ship_counts[usize::from(id >= 78)];
                spent += 3 * *peers;
                *peers += 1;
            }
            82..=86 => {
                spent += 3 * buildings;
                buildings += 1;
            }
            _ => {}
        }
    }
    spent as i32
}

pub const CIV_SPEED: u32 = 11;

/// Preserve earlier encodings for every already representable choice.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_choice_version(mask: u32) -> u32 {
    if mask >> 26 != 0 {
        0
    } else if mask >> 19 != 0 {
        7
    } else if mask >> 17 != 0 {
        6
    } else if mask >> 15 != 0 {
        5
    } else if mask >> 14 != 0 {
        4
    } else if mask >> 12 != 0 {
        3
    } else if mask & (1 << CIV_SPEED) != 0 {
        2
    } else {
        1
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_citizen_speed(mask: u32, rank: u32) -> f64 {
    let base = crate::medicine::medical_speed(rank);
    if mask & (1 << CIV_SPEED) == 0 {
        return base;
    }
    base * (1. + f64::from(civ_percent(CIV_SPEED)) / 100.)
}

// Groups 17, 18 and 23 have the same bonus order and separate surcharges.
// Group 23 includes the linked sets 21, 22 and 119. The roster controls
// availability, including the expansion-only Watchman.
pub(crate) fn troop_start(object: u32) -> Option<u32> {
    match object {
        207 | 10 | 15 | 16 | 17 => Some(12),
        11 | 12 | 277 | 513 | 311 | 2 => Some(19),
        170 | 296 | 96 | 512 | 204 | 121 | 31 | 152 | 150 | 219 | 151 | 28 | 29 | 30 | 673
        | 674 | 676 | 788 | 679 => Some(26),
        // Group 34 selects the sword and Viking families (13 and 45).
        20..=23 | 677 | 678 => Some(33),
        // Group 19 explicitly lists the spear line.
        24..=26 | 368 => Some(39),
        // Groups 36 (families 15 and 48) and 35 (explicit units).
        13 | 136 | 138 | 236 | 312 | 398 => Some(88),
        137 | 139 | 675 | 744 | 745 => Some(94),
        // Groups 33 → 124 → 126 and 66 → 46 span multiple production sites.
        146 | 19 | 105 | 104 | 626 | 262 | 187 | 143 | 101 | 141 | 107 | 602 | 603 | 102 | 287
        | 103 | 308 | 149 => Some(45),
        106 | 142 | 91 | 18 | 248 | 174 | 92 | 657 | 14 | 144 => Some(52),
        _ => None,
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_archer_speed(mask: u32, object: u32, stride: f64) -> f64 {
    civ_archer_stat(mask, object, 2, stride)
}

/// Apply bonuses after line improvements. Keep distances fractional.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_archer_stat(mask: u32, object: u32, stat: u32, base: f64) -> f64 {
    civ_troop_stat(mask, 0, object, stat, base)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_troop_stat(low: u32, high: u32, object: u32, stat: u32, base: f64) -> f64 {
    troop_stat(join_words(low, high), object, stat, base)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_troop_stat_full(
    low: u32,
    high: u32,
    third: u32,
    fourth: u32,
    object: u32,
    stat: u32,
    base: f64,
) -> f64 {
    troop_stat(
        join_words(low, high) | (join_words(third, fourth) << 64),
        object,
        stat,
        base,
    )
}

fn troop_stat(mask: u128, object: u32, stat: u32, base: f64) -> f64 {
    let Some(start) = troop_start(object) else {
        return base;
    };
    // Melee groups have no range slot. Their health and armor follow attack.
    let ranged = !matches!(start, 33 | 39 | 88 | 94);
    let id = start
        + match stat {
            0 => 3,
            1 => 4 + u32::from(ranged),
            2 => 2,
            3 if ranged => 4,
            4..=6 => 5 + u32::from(ranged),
            _ => return base,
        };
    if mask & (1 << id) == 0 {
        return base;
    }
    if matches!(stat, 2 | 3) {
        base * (1. + f64::from(civ_percent(id)) / 100.)
    } else {
        f64::from(apply_value(mask, id, base as u32))
    }
}

/// Upgrade jobs are outside the training discount.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_archer_training(mask: u32, object: u32, time: bool, base: u32) -> u32 {
    civ_troop_training(mask, 0, object, time, base)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_troop_training(
    low: u32,
    high: u32,
    object: u32,
    time: bool,
    base: u32,
) -> u32 {
    civ_troop_training_full(low, high, 0, 0, object, time, base)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_troop_training_full(
    low: u32,
    high: u32,
    third: u32,
    fourth: u32,
    object: u32,
    time: bool,
    base: u32,
) -> u32 {
    let mask = join_words(low, high) | (join_words(third, fourth) << 64);
    match troop_start(object) {
        Some(start) => apply_value(mask, start + u32::from(!time), base),
        None => base,
    }
}

/// Only a preset has a nonzero catalogue number. Zero points is a valid
/// draft in the editor but cannot be used to mark a seat as configured.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_valid(mode: u32, expansion: bool, id: u32, mask: u32) -> bool {
    if !(1..=BUDGET as i32).contains(&civ_points(mask)) {
        return false;
    }
    match mode {
        1 => civ_preset(expansion, id) == mask,
        2 => id == 0,
        _ => false,
    }
}

/// v8 and later require at least one newly introduced bit. Older choices keep
/// their scalar encoding, even in a room with a two-word choice.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_valid_words(
    mode: u32,
    expansion: bool,
    id: u32,
    low: u32,
    high: u32,
) -> bool {
    if high == 0 && low >> 26 == 0 {
        return civ_valid(mode, expansion, id, low);
    }
    mode == 2 && id == 0 && (1..=BUDGET as i32).contains(&civ_points_words(low, high))
}

/// Extended choices require at least one bit introduced in v11 or later.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_valid_extended(mode: u32, id: u32, low: u32, high: u32, third: u32) -> bool {
    mode == 2
        && id == 0
        && (high >> 27 != 0 || third != 0)
        && (1..=BUDGET as i32).contains(&civ_points_extended(low, high, third))
}

/// v20 uses a fourth word only when a bonus beyond bit 95 is selected.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_valid_full(
    mode: u32,
    id: u32,
    low: u32,
    high: u32,
    third: u32,
    fourth: u32,
) -> bool {
    mode == 2
        && id == 0
        && (third >> 24 != 0 || fourth != 0)
        && (1..=BUDGET as i32).contains(&civ_points_full(low, high, third, fourth))
}

/// General bonuses have no pair surcharge. Resistance belongs to the target.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_conversion_delay(third: u32) -> u32 {
    apply_value(
        u128::from(third) << 64,
        70,
        crate::faith::faith_delay(false),
    )
}

/// Project rule for generated maps. Only the server samples ground heights.
/// Apply after armor and morale, before the splash divisor.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_downhill(third: u32, source: f64, target: f64, damage: u32) -> u32 {
    if !source.is_finite() || !target.is_finite() || source.max(0.) - target.max(0.) < 1. {
        return damage;
    }
    apply_value(u128::from(third) << 64, 71, damage)
}

/// Only the frigate line uses these six fields (groups 24 and 25).
/// Reach is measured in metres and must not be rounded to whole map units.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_frigate(third: u32, slot: u32, base: u32) -> f64 {
    if slot >= 6 {
        return f64::from(base);
    }
    let id = 72 + slot;
    let mask = u128::from(third) << 64;
    if slot == 4 && mask & (1 << id) != 0 {
        return f64::from(base) * f64::from(100 + civ_percent(id)) / 100.;
    }
    f64::from(apply_value(mask, id, base))
}

/// Unarmed transports use only build time, wood, speed and health from
/// the galley/transport/submarine group. Refits have separate costs.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_ferry(third: u32, slot: u32, base: u32) -> u32 {
    if slot >= 4 {
        return base;
    }
    apply_value(u128::from(third) << 64, 78 + slot, base)
}

pub fn fishing_bonus(third: u32) -> u32 {
    if third & (1 << (69 - 64)) != 0 {
        civ_percent(69)
    } else {
        0
    }
}

/// Local slots are time, cost, speed, reach and health. Research is applied first.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_faith(high: u32, third: u32, prophet: bool, slot: u32, base: f64) -> f64 {
    if slot >= 5 {
        return base;
    }
    let id = if prophet { 64 } else { 59 } + slot;
    let mask = join_words(0, high) | (u128::from(third) << 64);
    if mask & (1 << id) == 0 {
        return base;
    }
    if matches!(slot, 2 | 3) {
        base * (1. + f64::from(civ_percent(id)) / 100.)
    } else {
        f64::from(apply_value(mask, id, base as u32))
    }
}

/// Solo games use one ruleset for both seats. Infer it from the picks so a
/// client cannot request a mode without supplying two complete choices.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_duel_mode(
    expansion: bool,
    human: u32,
    human_mask: u32,
    computer: u32,
    computer_mask: u32,
) -> u32 {
    if human_mask >> 26 != 0 || computer_mask >> 26 != 0 {
        return 0;
    }
    civ_duel_words(expansion, human, human_mask, 0, computer, computer_mask, 0)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_duel_words(
    expansion: bool,
    human: u32,
    human_mask: u32,
    human_high: u32,
    computer: u32,
    computer_mask: u32,
    computer_high: u32,
) -> u32 {
    let mode = if human == 0 { 2 } else { 1 };
    if civ_valid_words(mode, expansion, human, human_mask, human_high)
        && civ_valid_words(mode, expansion, computer, computer_mask, computer_high)
    {
        mode
    } else {
        0
    }
}

/// A host may configure computer seats. No other connected human may
/// change another participant's selection. Readiness freezes the editor.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_can_edit(
    actor: u32,
    seat: u32,
    human: bool,
    computer: bool,
    ready: bool,
) -> bool {
    !ready && actor < 8 && seat < 8 && ((actor == seat && human) || (actor == 0 && computer))
}

/// Harvest bonuses increase throughput. Strength/HP and capacity are
/// applied after research and to the seat quota respectively.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_value(mask: u32, id: u32, base: u32) -> u32 {
    apply_value(u128::from(mask), id, base)
}

fn apply_value(mask: u128, id: u32, base: u32) -> u32 {
    if id >= COST.len() as u32 || mask & (1 << id) == 0 || base == 0 {
        return base;
    }
    let p = u64::from(civ_percent(id));
    let n = u64::from(base);
    let value = match id {
        0..=5 => (n * 100 + (100 + p) / 2) / (100 + p),
        7 | 8 | 12 | 13 | 19 | 20 | 26 | 27 | 33 | 34 | 39 | 40 | 45 | 46 | 52 | 53 | 59 | 60
        | 64 | 65 | 72 | 73 | 78 | 79 | 85 | 86 | 88 | 89 | 94 | 95 => (n * (100 - p) + 50) / 100,
        10 => n * (100 + p) / 100,
        _ => (n * (100 + p) + 50) / 100,
    };
    value.clamp(1, u64::from(u32::MAX)) as u32
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_tower_attack(third: u32, revision: u32, rank: u32) -> u32 {
    apply_value(
        u128::from(third) << 64,
        82,
        crate::forts::tower_rank_damage(revision, rank, 0., true),
    )
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_tower_range(third: u32, revision: u32, rank: u32) -> f64 {
    let base =
        crate::forts::tower_range(revision) + f64::from(crate::forts::tower_bonus(revision, rank));
    if third & (1 << (83 - 64)) != 0 {
        base * f64::from(100 + civ_percent(83)) / 100.
    } else {
        base
    }
}

/// Group 15 applies after rank or university research, before Ishtar.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_building_health(third: u32, base: u32) -> u32 {
    apply_value(u128::from(third) << 64, 84, base)
}

/// Construction time and each resource are discounted independently.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_build_time(third: u32, base: u32) -> u32 {
    apply_value(u128::from(third) << 64, 85, base)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_build_cost(third: u32, base: u32) -> u32 {
    apply_value(u128::from(third) << 64, 86, base)
}

/// Citizen objects 32 and 480 share a weapon in both profiles.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_citizen_range(third: u32) -> f64 {
    let extra = if third & (1 << (87 - 64)) != 0 {
        civ_percent(87)
    } else {
        0
    };
    2. * f64::from(100 + extra) / 100.
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn citizen_interval() -> f64 {
    2.
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn melee_groups_charge_only_pairs_within_the_same_line() {
        for subset in 0u32..64 {
            let sword = subset << 1;
            let spear = subset << 7;
            let n = subset.count_ones() as i32;
            let base: i32 = [2, 7, 3, 3, 3, 2]
                .into_iter()
                .enumerate()
                .filter(|(i, _)| subset & (1 << i) != 0)
                .map(|(_, price)| price)
                .sum();
            let cost = base + 3 * n * (n - 1) / 2;
            assert_eq!(civ_points_words(0, sword), cost);
            assert_eq!(civ_points_words(0, spear), cost);
            assert_eq!(civ_points_words(0, sword | spear), 2 * cost);
        }
        for (start, objects) in [
            (1, &[20, 21, 22, 23, 677, 678][..]),
            (7, &[24, 25, 26, 368][..]),
        ] {
            let all = 63 << start;
            assert_eq!(civ_points_words(0, all), 65);
            for &object in objects {
                assert_eq!(civ_troop_stat(0, all, object, 0, 8.), 10.);
                assert_eq!(civ_troop_stat(0, all, object, 1, 135.), 162.);
                assert_eq!(civ_troop_stat(0, all, object, 2, 0.45), 0.54);
                assert_eq!(civ_troop_stat(0, all, object, 3, 0.5), 0.5);
                assert_eq!(civ_troop_stat(0, all, object, 4, 4.), 5.);
                assert_eq!(civ_troop_training(0, all, object, true, 64), 45);
                assert_eq!(civ_troop_training(0, all, object, false, 30), 24);
            }
        }
        assert_eq!(civ_troop_stat(0, 8190, 262, 1, 105.), 105.);
    }

    #[test]
    fn infantry_pairs_cross_the_word_boundary_without_aliases() {
        let hp = 1 << 31;
        assert_eq!(civ_points_words(hp, 1), 13);
        assert_eq!(civ_points_words(1, 1), 14);
        assert_eq!(civ_points_words(0, 1 << 27), -1);
        assert_eq!(civ_points_words(0, 1), 3);
        assert_eq!(civ_duel_words(false, 0, hp, 1, 0, 1, 0), 2);
        assert_eq!(civ_duel_words(false, 0, hp, 1 << 27, 0, 1, 0), 0);
        assert!(!civ_valid_words(2, false, 0, 0xfc00_0000, 1));
        assert_eq!(civ_troop_stat(hp, 1, 296, 1, 130.), 163.);
        assert_eq!(civ_troop_stat(hp, 1, 296, 4, 4.), 5.);
        assert_eq!(civ_troop_stat(1, 0, 296, 4, 4.), 4.);
        assert_eq!(civ_troop_stat(hp, 1, 10, 1, 95.), 95.);
        assert_eq!(civ_troop_training(1 << 26, 0, 28, true, 80), 56);
        assert_eq!(civ_troop_training(1 << 27, 0, 788, false, 50), 40);
    }

    #[test]
    fn ranged_cavalry_uses_an_independent_price_group() {
        for subset in 0..128 {
            let foot = subset << 12;
            let mounted = subset << 19;
            assert_eq!(civ_points(foot), civ_points(mounted));
            assert_eq!(civ_points(foot | mounted), 2 * civ_points(foot));
            if subset != 0 {
                assert_eq!(civ_choice_version(mounted), 7);
            }
            for object in [11, 12, 277] {
                for stat in 0..7 {
                    assert_eq!(
                        civ_archer_stat(mounted, object, stat, 100.),
                        civ_archer_stat(foot, 10, stat, 100.)
                    );
                    assert_eq!(civ_archer_stat(mounted, 10, stat, 100.), 100.);
                }
                for time in [true, false] {
                    assert_eq!(
                        civ_archer_training(mounted, object, time, 80),
                        civ_archer_training(foot, 10, time, 80)
                    );
                    assert_eq!(civ_archer_training(foot, object, time, 80), 80);
                }
            }
        }
    }

    #[test]
    fn foot_archer_defense_respects_existing_armor_and_budget() {
        let hp = 1 << 17;
        let armor = 1 << 18;
        assert_eq!(civ_choice_version(hp), 6);
        assert_eq!(civ_choice_version(armor), 6);
        assert_eq!(civ_points(hp | armor), 10);
        let all = picks(&[12, 13, 14, 15, 16, 17, 18]);
        assert_eq!(civ_points(all), 114);
        assert!(!civ_valid(2, false, 0, all));
        for id in [207, 10, 15, 16, 17] {
            assert_eq!(civ_archer_stat(hp, id, 1, 95.), 119.);
            assert_eq!(civ_archer_stat(armor, id, 1, 95.), 95.);
            for stat in 4..=6 {
                assert_eq!(civ_archer_stat(armor, id, stat, 0.), 0.);
                assert_eq!(civ_archer_stat(armor, id, stat, 3.), 4.);
                assert_eq!(civ_archer_stat(hp, id, stat, 3.), 3.);
            }
        }
        for id in [296, 277, 12, 96, 11, 0] {
            assert_eq!(civ_archer_stat(hp | armor, id, 1, 95.), 95.);
            assert_eq!(civ_archer_stat(hp | armor, id, 6, 3.), 3.);
        }
    }

    #[test]
    fn foot_archer_attack_and_range_stack_independently() {
        let attack = 1 << 15;
        let range = 1 << 16;
        assert_eq!(civ_choice_version(attack), 5);
        assert_eq!(civ_choice_version(range), 5);
        assert_eq!(civ_points(attack | range), 13);
        assert_eq!(civ_points(picks(&[12, 13, 14, 15, 16])), 64);
        for id in [207, 10, 15, 16, 17] {
            assert_eq!(civ_archer_stat(attack, id, 0, 9.), 11.);
            assert_eq!(civ_archer_stat(range, id, 0, 9.), 9.);
            assert_eq!(civ_archer_stat(attack, id, 3, 4.), 4.);
            assert_eq!(civ_archer_stat(range, id, 3, 4.), 4.8);
            assert_eq!(civ_archer_stat(range | attack, id, 1, 95.), 95.);
        }
        for id in [296, 277, 12, 96, 11, 0] {
            assert_eq!(civ_archer_stat(attack | range, id, 0, 9.), 9.);
            assert_eq!(civ_archer_stat(attack | range, id, 3, 4.), 4.);
        }
    }

    #[test]
    fn foot_archer_stride_and_category_prices() {
        let all = picks(&[12, 13, 14]);
        assert_eq!(civ_choice_version(all), 4);
        assert_eq!(civ_points(all), 27);
        assert_eq!(civ_points(1 << 14), 4);
        for id in [207, 10, 15, 16, 17] {
            assert_eq!(civ_archer_speed(all, id, 0.45), 0.54);
            assert_eq!(civ_archer_speed(all & !(1 << 14), id, 0.45), 0.45);
        }
        for id in [296, 277, 12, 96, 11, 0] {
            assert_eq!(civ_archer_speed(all, id, 0.45), 0.45);
        }
    }

    #[test]
    fn foot_archer_discounts_are_independent() {
        let both = picks(&[12, 13]);
        assert_eq!(civ_choice_version(both | 1), 3);
        assert_eq!(civ_points(both), 15);
        assert_eq!(civ_points(both | picks(&[6, 10])), 25);
        for id in [207, 10, 15, 16, 17] {
            assert_eq!(civ_archer_training(1 << 12, id, true, 76), 53);
            assert_eq!(civ_archer_training(1 << 12, id, false, 40), 40);
            assert_eq!(civ_archer_training(1 << 13, id, false, 40), 32);
            assert_eq!(civ_archer_training(1 << 13, id, true, 76), 76);
            assert_eq!(civ_archer_training(both, id, false, 30), 24);
            assert_eq!(civ_archer_training(both, id, true, 200), 140);
        }
        for id in [296, 277, 12, 96, 11, 0] {
            assert_eq!(civ_archer_training(both, id, true, 76), 76);
            assert_eq!(civ_archer_training(both, id, false, 40), 40);
        }
    }

    #[test]
    fn speed_is_a_civilian_pick_after_research() {
        let speed = 1 << CIV_SPEED;
        assert_eq!(civ_choice_version(speed - 1), 1);
        assert_eq!(civ_choice_version(speed), 2);
        assert_eq!(civ_choice_version(1 << 26), 0);
        assert_eq!(civ_points(speed), 4);
        assert_eq!(civ_points(speed | picks(&[6, 9, 10])), 4 + 1 + 3 + 9 + 6);
        for rank in 0..=4 {
            let base = crate::medicine::medical_speed(rank);
            assert_eq!(civ_citizen_speed(speed - 1, rank), base);
            assert_eq!(civ_citizen_speed(speed, rank), base * 1.2);
        }
    }

    #[test]
    fn both_solo_seats_must_use_the_same_mode_and_profile() {
        for expansion in [false, true] {
            let a = civ_preset(expansion, 1);
            let b = civ_preset(expansion, 2);
            assert_eq!(civ_duel_mode(expansion, 1, a, 2, b), 1);
            assert_eq!(civ_duel_mode(expansion, 0, a, 0, b), 2);
            assert_eq!(civ_duel_mode(expansion, 1, a, 0, b), 0);
            assert_eq!(civ_duel_mode(expansion, 0, a, 2, b), 0);
            assert_eq!(civ_duel_mode(!expansion, 1, a, 2, b), 0);
            assert_eq!(civ_duel_mode(expansion, 0, a, 0, u32::MAX), 0);
        }
    }

    #[test]
    fn distinct_presets_and_strict_profile_and_mode_checks() {
        for expansion in [false, true] {
            for id in 1..=if expansion { 23 } else { 21 } {
                let mask = civ_preset(expansion, id);
                assert!((96..=100).contains(&civ_points(mask)));
                assert!(civ_valid(1, expansion, id, mask));
                assert!(!civ_valid(1, !expansion, id, mask));
                assert!(!civ_valid(2, expansion, id, mask));
                assert!(!civ_valid(1, expansion, id, mask ^ 1));
            }
        }
        assert!(!civ_valid(2, false, 0, 0));
        assert_eq!(civ_points(1 << 26), -1);
        assert_eq!(civ_points(picks(&[0, 1, 2])), 11 + 13 + 9 + 18);
        assert_eq!(civ_points(picks(&[6, 7, 8])), 1 + 20 + 25 + 6);
    }
    #[test]
    fn only_a_host_can_edit_a_computer() {
        assert!(civ_can_edit(0, 2, false, true, false));
        assert!(!civ_can_edit(1, 2, false, true, false));
        assert!(!civ_can_edit(0, 2, true, false, false));
        assert!(!civ_can_edit(0, 0, true, false, true));
        assert!(civ_can_edit(2, 2, true, false, false));
    }
    #[test]
    fn modifiers_are_independent_and_integer_rounded() {
        let m = picks(&[1, 6, 7, 8, 9, 10]);
        assert_eq!(civ_value(m, 1, 1700), 1478);
        assert_eq!(civ_value(m, 2, 1700), 1700);
        assert_eq!(civ_value(m, 7, 56), 50);
        assert_eq!(civ_value(m, 8, 50), 40);
        assert_eq!(civ_value(m, 9, 65), 85);
        assert_eq!(civ_value(m, 6, 8), 10);
        assert_eq!(civ_value(m, 10, 50), 57);
        assert_eq!(civ_value(m, 10, u32::MAX), u32::MAX);
    }

    #[test]
    fn workshop_groups_have_separate_prices_and_stats() {
        let siege = 127 << 13;
        let field = 127 << 20;
        assert_eq!(civ_points_words(0, siege), 55);
        assert_eq!(civ_points_words(0, field), 114);
        assert_eq!(civ_points_words(0, siege | field), 169);
        for (mask, other, object, attack, health) in [
            (siege, field, 104, 125., 130.),
            (field, siege, 14, 120., 125.),
        ] {
            assert_eq!(civ_troop_training(0, mask, object, true, 100), 70);
            assert_eq!(civ_troop_training(0, mask, object, false, 100), 80);
            assert_eq!(civ_troop_stat(0, mask, object, 0, 100.), attack);
            assert_eq!(civ_troop_stat(0, mask, object, 1, 100.), health);
            for stat in 0..=6 {
                assert_eq!(civ_troop_stat(0, other, object, stat, 100.), 100.);
            }
        }
    }

    #[test]
    fn faith_groups_cross_the_word_boundary() {
        let priest = 31 << 27;
        assert_eq!(civ_points_extended(0, priest, 0), 34);
        assert_eq!(civ_points_extended(0, 0, 31), 32);
        assert_eq!(civ_points_extended(0, priest, 31), 66);
        assert!(civ_valid_extended(2, 0, 0, priest, 31));
        assert!(!civ_valid_extended(2, 0, 0, priest, 1 << 24));
        assert!(!civ_valid_extended(2, 0, 1, 0, 0));
        assert_eq!(civ_faith(priest, 0, false, 3, 8.), 9.6);
        assert_eq!(civ_faith(priest, 0, true, 3, 8.), 8.);
        assert_eq!(civ_faith(0, 31, true, 0, 100.), 70.);
        assert_eq!(civ_faith(0, 31, true, 1, 200.), 160.);
        assert_eq!(civ_faith(priest, 0, false, 4, 100.), 120.);
    }

    #[test]
    fn fishing_shares_the_economy_surcharge() {
        for low in 0u32..64 {
            assert_eq!(
                civ_points_extended(low, 0, 32),
                civ_points(low) + 9 + 6 * low.count_ones() as i32
            );
        }
        assert_eq!(civ_points_extended(0, 0, 63), 41);
        assert_eq!(fishing_bonus(31), 0);
        assert_eq!(fishing_bonus(32), 20);
    }

    #[test]
    fn general_bonuses_are_independent_and_require_real_height() {
        assert_eq!(civ_points_extended(1 << 10, 0, 192), 23);
        assert_eq!(civ_conversion_delay(128), 30);
        assert_eq!(civ_conversion_delay(64), 45);
        for (src, dst) in [
            (0., 1.),
            (1., 1.),
            (1.999, 1.),
            (0., -2.),
            (f64::NAN, 0.),
            (f64::INFINITY, 1.),
        ] {
            assert_eq!(civ_downhill(192, src, dst, 25), 25);
        }
        assert_eq!(civ_downhill(128, 2., 1., 25), 30);
        assert_eq!(civ_downhill(128, 2., 1., 0), 0);
        assert_eq!(civ_downhill(64, 2., 1., 25), 25);
    }

    #[test]
    fn frigate_prices_and_effects_are_independent() {
        let all = 63 << 8;
        assert_eq!(civ_points_extended(0, 0, all), 67);
        for (i, (base, result)) in [
            (144, 101.),
            (125, 100.),
            (75, 90.),
            (12, 14.),
            (3, 3.6),
            (220, 275.),
        ]
        .into_iter()
        .enumerate()
        {
            let slot = i as u32;
            assert_eq!(civ_frigate(all, slot, base), result);
            assert_eq!(
                civ_frigate(all ^ (1 << (8 + slot)), slot, base),
                f64::from(base)
            );
        }
    }

    #[test]
    fn ferry_bonuses_and_frigate_bonuses_never_share_a_surcharge() {
        let all = 15 << 14;
        assert_eq!(civ_points_extended(0, 0, all), 33);
        assert_eq!(civ_points_extended(0, 0, all | (63 << 8)), 100);
        assert_eq!(civ_ferry(all, 0, 100), 70);
        assert_eq!(civ_ferry(all, 1, 250), 200);
        assert_eq!(civ_ferry(all, 2, 65), 78);
        assert_eq!(civ_ferry(all, 3, 530), 663);
        assert_eq!(civ_ferry(all, 4, 10), 10);
        for slot in 0..4 {
            assert_eq!(civ_ferry(63 << 8, slot, 100), 100);
            assert_eq!(civ_frigate(all, slot, 100), 100.);
        }
    }

    #[test]
    fn building_health_shares_tower_surcharge() {
        let health = 1 << 20;
        assert_eq!(civ_points_extended(0, 0, health), 11);
        assert_eq!(civ_points_extended(0, 0, 7 << 18), 27);
        assert_eq!(civ_building_health(health, 4000), 6000);
        assert_eq!(civ_building_health(health, 101), 152);
        assert_eq!(civ_building_health(health, 0), 0);
        assert_eq!(civ_building_health(3 << 18, 500), 500);
    }

    #[test]
    fn construction_discounts_are_independent() {
        let time = 1 << 21;
        let cost = 1 << 22;
        assert_eq!(civ_points_extended(0, 0, time | cost), 18);
        assert_eq!(civ_points_extended(0, 0, 31 << 18), 63);
        assert_eq!(civ_build_time(time, 35), 25);
        assert_eq!(civ_build_time(cost, 35), 35);
        assert_eq!(civ_build_cost(cost, 50), 43);
        assert_eq!(civ_build_cost(time, 50), 50);
        assert_eq!(civ_build_cost(cost, 0), 0);
        assert_eq!(civ_build_cost(cost, 225), 191);
    }

    #[test]
    fn citizen_range_shares_only_the_civilian_surcharge() {
        let range = 1 << 23;
        assert_eq!(civ_points_extended(0, 0, range), 2);
        assert_eq!(civ_points_extended(1 << 6, 0, range), 5);
        assert_eq!(civ_points_extended(1 << 10, 0, range), 11);
        assert_eq!(civ_citizen_range(range - 1), 2.);
        assert_eq!(civ_citizen_range(range), 2.7);
        assert_eq!(crate::ballistics::reload_ticks(citizen_interval()), 4);
    }
}

#[cfg(test)]
mod cavalry_tests {
    use super::*;
    #[test]
    fn cavalry_words_and_prices() {
        for subset in 0u32..64 {
            let bits = subset as u64;
            let sword = (bits << 24) as u32;
            let spear = bits << 30;
            let n = subset.count_ones() as i32;
            let expected: i32 = [2, 7, 3, 3, 3, 2]
                .iter()
                .enumerate()
                .filter(|(i, _)| subset & (1 << i) != 0)
                .map(|(_, price)| price)
                .sum::<i32>()
                + 3 * n * (n - 1) / 2;
            assert_eq!(civ_points_full(0, 0, sword, 0), expected);
            assert_eq!(
                civ_points_full(0, 0, spear as u32, (spear >> 32) as u32),
                expected
            );
            assert_eq!(
                civ_points_full(0, 0, sword | spear as u32, (spear >> 32) as u32),
                expected * 2
            );
        }
        assert!(!civ_valid_full(2, 0, 0, 0, 0xff000000, 15));
        assert_eq!(civ_points_full(0, 0, 0, 16), -1);
        assert!(civ_valid_full(2, 0, 0, 0, 0, 8));
        for object in [13, 136, 138, 236, 312, 137, 139] {
            let spear = matches!(object, 137 | 139);
            let (third, fourth) = if spear { (3 << 30, 15) } else { (63 << 24, 0) };
            for (stat, value) in [125., 120., 120., 100., 120.].into_iter().enumerate() {
                assert_eq!(
                    civ_troop_stat_full(0, 0, third, fourth, object, stat as u32, 100.),
                    value
                );
            }
            assert_eq!(
                civ_troop_training_full(0, 0, third, fourth, object, true, 86),
                60
            );
            assert_eq!(
                civ_troop_training_full(0, 0, third, fourth, object, false, 60),
                48
            );
            assert_eq!(
                civ_troop_stat_full(0, 0, third, fourth, if spear { 13 } else { 139 }, 0, 100.),
                100.
            );
        }
    }
}

// Both the lobby portrait and the world use the same wardrobe catalogue.
// Unselected, custom and invalid presets always get the neutral wardrobe.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_wardrobe(expansion: bool, id: u32) -> u32 {
    if expansion && id == SPAIN {
        return 45;
    }
    if id == 0 || id as usize > PRESETS[expansion as usize].len() {
        return 0;
    }
    id + if expansion {
        PRESETS[0].len() as u32
    } else {
        0
    }
}

#[test]
fn wardrobe_ids_cover_both_profiles_without_overlap() {
    for profile in [false, true] {
        let n = if profile { 24 } else { 21 };
        for id in 1..=n {
            assert_eq!(civ_wardrobe(profile, id), id + if profile { 21 } else { 0 });
        }
        for id in [0, n + 1, u32::MAX] {
            assert_eq!(civ_wardrobe(profile, id), 0);
        }
    }
}
