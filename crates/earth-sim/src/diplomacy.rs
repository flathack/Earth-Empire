//! Directed stances, one ally bit per other seat. Being friendly never
//! authorizes a reciprocal change to the other player's row.
use crate::lobby::seat;

fn valid_row(count: u32, owner: u32, mask: u32) -> bool {
    (2..=8).contains(&count) && owner < count && mask >> count == 0 && mask & (1 << owner) == 0
}

/// Initialize from the lobby's packed team IDs. Ignore unused high nibbles.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn diplomacy_initial(count: u32, teams: u32, owner: u32) -> i32 {
    if !valid_row(count, owner, 0) {
        return -1;
    }
    let own_team = seat(teams, owner);
    let mut allies = 0;
    for target in 0..count {
        let team = seat(teams, target);
        if team >= count {
            return -1;
        }
        if target != owner && team == own_team {
            allies |= 1 << target;
        }
    }
    allies
}

/// Return the entire new row or reject the entire order. Inactive seats
/// retain their previous bit, even when they were allies before elimination.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn diplomacy_set(
    count: u32,
    active: u32,
    owner: u32,
    previous: u32,
    next: u32,
    locked: bool,
) -> i32 {
    if locked
        || !valid_row(count, owner, previous)
        || !valid_row(count, owner, next)
        || active >> count != 0
        || active & (1 << owner) == 0
        || (previous ^ next) & !active != 0
    {
        return -1;
    }
    next as i32
}

/// An attack is allowed only by the attacker's own stance. Neutral objects
/// and malformed rows never grant permission to attack.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn diplomacy_hostile(count: u32, mask: u32, owner: u32, target: u32) -> bool {
    valid_row(count, owner, mask) && target < count && target != owner && mask & (1 << target) == 0
}

/// The lowest surviving seat represents a coalition only if every survivor
/// considers every other survivor an ally. Each byte packs one directed row.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn diplomacy_conquest(count: u32, alive: u32, low: u32, high: u32) -> i32 {
    if !(2..=8).contains(&count) || alive == 0 || alive >> count != 0 {
        return -1;
    }
    let rows = u64::from(low) | (u64::from(high) << 32);
    for owner in 0..count {
        let own = 1 << owner;
        if alive & own != 0 {
            let mask = ((rows >> (8 * owner)) & 255) as u32;
            if !valid_row(count, owner, mask) || (mask | own) & alive != alive {
                return -1;
            }
        }
    }
    alive.trailing_zeros() as i32
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn initial_teams_are_mutual_but_later_stances_are_independent() {
        let a = diplomacy_initial(3, 0x200, 0) as u32;
        let b = diplomacy_initial(3, 0x200, 1) as u32;
        assert_eq!((a, b), (2, 1));
        assert_eq!(diplomacy_initial(3, 0x200, 2), 0);
        let changed = diplomacy_set(3, 7, 0, a, 4, false);
        assert_eq!(changed, 4);
        assert!(diplomacy_hostile(3, changed as u32, 0, 1));
        assert!(!diplomacy_hostile(3, b, 1, 0));
        assert!(!diplomacy_hostile(3, changed as u32, 0, 2));
        assert!(diplomacy_hostile(3, 0, 2, 0));
    }

    #[test]
    fn all_seats_and_bit_positions() {
        for count in 2..=8 {
            let active = (1 << count) - 1;
            for owner in 0..count {
                assert_eq!(diplomacy_initial(count, 0x76543210, owner), 0);
                assert_eq!(diplomacy_initial(count, 0, owner), active ^ (1 << owner));
                for mask in 0..=255 {
                    let valid = mask < (1 << count) && mask & (1 << owner) == 0;
                    let result = diplomacy_set(count, active as u32, owner, 0, mask, false);
                    assert_eq!(result, if valid { mask as i32 } else { -1 });
                    for target in 0..=count {
                        assert_eq!(
                            diplomacy_hostile(count, mask, owner, target),
                            valid && target != owner && target < count && mask & (1 << target) == 0
                        );
                    }
                }
            }
        }
    }

    #[test]
    fn no_partial_switch_when_locked_or_target_eliminated() {
        assert_eq!(diplomacy_set(3, 7, 0, 0, 6, true), -1);
        assert_eq!(diplomacy_set(3, 3, 0, 0, 6, false), -1);
        assert_eq!(diplomacy_set(3, 3, 0, 4, 2, false), -1);
        assert_eq!(diplomacy_set(3, 3, 0, 4, 6, false), 6);
        assert_eq!(diplomacy_set(3, 6, 0, 0, 2, false), -1);
    }

    #[test]
    fn coalition_needs_mutual_alliances_between_all_survivors() {
        assert_eq!(diplomacy_conquest(2, 3, 0x0002, 0), -1);
        assert_eq!(diplomacy_conquest(2, 3, 0x0102, 0), 0);
        // Seat 0 is allied with both 1 and 2, who are not allies.
        assert_eq!(diplomacy_conquest(3, 7, 0x010106, 0), -1);
        assert_eq!(diplomacy_conquest(3, 7, 0x030506, 0), 0);
        assert_eq!(diplomacy_conquest(3, 6, 0x020400, 0), 1);
        assert_eq!(diplomacy_conquest(8, 0x90, 0, 0x10000080), 4);
        assert_eq!(diplomacy_conquest(8, 0x84, 0x800000, 0x04000000), 2);
        assert_eq!(diplomacy_conquest(8, 0x80, 0, 0), 7);
        assert_eq!(diplomacy_conquest(8, 0xff, 0xf7fbfdfe, 0x7fbfdfef), 0);
    }

    #[test]
    fn empty_or_malformed_battlefields_have_no_winner() {
        assert_eq!(diplomacy_conquest(8, 0, 0, 0), -1);
        assert_eq!(diplomacy_conquest(2, 4, 0, 0), -1);
        assert_eq!(diplomacy_conquest(2, 3, 0x0103, 0), -1);
        assert_eq!(diplomacy_conquest(2, 3, 0x0106, 0), -1);
        for count in [0, 1, 9, 32, u32::MAX] {
            assert_eq!(diplomacy_conquest(count, 1, 0, 0), -1);
        }
    }

    #[test]
    fn invalid_inputs_never_allow_attacks_or_updates() {
        for count in [0, 1, 9, 32, u32::MAX] {
            assert_eq!(diplomacy_initial(count, 0, 0), -1);
            assert_eq!(diplomacy_set(count, 3, 0, 0, 2, false), -1);
            assert!(!diplomacy_hostile(count, 0, 0, 1));
        }
        for seat in [2, 8, 32, u32::MAX] {
            assert_eq!(diplomacy_initial(2, 0, seat), -1);
            assert_eq!(diplomacy_set(2, 3, seat, 0, 0, false), -1);
            assert!(!diplomacy_hostile(2, 0, seat, 0));
            assert!(!diplomacy_hostile(2, 0, 0, seat));
        }
        assert_eq!(diplomacy_initial(2, 0x20, 0), -1);
        assert_eq!(diplomacy_set(2, 7, 0, 0, 2, false), -1);
        assert_eq!(diplomacy_set(2, 3, 0, 1, 0, false), -1);
        assert_eq!(diplomacy_set(2, 3, 0, 4, 0, false), -1);
    }
}
