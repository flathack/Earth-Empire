//! Shared validation before reserving a seat. A running room always keeps its
//! existing settings, regardless of the joining client's local preferences.
use earth_protocol::map_shape::{self, MapKind, MapShape};

/// Food, wood, stone, gold, iron in the two free-play presets.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn starting_stock(deathmatch: bool, resource: u32) -> u32 {
    let stock = if deathmatch {
        [15000, 15000, 5000, 10000, 10000]
    } else {
        [1200, 550, 200, 500, 650]
    };
    stock.get(resource as usize).copied().unwrap_or_default()
}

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

pub fn valid_world_limit(limit: u32) -> bool {
    matches!(limit, 100 | 200 | 400 | 800 | 1200 | 1600)
}

impl Start {
    pub fn valid(self, kind: RoomKind) -> bool {
        self.first >= 1
            && self.first <= self.last
            && self.last <= if self.expansion { 15 } else { 14 }
            && self.world_limit.is_none_or(valid_world_limit)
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

/// Metres per movement step. Only new games on the 500 ms clock opt in.
/// Revision 1 doubles the original step. Revision 2 adds another 12.5%.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn foot_step(base: f64, pace: u32) -> f64 {
    match pace {
        1 => 2. * base,
        2 => 2.25 * base,
        3 => 2.7 * base,
        _ => base,
    }
}

/// Wall time only. Simulation ticks, saves and replay commands stay unchanged.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn live_interval_ms(relaxed: bool, speed: f64) -> u32 {
    clock_interval_ms(if relaxed { 1 } else { 0 }, speed)
}

/// Whether an accepted order may run the next step at once (#643). The time
/// still missing until the regular step is borrowed, never more than two
/// intervals.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn early_step(until_ms: f64, interval_ms: f64, debt_ms: f64) -> bool {
    interval_ms > 100. && until_ms > 0. && debt_ms + until_ms <= 2. * interval_ms
}

/// Smallest distance of two steps, so that motion stays smooth.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn step_distance() -> f64 {
    120.
}

/// Following steps wait a little longer until the borrowed time is paid back.
/// The mean pace of a match stays the same.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn step_repayment(interval_ms: f64, debt_ms: f64) -> f64 {
    debt_ms.clamp(0., interval_ms / 4.)
}

/// The source tables advance 500 time units per simulation step. Mode 2
/// restores that duration without rounding production or changing replays.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn clock_interval_ms(mode: u32, speed: f64) -> u32 {
    let base = match mode {
        1 => 250,
        2 => 500,
        _ => 100,
    };
    if speed == 0.5 { base * 2 } else { base }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn map_shape_version() -> u32 {
    map_shape::VERSION
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn map_shape_playable(shape: u32) -> bool {
    MapShape::decode(shape).is_some_and(MapShape::playable)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn valid_map_shape(shape: u32, map_kind: u32, playable_only: bool) -> bool {
    match (MapShape::decode(shape), MapKind::decode(map_kind)) {
        (Some(shape), Some(kind)) => shape.allowed_for(kind, playable_only),
        _ => false,
    }
}

/// Missing legacy map shapes resolve to Rectangle (0). Invalid codes return -1.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn resolve_map_shape(present: bool, shape: u32) -> i32 {
    MapShape::from_optional(present.then_some(shape)).map_or(-1, |resolved| resolved as i32)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn live_clock_preserves_whole_tick_batches() {
        assert_eq!(
            [0.5, 1., 2.]
                .map(|speed| clock_interval_ms(2, speed) / if speed == 2. { 2 } else { 1 }),
            [1000, 500, 250]
        );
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

    #[test]
    fn map_shape_validation_preserves_legacy_defaults_and_gates_unplayable_globe() {
        assert_eq!(map_shape_version(), 1);
        assert!(map_shape_playable(0));
        assert!(!map_shape_playable(1));
        assert!(!map_shape_playable(2));
        assert_eq!(resolve_map_shape(false, 99), 0);
        assert_eq!(resolve_map_shape(true, 0), 0);
        assert_eq!(resolve_map_shape(true, 1), 1);
        assert_eq!(resolve_map_shape(true, 2), -1);

        for kind in 0..=2 {
            assert!(valid_map_shape(0, kind, true));
            assert!(valid_map_shape(0, kind, false));
            assert!(!valid_map_shape(1, kind, true));
            assert_eq!(valid_map_shape(1, kind, false), kind == 2);
            assert!(!valid_map_shape(2, kind, false));
        }
        assert!(!valid_map_shape(0, 3, false));
    }
}
