//! Final reach and per-tick steering for land units. Use the same scaled
//! distance as the old host so a threshold crossing stays on the same tick.
use super::{Obstacle, Point};
use crate::host_length;

fn distance(a: Point, b: Point) -> f64 {
    host_length(a[0] - b[0], a[1] - b[1])
}

/// A formation can overlap several footprints. Entity order breaks the tie.
pub fn occupied(slot: Point, obstacles: &[Obstacle]) -> Option<usize> {
    obstacles
        .iter()
        .position(|&[x, z, r]| distance(slot, [x, z]) < r + 0.35)
}

#[derive(Debug, PartialEq)]
pub struct Target {
    pub point: Point,
    pub reach: f64,
}

impl Target {
    /// Resolve a formation obstruction before projecting a river dock onto
    /// dry land. The original foundation remains in the collision graph.
    pub fn resolve(point: Point, reach: f64, site: Option<Obstacle>, river_dock: bool) -> Self {
        let (mut point, reach) = match site {
            Some([x, z, r]) => ([x, z], r + 0.4),
            None => (point, reach),
        };
        if river_dock && point[1] != 0. && point[1].abs() < 4. {
            point[1] = 4.0_f64.copysign(point[1]);
        }
        Self { point, reach }
    }

    pub fn reached(&self, from: Point) -> bool {
        distance(from, self.point) <= self.reach + 1e-8
    }

    /// A final step still takes a tick. The next tick observes arrival.
    /// Only intermediate points snap and pop immediately, including repeats.
    pub fn advance(&self, from: Point, speed: f64, waypoint: bool) -> (Point, bool) {
        let len = distance(from, self.point);
        if waypoint && len <= speed {
            return (self.point, true);
        }
        if !waypoint && len <= self.reach + 1e-8 {
            return (from, false);
        }
        let remaining = if waypoint { len } else { len - self.reach };
        let k = speed.min(remaining) / len;
        (
            std::array::from_fn(|i| from[i] + (self.point[i] - from[i]) * k),
            false,
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn first_overlap_wins_but_tangent_is_free() {
        let sites = [[2., 0., 1.65], [1., 0., 1.65]];
        assert_eq!(occupied([0., 0.], &sites), Some(1));
        assert_eq!(occupied([0.001, 0.], &sites), Some(0));
        assert_eq!(occupied([-1., 0.], &sites), None);
    }

    #[test]
    fn dock_replaces_slot_before_bank_and_reach_checks() {
        for z in [-3.75_f64, 3.75] {
            let site = [14.125, z, 2.];
            let t = Target::resolve([14., z], 0.01, Some(site), true);
            assert_eq!(t.point, [14.125, z.signum() * 4.]);
            assert_eq!(t.reach, 2.4);
            assert!(t.reached([14.125, t.point[1] + 2.4 + 0.9e-8]));
            assert!(!t.reached([14.125, t.point[1] + 2.4 + 1.1e-8]));
            assert_eq!(Target::resolve([14., z], 2.7, None, false).point, [14., z]);
        }
    }

    #[test]
    fn snap_consumes_only_one_intermediate_point() {
        let t = Target::resolve([3., 4.], 1., None, false);
        assert_eq!(t.advance([0., 0.], 5., true), ([3., 4.], true));
        assert_eq!(t.advance([3., 4.], 0.36, true), ([3., 4.], true));
        let (end, pop) = t.advance([0., 0.], 5., false);
        assert!(!pop && t.reached(end));
        assert_eq!(end, [3. * 0.8, 4. * 0.8]);
        assert_eq!(t.advance(end, 0.36, false), (end, false));
    }
}
