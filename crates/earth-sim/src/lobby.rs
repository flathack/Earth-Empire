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

/// At least two distinct teams among active armies (`Human` or `Computer`).
/// Rejects invalid counts, unknown roles, or out-of-range team numbers.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn lobby_opposing(count: u32, roles: u32, teams: u32) -> bool {
    if !(2..=8).contains(&count) {
        return false;
    }
    let mut sides = 0u32;
    for i in 0..count {
        let Some(role) = Role::decode(seat(roles, i)) else {
            return false;
        };
        if matches!(role, Human | Computer) {
            let team = seat(teams, i);
            if team >= count {
                return false;
            }
            sides |= 1 << team;
        }
    }
    sides.count_ones() >= 2
}

/// 0 accepted, 1 missing civilization choice, 2 no opposing teams once filled, 3 invalid request.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn lobby_ready(
    count: u32,
    roles: u32,
    teams: u32,
    actor: u32,
    ready: bool,
    has_choices: bool,
    missing_choices: u32,
) -> u32 {
    if !(2..=8).contains(&count) || actor >= count {
        return 3;
    }
    if !ready {
        return 0;
    }
    let mut has_open = false;
    for i in 0..count {
        let Some(role) = Role::decode(seat(roles, i)) else {
            return 3;
        };
        if role == Open {
            has_open = true;
        }
        if has_choices
            && (missing_choices & (1 << i)) != 0
            && ((role == Human && i == actor) || (role == Computer && actor == 0))
        {
            return 1;
        }
    }
    if !has_open && !lobby_opposing(count, roles, teams) {
        return 2;
    }
    0
}

/// Resolve and validate chat phase, channel and recipient rules.
/// `flags`: bit 0 waiting, bit 1 lobby-chat message, bit 2 match finished,
/// bit 3 solo match, bit 4 observing/resigned sender, bit 5 match has teams.
/// `channel`: 0 omitted, 1 allies, 2 enemies, 3 all, 4 custom, 5+ unknown.
/// `recipients`: 0 omitted, 1 valid list, 2 invalid list.
/// Returns -1 if rejected, 0 for lobby/spectator chat, or 1..=4 for resolved channel.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn lobby_chat_channel(flags: u32, channel: u32, recipients: u32) -> i32 {
    let waiting = flags & 1 != 0;
    let is_lobby_chat = flags & 2 != 0;
    let finished = flags & 4 != 0;
    let solo = flags & 8 != 0;
    let observing = flags & 16 != 0;
    let has_teams = flags & 32 != 0;
    if waiting != is_lobby_chat || finished || solo {
        return -1;
    }
    if waiting || observing {
        return if channel == 0 && recipients == 0 {
            0
        } else {
            -1
        };
    }
    let resolved = if channel == 0 {
        if has_teams { 1 } else { 3 }
    } else {
        channel
    };
    match resolved {
        1..=3 if recipients == 0 => resolved as i32,
        4 if recipients == 1 => 4,
        _ => -1,
    }
}

