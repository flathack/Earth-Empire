//! Wonder victory rules. The host supplies completed, surviving wonders
//! after combat and construction. Time is counted in simulation steps.
use crate::diplomacy::diplomacy_conquest;

/// Manual p. 158: require the second playable epoch and at least Copper.
/// A Nano or Space Age start already meets the technological requirement.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn wonder_unlocked(start: u32, epoch: u32) -> bool {
    (1..=15).contains(&start)
        && (3..=15).contains(&epoch)
        && epoch >= start
        && (epoch > start || epoch >= 14)
}

/// Starting a new alliance or falling below the threshold forfeits the
/// entire hold, even one step before victory. Zero disables this condition.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn wonder_elapsed(previous: u32, required: u32, total: u32, changed: bool) -> u32 {
    if required == 0 || total < required || changed {
        0
    } else {
        previous.saturating_add(1)
    }
}

/// Same packed rows as diplomacy_conquest. Only living, reciprocal allies
/// share a clock. If those allies are hostile to each other, the owner can
/// still win independently but cannot pool their incompatible inventories.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn wonder_coalition(count: u32, owner: u32, alive: u32, low: u32, high: u32) -> u32 {
    if !(2..=8).contains(&count) || owner >= count || alive >> count != 0 {
        return 0;
    }
    let own = 1 << owner;
    if alive & own == 0 || diplomacy_conquest(count, own, low, high) < 0 {
        return 0;
    }
    let mut group = own;
    for seat in 0..count {
        let bit = 1 << seat;
        if alive & bit != 0 && diplomacy_conquest(count, own | bit, low, high) >= 0 {
            group |= bit;
        }
    }
    if diplomacy_conquest(count, group, low, high) >= 0 {
        group
    } else {
        own
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn epochs_respect_start_and_upper_bounds() {
        for start in 1..=15 {
            let first = (start + 1).clamp(3, 14).max(start);
            for epoch in 1..=15 {
                assert_eq!(wonder_unlocked(start, epoch), epoch >= first);
            }
        }
        for (start, epoch) in [(0, 3), (16, 16), (14, 16), (u32::MAX, 15)] {
            assert!(!wonder_unlocked(start, epoch));
        }
    }

    #[test]
    fn loss_and_alliance_reset_on_last_step_and_disable_never_counts() {
        let mut elapsed = 0;
        for (total, new_ally, expected) in [
            (2, false, 1),
            (3, false, 2),
            (1, false, 0),
            (2, false, 1),
            (2, false, 2),
            (2, true, 0),
            (2, false, 1),
        ] {
            elapsed = wonder_elapsed(elapsed, 2, total, new_ally);
            assert_eq!(elapsed, expected);
        }
        assert_eq!(wonder_elapsed(elapsed, 0, 6, false), 0);
        assert_eq!(wonder_elapsed(u32::MAX, 2, 2, false), u32::MAX);
    }

    #[test]
    fn alliances_must_be_reciprocal_and_pairwise() {
        // 0 and 1 are mutual. 0 regards 2 as friendly but 2 does not reciprocate.
        assert_eq!(wonder_coalition(3, 0, 7, 0x000106, 0), 3);
        assert_eq!(wonder_coalition(3, 2, 7, 0x000106, 0), 4);
        // 2 reciprocates, but 1 and 2 have no alliance.
        assert_eq!(wonder_coalition(3, 0, 7, 0x010106, 0), 1);
        // 2 is eliminated.
        assert_eq!(wonder_coalition(3, 0, 3, 0x010106, 0), 3);
        assert_eq!(wonder_coalition(3, 2, 3, 0x010106, 0), 0);
        for owner in 0..3 {
            assert_eq!(wonder_coalition(3, owner, 7, 0x030506, 0), 7);
        }
    }

    #[test]
    fn both_words_cover_up_to_eight_seats_and_reject_invalid_owners() {
        for owner in [0, 7] {
            assert_eq!(wonder_coalition(8, owner, 255, 128, 1 << 24), 129);
        }
        for (count, owner, alive) in [(9, 0, 1), (2, 2, 3), (8, u32::MAX, 255), (3, 0, 9)] {
            assert_eq!(wonder_coalition(count, owner, alive, 0, 0), 0);
        }
        assert_eq!(wonder_coalition(2, 0, 3, 1, 0), 0);
    }
}
