//! Lobby policy shared by native hosts and the authoritative WASM adapter.
//! Seat 0 owns the room even while disconnected or observing. Neither the
//! actor nor the connected/ready masks originate in a player's command.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u32)]
pub enum Role {
    Open,
    Closed,
    Computer,
    Human,
    Observer,
}
use Role::*;

impl Role {
    pub(crate) fn decode(value: u32) -> Option<Self> {
        [Open, Closed, Computer, Human, Observer]
            .get(value as usize)
            .copied()
    }
    fn participant(self) -> bool {
        matches!(self, Human | Observer)
    }
}

/// Only live human connections may supply external gameplay orders.
/// Computer decisions are generated internally by the simulation host.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn lobby_controls(role: u32, resigned: bool) -> bool {
    !resigned && Role::decode(role) == Some(Human)
}

// Each u32 contains up to eight nibbles, least significant seat first.
pub(crate) fn seat(word: u32, index: u32) -> u32 {
    (word >> (4 * index)) & 15
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn lobby_join(count: u32, roles: u32, observe: bool, locked: bool) -> i32 {
    if !(2..=8).contains(&count) || (observe && locked) {
        return -1;
    }
    (0..count)
        .find(|&i| seat(roles, i) == Open as u32)
        .map_or(-1, |i| i as i32)
}

/// Host replacements require confirmation even when the previous client
/// has disconnected. A participant can only change their own observer flag.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn lobby_change(
    count: u32,
    roles: u32,
    actor: u32,
    target: u32,
    next: u32,
    ready: bool,
    confirm: bool,
    locked: bool,
) -> bool {
    if !(2..=8).contains(&count)
        || actor >= count
        || target >= count
        || ready
        || !Role::decode(seat(roles, actor)).is_some_and(Role::participant)
    {
        return false;
    }
    let Some(previous) = Role::decode(seat(roles, target)) else {
        return false;
    };
    match Role::decode(next) {
        Some(Observer | Human) => actor == target && !locked,
        Some(Open | Closed | Computer) => {
            actor == 0 && target != 0 && (!previous.participant() || confirm)
        }
        None => false,
    }
}

/// A human can change their own team. Only the host can move computers.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn lobby_team(
    count: u32,
    roles: u32,
    actor: u32,
    target: u32,
    team: u32,
    ready: bool,
    locked: bool,
) -> bool {
    if !(2..=8).contains(&count)
        || actor >= count
        || target >= count
        || team >= count
        || ready
        || locked
    {
        return false;
    }
    let member = Role::decode(seat(roles, actor));
    if actor == target {
        return member == Some(Human);
    }
    actor == 0
        && member.is_some_and(Role::participant)
        && Role::decode(seat(roles, target)) == Some(Computer)
}

/// 0 accepted, 1 incomplete roster, 2 no opposition, 3 no authority or
/// missing live votes. Computers count as armies but never as voters.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn lobby_start(
    count: u32,
    roles: u32,
    teams: u32,
    actor: u32,
    ready: u32,
    online: u32,
) -> u32 {
    if actor != 0
        || !(2..=8).contains(&count)
        || !Role::decode(seat(roles, 0)).is_some_and(Role::participant)
    {
        return 3;
    }
    let mut voters = 0u32;
    let mut sides = 0u32;
    for i in 0..count {
        let Some(role) = Role::decode(seat(roles, i)) else {
            return 1;
        };
        if role == Open || seat(teams, i) >= count {
            return 1;
        }
        if role.participant() {
            voters |= 1 << i
        }
        if matches!(role, Human | Computer) {
            sides |= 1 << seat(teams, i)
        }
    }
    if voters.count_ones() < 2 {
        1
    } else if sides.count_ones() < 2 {
        2
    } else if ready & online & voters != voters {
        3
    } else {
        0
    }
}

/// A private selection never overrides the boundary between spectators
/// and active players. Resigned players join the spectator channel.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn match_audience(count: u32, sender: u32, spectators: u32, chosen: u32) -> u32 {
    if !(2..=8).contains(&count) || sender >= count {
        return 0;
    }
    let own = 1 << sender;
    let audience = if spectators & own != 0 {
        spectators
    } else {
        (chosen | own) & !spectators
    };
    audience & ((1 << count) - 1)
}