/// Validate a saved room roster for both solo and multiplayer saves.
/// `flags`: bit 0 waiting lobby, bit 1 solo, bit 2 valid teams array present,
/// bit 3 seat 1 holds the literal `'computer'` sentinel.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn lobby_roster_valid(
    flags: u32,
    count: u32,
    roles: u32,
    teams: u32,
    key_mask: u32,
    null_mask: u32,
) -> bool {
    let waiting = flags & 1 != 0;
    let solo = flags & 2 != 0;
    let has_teams = flags & 4 != 0;
    let computer_seat1 = flags & 8 != 0;
    if solo {
        return !waiting
            && count == 2
            && key_mask & 1 != 0
            && computer_seat1
            && Role::decode(seat(roles, 0)) == Some(Human)
            && Role::decode(seat(roles, 1)) == Some(Computer);
    }
    if !(2..=8).contains(&count) || !Role::decode(seat(roles, 0)).is_some_and(Role::participant) {
        return false;
    }
    let mut participants = 0u32;
    for i in 0..count {
        let Some(role) = Role::decode(seat(roles, i)) else {
            return false;
        };
        let bit = 1 << i;
        if role.participant() {
            if key_mask & bit == 0 {
                return false;
            }
            participants += 1;
        } else if null_mask & bit == 0 || (role == Open && !waiting) {
            return false;
        }
    }
    waiting || (has_teams && participants >= 2 && lobby_opposing(count, roles, teams))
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
    fn opposing_ready_chat_and_roster_policies_are_exhaustive() {
        // Opposing teams across roles and invalid values.
        assert!(lobby_opposing(2, 0x33, 0x10));
        assert!(!lobby_opposing(2, 0x33, 0x00));
        assert!(lobby_opposing(3, 0x423, 0x010));
        assert!(!lobby_opposing(3, 0x443, 0x210));
        assert!(!lobby_opposing(2, 0xf3, 0x10));
        assert!(!lobby_opposing(2, 0x33, 0x20));
        assert!(!lobby_opposing(1, 0x3, 0x0));

        // Ready checks: civilization requirements and opposing teams when full.
        assert_eq!(lobby_ready(2, 0x33, 0x10, 0, false, true, 0b11), 0);
        assert_eq!(lobby_ready(2, 0x33, 0x10, 0, true, true, 0b01), 1);
        assert_eq!(lobby_ready(2, 0x33, 0x10, 0, true, true, 0b10), 0);
        assert_eq!(lobby_ready(2, 0x23, 0x10, 0, true, true, 0b10), 1);
        assert_eq!(lobby_ready(3, 0x233, 0x210, 1, true, true, 0b100), 0);
        assert_eq!(lobby_ready(2, 0x33, 0x00, 0, true, false, 0), 2);
        assert_eq!(lobby_ready(3, 0x033, 0x000, 0, true, false, 0), 0);
        assert_eq!(lobby_ready(2, 0x33, 0x10, 2, true, false, 0), 3);

        // Chat channel resolution across all 64 flag combinations x 6 channels x 3 recipient states.
        for flags in 0..64u32 {
            let waiting = flags & 1 != 0;
            let is_lobby = flags & 2 != 0;
            let finished = flags & 4 != 0;
            let solo = flags & 8 != 0;
            let observing = flags & 16 != 0;
            let has_teams = flags & 32 != 0;
            for channel in 0..=5u32 {
                for recipients in 0..=2u32 {
                    let expected = if waiting != is_lobby || finished || solo {
                        -1
                    } else if waiting || observing {
                        if channel == 0 && recipients == 0 {
                            0
                        } else {
                            -1
                        }
                    } else {
                        let resolved = if channel == 0 {
                            if has_teams { 1 } else { 3 }
                        } else {
                            channel
                        };
                        match resolved {
                            1..=3 if recipients == 0 => resolved as i32,
                            4 if recipients == 1 => 4,
                            _ => -1,
                        }
                    };
                    assert_eq!(lobby_chat_channel(flags, channel, recipients), expected);
                }
            }
        }

        // Saved roster validation for solo, waiting, and active multiplayer.
        assert!(lobby_roster_valid(0b1010, 2, 0x23, 0, 0b01, 0));
        assert!(!lobby_roster_valid(0b1010, 2, 0x23, 0, 0b10, 0b01));
        assert!(!lobby_roster_valid(0b1010, 2, 0x23, 0, 0b10, 0));
        assert!(!lobby_roster_valid(0b0010, 2, 0x23, 0, 0b01, 0));
        assert!(!lobby_roster_valid(0b1011, 2, 0x23, 0, 0b01, 0));
        assert!(lobby_roster_valid(0b0001, 3, 0x023, 0, 0b001, 0b110));
        assert!(!lobby_roster_valid(0b0001, 3, 0x023, 0, 0b001, 0b010));
        assert!(!lobby_roster_valid(0b0100, 3, 0x033, 0x210, 0b011, 0b100));
        assert!(lobby_roster_valid(0b0100, 3, 0x133, 0x210, 0b011, 0b100));
        assert!(!lobby_roster_valid(0b0100, 3, 0x133, 0x000, 0b011, 0b100));
        assert!(!lobby_roster_valid(0b0100, 2, 0x23, 0x10, 0b01, 0b10));
        assert!(!lobby_roster_valid(0b0000, 2, 0x33, 0x10, 0b11, 0));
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
