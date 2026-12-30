//! Warrior progression. The start epoch grants its own tier, later steps
//! must be bought in order. A living hero is not required for research.
#[derive(Clone, Copy)]
struct Tier {
    object: u32,
    hp: u32,
    attack: u32,
    shock: u32,
    pierce: u32,
    reach: f64,
    food: u32,
    iron: u32,
    ticks: u32,
    gold: u32,
}

fn tier(epoch: u32) -> Option<Tier> {
    let (object, hp, attack, shock, pierce, reach) = match epoch {
        3 => (160, 1275, 41, 2, 2, 0.6),
        4 => (165, 1800, 46, 3, 3, 0.6),
        5 => (171, 2250, 52, 4, 4, 0.6),
        6 => (179, 2775, 60, 5, 5, 0.6),
        7 => (183, 3270, 90, 6, 6, 0.6),
        8 => (191, 3750, 110, 8, 7, 0.6),
        9 => (195, 4245, 140, 10, 8, 8.0),
        10 => (682, 4740, 150, 10, 9, 8.0),
        11 => (685, 5235, 160, 10, 9, 8.0),
        12 => (683, 5730, 180, 10, 9, 7.0),
        13 => (233, 5600, 230, 10, 0, 8.0),
        14 => (220, 6075, 360, 10, 0, 8.0),
        15 => (818, 8100, 360, 10, 0, 8.0),
        _ => return None,
    };
    let (food, iron, ticks) = match epoch {
        3..=9 => (530, 450, 320),
        10..=12 => (600, 500, 360),
        13..=14 => (675, 560, 360),
        _ => (750, 600, 370),
    };
    let gold = match epoch {
        3 => 0,
        15 => 125,
        _ => 100,
    };
    Some(Tier {
        object,
        hp,
        attack,
        shock,
        pierce,
        reach,
        food,
        iron,
        ticks,
        gold,
    })
}

macro_rules! stat {
    ($name:ident,$field:ident,$ty:ty) => {
        #[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
        pub extern "C" fn $name(epoch: u32) -> $ty {
            tier(epoch).map(|t| t.$field).unwrap_or_default()
        }
    };
}
stat!(warrior_object, object, u32);
stat!(warrior_hp, hp, u32);
stat!(warrior_attack, attack, u32);
stat!(warrior_shock, shock, u32);
stat!(warrior_pierce, pierce, u32);
stat!(warrior_reach, reach, f64);
stat!(warrior_food, food, u32);
stat!(warrior_iron, iron, u32);
stat!(warrior_ticks, ticks, u32);
stat!(warrior_gold, gold, u32);

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn warrior_upgrade_ticks() -> u32 {
    60
}

/// Bits denote paid epochs. Returning zero also rejects forged gaps or
/// a purchased tier already granted by the match's starting epoch.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn warrior_rank(
    revision: u32,
    expansion: bool,
    start: u32,
    epoch: u32,
    paid: u32,
) -> u32 {
    let last = if expansion { 15 } else { 14 };
    if start == 0 || start > epoch || epoch > last || epoch < 3 {
        return 0;
    }
    match revision {
        1 if paid == 0 => 3,
        2..=5 => {
            let mut rank = start.max(3);
            let mut remaining = paid;
            while rank < epoch && remaining & (1 << (rank + 1)) != 0 {
                rank += 1;
                remaining &= !(1 << rank);
            }
            if remaining == 0 { rank } else { 0 }
        }
        _ => 0,
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn warrior_available(revision: u32, epoch: u32, reserved: bool) -> bool {
    !reserved && matches!((revision, epoch), (1, 3) | (2..=5, 3..=15))
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn warrior_next(revision: u32, rank: u32, epoch: u32, expansion: bool) -> u32 {
    if matches!(revision, 2..=5)
        && rank >= 3
        && rank < epoch
        && epoch <= if expansion { 15 } else { 14 }
    {
        rank + 1
    } else {
        0
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_a_contiguous_chain_unlocks_each_successor() {
        for expansion in [false, true] {
            let last = if expansion { 15 } else { 14 };
            for start in 1..=last {
                let mut mask = 0;
                for epoch in start.max(3)..=last {
                    let rank = warrior_rank(2, expansion, start, epoch, mask);
                    if epoch > start.max(3) {
                        assert_eq!(warrior_next(2, rank, epoch, expansion), epoch);
                        mask |= 1 << epoch;
                    }
                    assert_eq!(warrior_rank(2, expansion, start, epoch, mask), epoch);
                    assert_eq!(warrior_next(2, epoch, epoch, expansion), 0);
                    assert_eq!(
                        warrior_rank(2, expansion, start, epoch, mask | 1 << start.max(3)),
                        0
                    );
                }
            }
        }
        assert_eq!(warrior_rank(2, false, 3, 5, 1 << 5), 0);
        assert_eq!(warrior_rank(2, false, 3, 15, 0), 0);
        assert!(!warrior_available(1, 4, false));
        assert!(!warrior_available(2, 4, true));
        assert_eq!(warrior_rank(1, true, 3, 15, 0), 3);
        assert_eq!(warrior_next(1, 3, 14, false), 0);
        assert_eq!(warrior_gold(15), 125);
    }
}
