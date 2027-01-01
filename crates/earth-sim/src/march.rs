//! Movement 7. A patrol repeats its two endpoints until another waypoint
//! is queued. A guard may intercept a visible hostile near its post.
//! All distances used for target selection are squared world distances.
pub mod directed;
pub mod engagement;
pub mod formation;
pub mod orders;
pub mod reaction;
pub mod routing;
pub mod steering;

/// Assign a rank or reject the target. Strict comparison at the caller
/// keeps the first entity on equal distances. Ordinary attack-move and
/// patrol only fight in weapon range, without chasing contacts.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn march_rank(guard: bool, distance: f64, home: f64, reach: f64) -> f64 {
    let allowed = if guard {
        home <= 12. * 12.
    } else {
        distance <= reach * reach
    };
    if allowed && distance >= 0. {
        distance
    } else {
        f64::INFINITY
    }
}

/// A queued destination takes precedence over a patrol turn or holding
/// position. Do not retain a path computed for the previous leg.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn march_arrival(queued: bool, guard: bool, patrol: bool) -> u32 {
    if queued {
        0
    } else if guard {
        1
    } else if patrol {
        2
    } else {
        0
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn leash_is_relative_to_the_post_not_the_moving_guard() {
        assert_eq!(march_rank(true, 100., 144., 1.), 100.);
        assert!(march_rank(true, 0.5, 144.01, 1.).is_infinite());
        assert_eq!(march_rank(false, 4., 900., 2.), 4.);
        assert!(march_rank(false, 4.01, 0., 2.).is_infinite());
    }
    #[test]
    fn queue_ends_the_loop() {
        assert_eq!(march_arrival(false, true, false), 1);
        assert_eq!(march_arrival(false, false, true), 2);
        assert_eq!(march_arrival(true, false, true), 0);
        assert_eq!(march_arrival(true, true, false), 0);
    }
}

// Movement 8. Manual p. 109. Automatic engagement is subordinate to
// direct player orders. Preserve the previous retaliation-only mode (0).
const SCOUT: u32 = 1;
const STAND: u32 = 2;
const GUARD: u32 = 3;
const AGGRESSIVE: u32 = 4;

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn behaviour_valid(version: u32, mode: u32) -> bool {
    version == 8 && mode <= AGGRESSIVE
}

/// 0 ignores the contact, 1 fires without moving, 2 intercepts.
/// Distances are squared. Visibility uses the unit's own sight, not team sight.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn behaviour_action(
    mode: u32,
    visible: bool,
    distance: f64,
    home: f64,
    reach: f64,
) -> u32 {
    if !visible || !distance.is_finite() || distance < 0. || !reach.is_finite() || reach < 0. {
        return 0;
    }
    let in_range = distance <= (reach + 1e-8).powi(2);
    match mode {
        GUARD if !(0. ..=144.).contains(&home) => 0,
        STAND | GUARD | AGGRESSIVE if in_range => 1,
        GUARD | AGGRESSIVE => 2,
        _ => 0,
    }
}

/// Candidate retreat vectors, checked against terrain by the host. First
/// try straight back, then either diagonal. Shorten near a bank or map edge.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn scout_offset(mode: u32, dx: f64, dz: f64, attempt: u32, z_axis: bool) -> f64 {
    if mode != SCOUT || attempt >= 9 || !dx.is_finite() || !dz.is_finite() {
        return f64::NAN;
    }
    let side = [0., 1., -1.][attempt as usize % 3];
    let (x, z) = if dx == 0. && dz == 0. {
        (1., 0.)
    } else {
        (dx - side * dz, dz + side * dx)
    };
    let length = [6., 3., 1.][attempt as usize / 3];
    length * (if z_axis { z } else { x }) / (x * x + z * z).sqrt()
}

