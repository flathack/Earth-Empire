//! Tactical decisions for a single player's view. Distances are supplied by
//! the host to preserve the same rounding and ties as the existing replays.
use crate::defence::defence_radius;

const EASY: u32 = 0;
const HARD: u32 = 2;

// Provisional 10 Hz scenario timings. Neither the manual nor the AoC readme
// specifies exact wave timings. Unknown and legacy levels default to medium.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn army_launch(level: u32) -> u32 {
    match level {
        EASY => 900,
        HARD => 300,
        _ => 600,
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn army_limit(level: u32) -> u32 {
    match level {
        EASY => 8,
        HARD => 14,
        _ => 10,
    }
}

#[derive(Clone, Copy, PartialEq, Debug)]
#[repr(u32)]
pub enum Mission {
    Hold,
    Scout,
    Advance,
    Attack,
    Defend,
    Split,
}

/// In: distance to town, order (0 idle, 1 busy, 2 attacking), unused.
/// Out: distance, group (0 stay, 1 main, 2 field), original zero-based index.
/// Sorting is stable. A tie must never reverse the lead unit of either group.
pub fn deploy(
    level: u32,
    tick: u32,
    town: bool,
    nearby: u32,
    visible: u32,
    units: &mut [[f64; 3]],
) -> Mission {
    for (i, row) in units.iter_mut().enumerate() {
        row[2] = i as f64;
    }
    let easy = town && level == EASY;
    if easy && nearby > 0 {
        for row in units {
            row[1] = 1.;
        }
        return Mission::Defend;
    }
    let launch = army_launch(level);
    let wave = if visible > 0 { 30 } else { 100 };
    if town
        && ((visible == 0 && tick < launch)
            || (easy && (tick < launch || !tick.is_multiple_of(wave))))
    {
        for row in units {
            row[1] = 0.;
        }
        return Mission::Hold;
    }
    if town && level == HARD && units.len() >= 4 && nearby > 0 && nearby < visible {
        let guards = (units.len() / 2).min(nearby as usize + 1);
        units.sort_by(|a, b| a[0].total_cmp(&b[0]));
        for (i, row) in units.iter_mut().enumerate() {
            row[1] = if i < guards { 1. } else { 2. };
        }
        return Mission::Split;
    }
    let guard = if easy && units.len() > 2 {
        units
            .iter()
            .enumerate()
            .min_by(|a, b| a.1[0].total_cmp(&b.1[0]))
            .map(|(i, _)| i)
    } else {
        None
    };
    for (i, row) in units.iter_mut().enumerate() {
        let ready = if visible == 0 {
            row[1] == 0.
        } else {
            !easy || row[1] != 2.
        };
        row[1] = if ready && guard != Some(i) { 1. } else { 0. };
    }
    if visible > 0 {
        Mission::Attack
    } else if level == HARD {
        Mission::Advance
    } else {
        Mission::Scout
    }
}

// Alphabetical type IDs shared with src/deployment.js. Unclassified
// structures are last, along with farms.
fn priority(kind: u32) -> u32 {
    match kind {
        10 | 11 | 14 => 0,             // priest, prophet, soldier
        19 => 1,                       // villager
        1 | 2 | 3 | 13 | 15 | 16 => 2, // archery, barracks, boat, siege, stable, temple
        4 | 5 | 8 | 9 | 17 => 3,       // capital, dock, hospital, house, town
        7 | 12 | 18 => 4,              // granary, settlement, university
        _ => 5,
    }
}

/// Each row contains type ID and distance to the group's leader. Keep the
/// first equally close target, including when several entities overlap.
pub fn target(contacts: &[[f64; 3]]) -> Option<usize> {
    contacts
        .iter()
        .enumerate()
        .min_by(|(_, a), (_, b)| {
            priority(a[0] as u32)
                .cmp(&priority(b[0] as u32))
                .then_with(|| a[1].total_cmp(&b[1]))
        })
        .map(|(i, _)| i)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn near_town(distance: f64) -> bool {
    distance <= defence_radius()
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::RefCell;
    thread_local! {
        static ROWS: RefCell<Vec<[f64;3]>> = const {RefCell::new(Vec::new())};
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn deployment_buffer(count: u32) -> *mut f64 {
        ROWS.with_borrow_mut(|rows| {
            rows.resize(count as usize, [0.; 3]);
            rows.as_mut_ptr().cast()
        })
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn army_deploy(
        level: u32,
        tick: u32,
        town: bool,
        nearby: u32,
        visible: u32,
    ) -> u32 {
        ROWS.with_borrow_mut(|rows| deploy(level, tick, town, nearby, visible, rows) as u32)
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn army_target() -> i32 {
        ROWS.with_borrow(|rows| target(rows).map_or(-1, |i| i as i32))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn guard_is_stable_and_attacks_are_not_interrupted_until_a_raid() {
        let original = [[3., 0., 0.], [1., 0., 0.], [1., 0., 0.], [4., 2., 0.]];
        for (tick, near, visible, mission, groups) in [
            (899, 0, 0, Mission::Hold, [0., 0., 0., 0.]),
            (900, 0, 0, Mission::Scout, [1., 0., 1., 0.]),
            (910, 0, 1, Mission::Hold, [0., 0., 0., 0.]),
            (930, 0, 1, Mission::Attack, [1., 0., 1., 0.]),
            (1, 1, 2, Mission::Defend, [1., 1., 1., 1.]),
        ] {
            let mut rows = original;
            assert_eq!(deploy(EASY, tick, true, near, visible, &mut rows), mission);
            assert_eq!(rows.map(|r| r[1]), groups);
        }
    }

    #[test]
    fn closest_defenders_split_only_on_two_fronts() {
        let mut rows = [
            [5., 0., 0.],
            [4., 0., 0.],
            [4., 2., 0.],
            [2., 1., 0.],
            [7., 0., 0.],
        ];
        assert_eq!(deploy(HARD, 0, true, 1, 1, &mut rows), Mission::Attack);
        assert_eq!(deploy(HARD, 0, true, 1, 2, &mut rows), Mission::Split);
        assert_eq!(rows.map(|r| r[2]), [3., 1., 2., 0., 4.]);
        assert_eq!(rows.map(|r| r[1]), [1., 1., 2., 2., 2.]);
        assert!(near_town(17.));
        assert!(!near_town(17.001));
    }

    #[test]
    fn leader_prefers_combatants_before_distance() {
        assert_eq!(target(&[]), None);
        assert_eq!(
            target(&[[19., 1., 0.], [14., 7., 0.], [10., 6., 0.], [11., 6., 0.]]),
            Some(2)
        );
        assert_eq!(
            target(&[[0., 1., 0.], [7., 2., 0.], [8., 3., 0.], [13., 4., 0.]]),
            Some(3)
        );
    }

    #[test]
    fn lost_base_releases_idle_survivors_before_launch() {
        for level in [EASY, 1, HARD] {
            let mut rows = [[0., 0., 0.], [0., 1., 0.]];
            let mission = deploy(level, 0, false, 0, 0, &mut rows);
            assert_eq!(
                mission,
                if level == HARD {
                    Mission::Advance
                } else {
                    Mission::Scout
                }
            );
            assert_eq!(rows.map(|r| r[1]), [1., 0.]);
        }
    }
}
