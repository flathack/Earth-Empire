//! Authoritative unit stance reaction, automatic post, and save-validation rules
//! shared by native Rust and the WASM host (#141).
use super::{AGGRESSIVE, GUARD, SCOUT, STAND, behaviour_valid};

pub const RETALIATE: u32 = 0;

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Reaction {
    None = 0,
    Retreat = 1,
    CounterAttack = 2,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum PostMode {
    None = 0,
    Engage = 1,
    Guard = 2,
}

/// Determine how an attacked unit reacts:
/// - `0`: no reaction
/// - `1`: scout retreats from a visible hostile source
/// - `2`: idle default-stance soldier counter-attacks a damageable source
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
#[allow(clippy::too_many_arguments)]
pub extern "C" fn retaliate_decision(
    source_alive: bool,
    source_concealed: bool,
    target_alive: bool,
    target_soldier: bool,
    target_idle: bool,
    mode: u32,
    hostile: bool,
    can_damage: bool,
) -> u32 {
    if !source_alive || source_concealed || !target_alive || !target_soldier || !target_idle {
        return Reaction::None as u32;
    }
    match mode {
        RETALIATE if can_damage => Reaction::CounterAttack as u32,
        SCOUT if hostile => Reaction::Retreat as u32,
        _ => Reaction::None as u32,
    }
}

/// Determine the automatic stance post created for an idle unit:
/// - `0`: none (`retaliate`, `scout`, already busy, or siege tower)
/// - `1`: engage in place (`stand`, `aggressive`)
/// - `2`: guard post (`guard`)
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn automatic_post_mode(has_order: bool, mode: u32, is_tower: bool) -> u32 {
    if has_order || is_tower {
        return PostMode::None as u32;
    }
    match mode {
        STAND | AGGRESSIVE => PostMode::Engage as u32,
        GUARD => PostMode::Guard as u32,
        _ => PostMode::None as u32,
    }
}

/// Validate a saved unit's stance and automatic-order metadata without mutating
/// legacy saves (`movement < 8`) or promoting unversioned fields.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
#[allow(clippy::too_many_arguments)]
pub extern "C" fn behaviour_record_valid(
    movement_version: u32,
    is_soldier: bool,
    has_behaviour: bool,
    mode: u32,
    has_automatic: bool,
    automatic_true: bool,
    is_move: bool,
    finite_coords: bool,
    guard_flag: bool,
    engage_flag: bool,
) -> bool {
    if !has_behaviour {
        return !has_automatic;
    }
    if !is_soldier || !behaviour_valid(movement_version, mode) || mode == RETALIATE {
        return false;
    }
    if !has_automatic {
        return true;
    }
    automatic_true
        && is_move
        && finite_coords
        && guard_flag == (mode == GUARD)
        && engage_flag == (mode != SCOUT)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn retaliate_matrix_covers_every_stance_and_visibility_flag() {
        for source_alive in [false, true] {
            for concealed in [false, true] {
                for target_alive in [false, true] {
                    for soldier in [false, true] {
                        for idle in [false, true] {
                            for mode in 0..=5 {
                                for hostile in [false, true] {
                                    for can_damage in [false, true] {
                                        let actual = retaliate_decision(
                                            source_alive,
                                            concealed,
                                            target_alive,
                                            soldier,
                                            idle,
                                            mode,
                                            hostile,
                                            can_damage,
                                        );
                                        let eligible = source_alive
                                            && !concealed
                                            && target_alive
                                            && soldier
                                            && idle;
                                        let expected = if !eligible {
                                            0
                                        } else if mode == RETALIATE && can_damage {
                                            2
                                        } else if mode == SCOUT && hostile {
                                            1
                                        } else {
                                            0
                                        };
                                        assert_eq!(actual, expected);
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    #[test]
    fn automatic_post_matches_every_stance_and_tower_exclusion() {
        for has_order in [false, true] {
            for is_tower in [false, true] {
                for mode in 0..=6 {
                    let expected = if has_order || is_tower {
                        0
                    } else if mode == STAND || mode == AGGRESSIVE {
                        1
                    } else if mode == GUARD {
                        2
                    } else {
                        0
                    };
                    assert_eq!(automatic_post_mode(has_order, mode, is_tower), expected);
                }
            }
        }
    }

    #[test]
    fn save_validation_rejects_mixed_or_legacy_behaviour_records() {
        // Legacy save without behaviour field cannot carry an automatic order.
        assert!(behaviour_record_valid(
            7, false, false, 0, false, false, false, false, false, false
        ));
        assert!(!behaviour_record_valid(
            8, true, false, 0, true, true, true, true, false, true
        ));
        // Explicit retaliate must not be stored as behaviour field.
        assert!(!behaviour_record_valid(
            8, true, true, RETALIATE, false, false, false, false, false, false
        ));
        // Movement 7 cannot hold movement-8 stances.
        assert!(!behaviour_record_valid(
            7, true, true, GUARD, false, false, false, false, false, false
        ));
        // Non-soldier cannot hold a stance.
        assert!(!behaviour_record_valid(
            8, false, true, STAND, false, false, false, false, false, false
        ));
        // Valid idle and automatic orders for each non-default stance.
        for (mode, guard, engage) in [
            (SCOUT, false, false),
            (STAND, false, true),
            (GUARD, true, true),
            (AGGRESSIVE, false, true),
        ] {
            assert!(behaviour_record_valid(
                8, true, true, mode, false, false, false, false, false, false
            ));
            assert!(behaviour_record_valid(
                8, true, true, mode, true, true, true, true, guard, engage
            ));
            assert!(!behaviour_record_valid(
                8, true, true, mode, true, false, true, true, guard, engage
            ));
            assert!(!behaviour_record_valid(
                8, true, true, mode, true, true, false, true, guard, engage
            ));
            assert!(!behaviour_record_valid(
                8, true, true, mode, true, true, true, false, guard, engage
            ));
            assert!(!behaviour_record_valid(
                8, true, true, mode, true, true, true, true, !guard, engage
            ));
            assert!(!behaviour_record_valid(
                8, true, true, mode, true, true, true, true, guard, !engage
            ));
        }
    }
}