#[test]
fn behaviour_respects_sight_range_and_post() {
    for mode in 0..=4 {
        assert!(behaviour_valid(8, mode));
        assert!(!behaviour_valid(7, mode));
        assert_eq!(behaviour_action(mode, false, 1., 1., 10.), 0);
    }
    assert!(!behaviour_valid(8, 5));
    assert_eq!(behaviour_action(SCOUT, true, 1., 1., 2.), 0);
    assert_eq!(behaviour_action(STAND, true, 4., 1., 2.), 1);
    assert_eq!(behaviour_action(STAND, true, 5., 1., 2.), 0);
    assert_eq!(behaviour_action(GUARD, true, 9., 144., 2.), 2);
    assert_eq!(behaviour_action(GUARD, true, 1., 144.1, 2.), 0);
    assert_eq!(behaviour_action(AGGRESSIVE, true, 9., 200., 2.), 2);
    for attempt in 0..9 {
        let x = scout_offset(SCOUT, 3., 4., attempt, false);
        let z = scout_offset(SCOUT, 3., 4., attempt, true);
        assert!(3. * x + 4. * z > 0.);
        assert!((x.hypot(z) - [6., 3., 1.][attempt as usize / 3]).abs() < 1e-9);
    }
    assert!(scout_offset(STAND, 1., 1., 0, false).is_nan());
}

/// Keep each convoy small enough to limit congestion at shared turns.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn march_follower(start_distance: f64, goal_distance: f64) -> bool {
    (0.0..=12.0).contains(&start_distance) && (0.0..=12.0).contains(&goal_distance)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn march_group_size() -> u32 {
    16
}

/// Large map routing. Round robin across seats, stable entity order within
/// each seat. The clock is the match tick, never elapsed host time.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn march_route_seat(
    tick: u32,
    mask: u32,
    issued: u32,
    previous: u32,
    marches: u32,
) -> u32 {
    // A group permit can start up to 16 units, including their join checks.
    let limit = match marches {
        0..=31 => 4,
        32..=127 => 2,
        _ => 1,
    };
    next_seat(tick, mask, issued, previous, limit)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn march_slice_seat(
    tick: u32,
    mask: u32,
    issued: u32,
    previous: u32,
    marches: u32,
) -> u32 {
    // At most 24,576 live expansions per large wave, regardless of how
    // many of the requested destinations can share a path.
    next_seat(
        tick,
        mask,
        issued,
        previous,
        if marches >= 32 { 3 } else { 4 },
    )
}

fn next_seat(tick: u32, mask: u32, issued: u32, previous: u32, limit: u32) -> u32 {
    if issued >= limit || mask & 255 == 0 {
        return 8;
    }
    let start = if issued == 0 {
        tick.wrapping_sub(1).wrapping_mul(limit)
    } else {
        previous.wrapping_add(1)
    };
    (0..8)
        .map(|offset| start.wrapping_add(offset) & 7)
        .find(|seat| mask & (1 << seat) != 0)
        .unwrap_or(8)
}

#[test]
fn march_route_slots_alternate_full_tables_and_reuse_spare_capacity() {
    for turn in 1..=4 {
        assert_eq!(march_route_seat(turn, 255, 0, 8, 128), turn - 1);
        assert_eq!(march_route_seat(turn, 255, 1, turn - 1, 128), 8);
        let first = march_route_seat(turn, 255, 0, 8, 32);
        assert_eq!(first, (turn - 1) * 2);
        assert_eq!(march_route_seat(turn, 255, 1, first, 32), first + 1);
        assert_eq!(march_route_seat(turn, 255, 2, first + 1, 32), 8);
        let mut previous = 8;
        for i in 0..4 {
            previous = march_route_seat(turn, 255, i, previous, 0);
            assert_eq!(previous, ((turn - 1) * 4 + i) % 8);
            assert_eq!(march_route_seat(turn, 4, i, 2, 0), 2);
        }
        assert_eq!(march_route_seat(turn, 255, 4, previous, 0), 8);
        assert_eq!(march_route_seat(turn, 0, 0, 8, 0), 8);
    }
}

#[test]
fn three_slices_rotate_across_all_eight_seats() {
    for mask in 1u32..256 {
        let mut seen = 0;
        for tick in 1..=3 {
            let mut last = 8;
            for issued in 0..3 {
                last = march_slice_seat(tick, mask, issued, last, 256);
                seen |= 1 << last;
            }
            assert_eq!(march_slice_seat(tick, mask, 3, last, 256), 8);
        }
        assert_eq!(seen, mask);
    }
}
