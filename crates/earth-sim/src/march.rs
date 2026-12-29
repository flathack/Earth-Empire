//! Movement 7. A patrol repeats its two endpoints until another waypoint
//! is queued. A guard may intercept a visible hostile near its post.
//! All distances used for target selection are squared world distances.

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
