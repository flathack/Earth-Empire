//! Recompute the field after each departure, even within a single tick.
use super::{conquest, sustains_side};
use crate::{
    ballistics::volley_draw,
    diplomacy::diplomacy_conquest,
    lobby::{Role, seat},
};

/// Internal orders include AI decisions. The network separately requires Human.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn command_seats(count: u32, roles: u32, resigned: u32) -> u32 {
    if !(1..=8).contains(&count) {
        return 0;
    }
    let mut mask = 0;
    for i in 0..count {
        if matches!(
            Role::decode(seat(roles, i)),
            Some(Role::Human | Role::Computer)
        ) {
            mask |= 1 << i;
        }
    }
    mask & !resigned
}

/// A loaded transport keeps its side in play even if the empty hull cannot.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn contender_bit(
    eligible: u32,
    owner: u32,
    hp: f64,
    object: u32,
    blueprint: bool,
    loaded: bool,
) -> u32 {
    if owner < 8 && hp > 0. && (loaded || sustains_side(object, blueprint)) {
        eligible & (1 << owner)
    } else {
        0
    }
}

/// Fixed teams use four bits per seat in low. Diplomatic games use a
/// directed byte per seat in low/high and require both parties to agree.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn can_resign(alive: u32, owner: u32, diplomacy: bool, low: u32, high: u32) -> bool {
    if owner >= 8 || alive > 255 || alive & (1 << owner) == 0 {
        return false;
    }
    let rows = u64::from(low) | (u64::from(high) << 32);
    let allied = |a: u32, b: u32| rows & (1u64 << (a * 8 + b)) != 0;
    (0..8).any(|other| {
        other != owner
            && alive & (1 << other) != 0
            && if diplomacy {
                !allied(owner, other) || !allied(other, owner)
            } else {
                seat(low, owner) != seat(low, other)
            }
    })
}

/// -2 continues to wonder scoring, -1 is a draw, otherwise the winning seat.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn field_result(
    count: u32,
    alive: u32,
    fallen: u32,
    diplomacy: bool,
    low: u32,
    high: u32,
) -> i32 {
    if !(2..=8).contains(&count) || alive >> count != 0 {
        return -2;
    }
    if volley_draw(alive, fallen) {
        return -1;
    }
    let winner = if diplomacy {
        diplomacy_conquest(count, alive, low, high)
    } else {
        conquest(count, low, alive)
    };
    if winner < 0 { -2 } else { winner }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_occupied_playing_seats_can_survive() {
        let seats = command_seats(8, 0x32430132, 0x40);
        assert_eq!(seats, 0x93);
        assert_eq!(contender_bit(seats, 7, 1., 108, false, true), 128);
        assert_eq!(contender_bit(seats, 7, 1., 108, false, false), 0);
        assert_eq!(contender_bit(seats, 4, 0., 0, false, true), 0);
        assert_eq!(contender_bit(seats, 1, 1., 0, true, false), 0);
        assert_eq!(contender_bit(seats, 6, 1., 0, false, false), 0);
        assert_eq!(contender_bit(seats, u32::MAX, 1., 0, false, false), 0);
    }
    #[test]
    fn departures_consider_reciprocal_stances_across_both_words() {
        assert!(can_resign(129, 7, true, 128, 0));
        assert!(can_resign(129, 0, true, 0, 1 << 24));
        assert!(!can_resign(129, 7, true, 128, 1 << 24));
        assert!(!can_resign(1, 0, true, 0, 0));
        assert!(!can_resign(1, 7, true, 0, 0));
        assert!(can_resign(7, 2, false, 0x100, 0));
        assert!(!can_resign(3, 1, false, 0x100, 0));
    }
    #[test]
    fn draw_and_unresolved_field_are_distinct() {
        assert_eq!(field_result(2, 0, 3, false, 0x10, 0), -1);
        assert_eq!(field_result(2, 0, 1, false, 0x10, 0), -2);
        assert_eq!(field_result(2, 3, 0, false, 0x10, 0), -2);
        assert_eq!(field_result(2, 3, 0, false, 0, 0), 0);
        assert_eq!(field_result(8, 129, 0, true, 128, 1 << 24), 0);
    }
}
