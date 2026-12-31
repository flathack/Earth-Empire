//! Shared validation before reserving a seat. A running room always keeps its
//! existing settings, regardless of the joining client's local preferences.

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum RoomKind {
    Solo,
    Open,
    Lobby,
}

#[derive(Clone, Copy, Debug)]
pub struct Start {
    pub expansion: bool,
    pub first: u32,
    pub last: u32,
    pub world_limit: Option<u32>,
    pub speed: f64,
    pub difficulty: Option<u32>,
    pub lock_teams: bool,
    pub lock_observers: bool,
}

impl Start {
    pub fn valid(self, kind: RoomKind) -> bool {
        self.first >= 1
            && self.first <= self.last
            && self.last <= if self.expansion { 15 } else { 14 }
            && matches!(
                self.world_limit,
                None | Some(100 | 200 | 400 | 800 | 1200 | 1600)
            )
            && matches!(self.speed, 0.5 | 1. | 2.)
            && (self.speed == 1. || kind == RoomKind::Solo)
            && (self.difficulty.is_none()
                || kind != RoomKind::Open && matches!(self.difficulty, Some(1..=3)))
            && (kind == RoomKind::Lobby || !(self.lock_teams || self.lock_observers))
    }
}

// Explicit numeric codes keep unknown values distinct from defaults.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn valid_start(
    room: u32,
    profile: u32,
    stock: u32,
    first: u32,
    last: u32,
    world: u32,
    speed: f64,
    difficulty: u32,
    mode: u32,
    locks: u32,
) -> bool {
    let kind = match room {
        0 => RoomKind::Solo,
        1 => RoomKind::Open,
        2 => RoomKind::Lobby,
        _ => return false,
    };
    if profile > 1 || stock > 1 || mode > 2 || locks > 3 {
        return false;
    }
    Start {
        expansion: profile == 1,
        first,
        last,
        world_limit: (world != 0).then_some(world),
        speed,
        difficulty: (difficulty != 0).then_some(difficulty),
        lock_teams: locks & 1 != 0,
        lock_observers: locks & 2 != 0,
    }
    .valid(kind)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn morale_cap(base: u32, mode: u32) -> u32 {
    // 0 scenario, 1 standard, 2 tournament.
    base.saturating_add(if mode == 1 { 2 } else { 0 }).min(10)
}

/// Wall time only. Simulation ticks, saves and replay commands stay unchanged.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn live_interval_ms(relaxed: bool, speed: f64) -> u32 {
    let base = if relaxed { 250 } else { 100 };
    if speed == 0.5 { base * 2 } else { base }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn live_clock_preserves_whole_tick_batches() {
        for (relaxed, steps) in [(false, [5, 10, 20]), (true, [2, 4, 8])] {
            assert_eq!(
                [0.5, 1., 2.].map(|speed| {
                    let batch = if speed == 2. { 2 } else { 1 };
                    batch * 1000 / live_interval_ms(relaxed, speed)
                }),
                steps
            );
        }
    }
    #[test]
    fn epoch_pairs_are_bounded_by_profile() {
        for profile in 0..=1 {
            for first in 0..=16 {
                for last in 0..=16 {
                    assert_eq!(
                        valid_start(1, profile, 0, first, last, 0, 1., 0, 0, 0),
                        first > 0 && first <= last && last <= 14 + profile
                    );
                }
            }
        }
    }
    #[test]
    fn context_controls_speed_ai_and_locks() {
        for room in 0..=2 {
            assert_eq!(valid_start(room, 1, 1, 3, 15, 400, 0.5, 0, 1, 0), room == 0);
            assert_eq!(valid_start(room, 0, 0, 3, 14, 100, 1., 3, 2, 0), room != 1);
            assert_eq!(valid_start(room, 0, 1, 3, 14, 800, 1., 0, 2, 3), room == 2);
            assert!(!valid_start(room, 0, 0, 3, 14, 99, 1., 0, 0, 0));
            assert!(!valid_start(room, 0, 0, 3, 14, 0, f64::NAN, 0, 0, 0));
        }
        assert_eq!([0, 1, 2].map(|mode| morale_cap(2, mode)), [2, 4, 2]);
        assert_eq!([0, 1, 2].map(|mode| morale_cap(4, mode)), [4, 6, 4]);
    }
}
