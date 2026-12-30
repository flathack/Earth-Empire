//! Coordinate an active march without retaining references to the host's queue.
use crate::{bridge::crossing::Crossing, navigation::Point};

pub const fn stuck(blocked: u32) -> bool {
    blocked >= 3
}

#[derive(Debug, PartialEq)]
#[repr(u32)]
pub enum Start {
    Walk,
    Cancel,
    Wait,
    Avoid,
}

/// Automatic attack orders without a remaining contact have no destination.
/// A blocked march must retain its lane until it can actually try a detour.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn march_start(
    automatic: bool,
    engage: bool,
    guard: bool,
    traffic: bool,
    blocked: u32,
    permitted: bool,
) -> Start {
    if automatic && engage && !guard {
        Start::Cancel
    } else if traffic && stuck(blocked) {
        if permitted { Start::Avoid } else { Start::Wait }
    } else {
        Start::Walk
    }
}

#[derive(Debug, PartialEq)]
pub struct Guidance {
    pub crossing: Option<Point>,
    pub detour: Option<Point>,
}

impl Guidance {
    /// A lane is valid if its endpoint is free. The approach to that endpoint
    /// may itself need routing. A local detour instead needs a clear whole leg.
    pub fn select(
        start: Point,
        goal_z: f64,
        lane: Option<Crossing>,
        detour: Option<Point>,
        clear: impl Fn(Point, Point) -> bool,
    ) -> Self {
        let crossing = lane
            .and_then(|c| c.next(start, goal_z))
            .filter(|&p| clear(p, p));
        let detour = detour.filter(|&p| clear(start, p));
        Self { crossing, detour }
    }

    /// Keep a valid crossing while following a temporary detour. The first
    /// two bits also tell the host which optional fields survive this tick.
    pub fn output(self) -> [f64; 3] {
        let flags = u8::from(self.crossing.is_some()) | (u8::from(self.detour.is_some()) << 1);
        let [x, z] = self.detour.or(self.crossing).unwrap_or_default();
        [x, z, f64::from(flags)]
    }
}

#[derive(Debug, PartialEq)]
#[repr(u32)]
pub enum Completion {
    Idle,
    Face,
    Next,
    NextWithTraffic,
}

/// Used on arrival, failed paths, and stops at occupied destinations alike.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn march_completion(
    queued: bool,
    next_lane: bool,
    movement: u32,
    facing: bool,
) -> Completion {
    if queued {
        if next_lane && movement >= 2 {
            Completion::NextWithTraffic
        } else {
            Completion::Next
        }
    } else if facing {
        Completion::Face
    } else {
        Completion::Idle
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn permit_only_delays_a_blocked_march() {
        assert_eq!(
            march_start(false, false, false, true, 2, false),
            Start::Walk
        );
        assert_eq!(
            march_start(false, false, false, true, 3, false),
            Start::Wait
        );
        assert_eq!(march_start(true, true, false, true, 3, true), Start::Cancel);
        assert_eq!(march_start(true, true, true, true, 3, true), Start::Avoid);
        assert_eq!(
            march_start(false, false, false, false, 4, true),
            Start::Walk
        );
    }
    #[test]
    fn detour_takes_priority_but_both_points_are_validated() {
        let lane = Crossing::plan(6, 0, 2, -10., [0., 10.]);
        let guide = |endpoint: bool, leg: bool| {
            Guidance::select([2., -10.], 10., lane, Some([3., -9.]), |a, b| {
                if a == b { endpoint } else { leg }
            })
            .output()
        };
        assert_eq!(guide(true, true), [3., -9., 3.]);
        assert_eq!(guide(false, true), [3., -9., 2.]);
        assert_eq!(guide(true, false), [-0.625, -5., 1.]);
        assert_eq!(guide(false, false), [0.; 3]);
    }
    #[test]
    fn queue_precedes_facing_even_when_a_route_fails() {
        use Completion::*;
        assert_eq!(march_completion(true, true, 1, true), Next);
        assert_eq!(march_completion(true, true, 2, true), NextWithTraffic);
        assert_eq!(march_completion(true, false, 8, false), Next);
        assert_eq!(march_completion(false, false, 8, true), Face);
        assert_eq!(march_completion(false, false, 8, false), Idle);
    }
}