/// A flare is an ephemeral team message. The host derives live human seats
/// and packed team numbers from the match, never from the message.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn flare_audience(count: u32, sender: u32, teams: u32, live: u32) -> u32 {
    if !(2..=8).contains(&count) || sender >= count || live & (1 << sender) == 0 {
        return 0;
    }
    let team = |seat: u32| (teams >> (seat * 4)) & 15;
    let own = team(sender);
    if own >= count {
        return 0;
    }
    let mut recipients = 0u32;
    for seat in 0..count {
        if team(seat) == own {
            recipients |= live & (1 << seat);
        }
    }
    if recipients.count_ones() > 1 {
        recipients
    } else {
        0
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn flare_allowed(x: f64, z: f64, width: f64, elapsed: u32) -> bool {
    width.is_finite()
        && width > 0.
        && x.abs() <= width / 2.
        && z.abs() <= width / 2.
        && elapsed >= 20
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn flares_require_a_second_live_ally_and_stay_inside_the_world() {
        for live in 0..=255 {
            for sender in 0..8 {
                let team = if sender % 2 == 0 { 0x55 } else { 0xaa };
                let active: u32 = team & live;
                let expected = if active.count_ones() > 1 && active & (1 << sender) != 0 {
                    active
                } else {
                    0
                };
                assert_eq!(flare_audience(8, sender, 0x10101010, live), expected);
            }
        }
        assert_eq!(flare_audience(3, 3, 0, 255), 0);
        assert_eq!(flare_audience(3, 0, 0xfff, 255), 0);
        assert_eq!(flare_audience(3, 1, 0, 255), 7);
        assert!(flare_allowed(-224., 224., 448., 20));
        assert!(!flare_allowed(-224.01, 0., 448., 20));
        assert!(!flare_allowed(0., 0., 100., 19));
        assert!(!flare_allowed(f64::NAN, 0., 100., 20));
        assert!(!flare_allowed(0., f64::INFINITY, 100., 20));
    }

    #[test]
    fn observer_host_keeps_authority_but_cannot_replace_itself() {
        let roles = 0x034;
        assert_eq!(lobby_join(3, roles, true, true), -1);
        assert_eq!(lobby_join(3, roles, true, false), 2);
        for actor in 0..=3 {
            for target in 0..=3 {
                for confirm in [false, true] {
                    assert_eq!(
                        lobby_change(3, roles, actor, target, 2, false, confirm, false),
                        actor == 0 && (target == 2 || target == 1 && confirm)
                    );
                }
            }
        }
        assert!(!lobby_change(3, roles, 0, 1, 0, true, true, false));
        assert!(!lobby_change(3, roles, 1, 1, 4, false, false, true));
        assert!(lobby_change(3, roles, 1, 1, 4, false, false, false));
    }
    #[test]
    fn team_changes_require_an_unlocked_unready_participant() {
        let roles = 0x1234;
        assert!(lobby_team(4, roles, 0, 2, 0, false, false));
        assert!(lobby_team(4, roles, 1, 1, 3, false, false));
        for (actor, target) in [(0, 0), (0, 1), (1, 2), (2, 2), (3, 3), (4, 1)] {
            assert!(!lobby_team(4, roles, actor, target, 1, false, false));
        }
        assert!(!lobby_team(4, roles, 0, 2, 4, false, false));
        assert!(!lobby_team(4, roles, 0, 2, 1, true, false));
        assert!(!lobby_team(4, roles, 1, 1, 0, false, true));
    }
    #[test]
    fn start_requires_two_live_participants_and_opposing_armies() {
        let roles = 0x1234;
        assert_eq!(lobby_start(4, roles, 0x3210, 0, 3, 3), 0);
        assert_eq!(lobby_start(4, roles, 0x3210, 1, 3, 3), 3);
        assert_eq!(lobby_start(4, roles, 0x3210, 0, 3, 2), 3);
        assert_eq!(lobby_start(4, roles, 0x3210, 0, 1, 3), 3);
        assert_eq!(lobby_start(4, roles, 0x3110, 0, 3, 3), 2);
        assert_eq!(lobby_start(4, 0x1224, 0x3210, 0, 3, 3), 1);
        assert_eq!(lobby_start(4, 0x234, 0x3210, 0, 3, 3), 1);
    }
    #[test]
    fn every_eight_seat_audience_is_isolated() {
        for spectators in 0..256 {
            for sender in 0..8 {
                for chosen in [0, 1, 127, 128, u32::MAX] {
                    let audience = match_audience(8, sender, spectators, chosen);
                    assert_ne!(audience & (1 << sender), 0);
                    if spectators & (1 << sender) != 0 {
                        assert_eq!(audience, spectators)
                    } else {
                        assert_eq!(audience & spectators, 0)
                    }
                }
            }
        }
    }
}
