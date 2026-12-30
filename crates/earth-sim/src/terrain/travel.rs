//! Navigation samples the continuous surface. Only intermediate waypoints
//! use a search lattice. Orders, buildings and shoreline exits never snap.
use super::{RING, Terrain};
use crate::navigation::{Obstacle, Point, clear};
use crate::transport::shore_transfer;
use std::cmp::Reverse;
use std::collections::BinaryHeap;
const UNIT: f64 = 0.35;

impl Terrain {
    pub fn surface(&self, [x, z]: Point, r: f64, water: bool) -> bool {
        if !(0. ..=10.).contains(&r) {
            return false;
        }
        let valid = |a, b| {
            self.height(a, b)
                .is_some_and(|h| if water { h < 0. } else { h > 0. })
        };
        valid(x, z)
            && (r == 0.
                || RING.iter().all(|[a, b]| {
                    let d = r / a.hypot(*b);
                    valid(x + a * d, z + b * d)
                }))
    }
    pub fn site(&self, p: Point, r: f64) -> bool {
        if !self.surface(p, r, false) {
            return false;
        }
        let [x, z] = p;
        let h = self.height(x, z).unwrap();
        RING.iter().all(|[a, b]| {
            let d = r / a.hypot(*b);
            self.height(x + a * d, z + b * d)
                .is_some_and(|y| (y - h).abs() <= 0.6 * r)
        })
    }
    pub fn landing(&self, [x, z]: Point) -> Option<Point> {
        if !self.surface([x, z], UNIT, false) {
            return None;
        }
        for [a, b] in RING {
            let d = 3.5 / a.hypot(b);
            let exit = [x + a * d, z + b * d];
            if self.surface(exit, 0.4, true) && self.surface([x - a * d, z - b * d], UNIT, false) {
                return Some(exit);
            }
        }
        None
    }

    pub fn segment(&self, a: Point, b: Point, water: bool) -> bool {
        let r = if water { 0.4 } else { UNIT };
        if !self.surface(a, r, water) || !self.surface(b, r, water) {
            return false;
        }
        let dx = b[0] - a[0];
        let dz = b[1] - a[1];
        let length = dx.hypot(dz);
        if length == 0. {
            return true;
        }
        let steps = (length * 2.).ceil() as usize;
        let (ox, oz) = (-dz * r / length, dx * r / length);
        (1..steps).all(|i| {
            let t = i as f64 / steps as f64;
            let x = a[0] + t * dx;
            let z = a[1] + t * dz;
            [-1., 0., 1.].iter().all(|s| {
                self.height(x + s * ox, z + s * oz)
                    .is_some_and(|h| if water { h < 0. } else { h > 0. })
            })
        })
    }

    /// Find a reachable place to stop beside a freely chosen beach. Probe
    /// concentric rings in a fixed order, first at the usual dock distance.
    /// No entity data (including hidden shoreline occupants) enters the plan.
    pub fn transport_approach(&self, start: Point, land: Point) -> Option<Point> {
        if !self.surface(land, UNIT, false) || !self.surface(start, 0.4, true) {
            return None;
        }
        let near = |[u, v]: Point| shore_transfer(u, v, land[0], land[1], false);
        if near(start) {
            return Some(start);
        }
        let mut stops = vec![];
        for radius in [3.5, 2., 5., 5.999] {
            for (i, [a, b]) in RING.into_iter().enumerate() {
                let [c, d] = RING[(i + 1) % RING.len()];
                for [dx, dz] in [[a, b], [a + c, b + d]] {
                    let r = radius / dx.hypot(dz);
                    let stop = [land[0] + r * dx, land[1] + r * dz];
                    if near(stop) && self.surface(stop, 0.4, true) {
                        stops.push(stop);
                    }
                }
            }
        }
        self.route(start, land, true, &[], &stops)
            .map(|(_, stop)| stop)
    }

    /// The stack excludes the final target, which may be a moving unit.
    pub fn path(
        &self,
        start: Point,
        end: Point,
        water: bool,
        blocks: &[Obstacle],
    ) -> Option<Vec<Point>> {
        self.route(start, end, water, blocks, &[end])
            .map(|(path, _)| path)
    }

    /// Check all possible final connections in one search. A disconnected
    /// stretch of water should not cause a full A* pass for each candidate.
    fn route(
        &self,
        start: Point,
        end: Point,
        water: bool,
        blocks: &[Obstacle],
        stops: &[Point],
    ) -> Option<(Vec<Point>, Point)> {
        stops.first()?;
        let legal = |a, b| clear(a, b, blocks, false) && self.segment(a, b, water);
        if let Some(&stop) = stops.iter().find(|&&stop| legal(start, stop)) {
            return Some((vec![], stop));
        }
        // Preserve the cheap direct-segment case above for ordinary paths.
        // Shore candidates have already been checked when sampling stops.
        let r = if water { 0.4 } else { UNIT };
        if !self.surface(start, r, water) || !self.surface(stops[0], r, water) {
            return None;
        }
        let half = self.width / 2.;
        let stride = 2.;
        let n = self.width as usize / 2;
        let pos = |i: usize| {
            [
                (i % n) as f64 * stride + 1. - half,
                (i / n) as f64 * stride + 1. - half,
            ]
        };
        let axis = |v: f64| (((v + half) / stride) as usize).min(n - 1);
        let root = axis(start[0]) + n * axis(start[1]);
        let mut cost = vec![u32::MAX; n * n];
        let mut prev = vec![root; n * n];
        let mut open = BinaryHeap::new();
        cost[root] = 0;
        open.push(Reverse((0, 0, root)));
        while let Some(Reverse((_, g, i))) = open.pop() {
            if cost[i] != g {
                continue;
            }
            let a = if i == root { start } else { pos(i) };
            // The final segment is at most 5 m and each candidate is
            // within 6 m of the requested position. Skip distant batches.
            if (a[0] - end[0]).abs() <= 11.
                && (a[1] - end[1]).abs() <= 11.
                && let Some(&stop) = stops
                    .iter()
                    .find(|&&p| (a[0] - p[0]).hypot(a[1] - p[1]) <= 5. && legal(a, p))
            {
                let mut path = vec![];
                let mut j = i;
                while j != root {
                    path.push(pos(j));
                    j = prev[j];
                }
                return Some((path, stop));
            }
            for [dx, dz] in RING {
                let x = (i % n).wrapping_add_signed(dx as isize);
                let z = (i / n).wrapping_add_signed(dz as isize);
                if x >= n || z >= n {
                    continue;
                }
                let j = z * n + x;
                let next = g + if dx * dz == 0. { 100 } else { 141 };
                if cost[j] <= next {
                    continue;
                }
                let b = pos(j);
                if !legal(a, b) {
                    continue;
                }
                cost[j] = next;
                prev[j] = i;
                let estimate = ((b[0] - end[0]).hypot(b[1] - end[1]) * 50.) as u32;
                open.push(Reverse((next + estimate, next, j)));
            }
        }
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn transport_approach_preserves_fractional_beaches_on_generated_coasts() {
        let map = Terrain::new(1, 2, 2, 42).unwrap();
        let start = [0., 0.];
        let land = [-52.65, 4.78];
        let stop = map.transport_approach(start, land).unwrap();
        assert_eq!(map.transport_approach(start, land), Some(stop));
        assert_eq!(map.transport_approach(stop, land), Some(stop));
        assert!(map.path(start, stop, true, &[]).is_some());
        assert!(shore_transfer(stop[0], stop[1], land[0], land[1], false));
        for bad in [start, map.starts[0], [f64::NAN, 1.], [0., f64::INFINITY]] {
            assert_eq!(map.transport_approach(start, bad), None);
        }
        assert_eq!(map.transport_approach(land, land), None);
    }

    #[test]
    fn approach_rounds_an_island_instead_of_crossing_it() {
        let map = Terrain::new(6, 2, 2, 42).unwrap();
        let start = [-101., 0.];
        let land = [-45.25, 0.013];
        let stop = map.transport_approach(start, land).unwrap();
        assert!(!map.segment(start, stop, true));
        let path = map.path(start, stop, true, &[]).unwrap();
        assert!(!path.is_empty());
        assert!(shore_transfer(stop[0], stop[1], land[0], land[1], false));
    }

    #[test]
    fn paths_retain_fractional_endpoints_and_clear_the_coast() {
        let map = Terrain::new(1, 2, 2, 42).unwrap();
        let start = [-68.64, 0.];
        let goal = [68.64, 0.];
        let blocks = [[0., 61., 4.]];
        assert!(!map.segment(start, goal, false));
        let path = map.path(start, goal, false, &blocks).unwrap();
        assert!(!path.is_empty());
        assert_eq!(map.path(start, goal, false, &blocks).unwrap(), path);
        let mut previous = start;
        for next in path.into_iter().rev().chain([goal]) {
            assert!(map.segment(previous, next, false));
            assert!(clear(previous, next, &blocks, false));
            previous = next;
        }
        let dock = [-52.65, 4.78];
        let exit = map.landing(dock).unwrap();
        assert!(map.surface(exit, 0.4, true));
        assert!(map.path(exit, [0., 0.], true, &[]).is_some());
        assert!(map.path(exit, start, true, &[]).is_none());
        assert!(!map.site([0., 0.], 1.65));
        assert!(map.site(start, 3.));
    }
    #[test]
    fn long_route_reaches_the_opposite_edge_around_an_obstacle() {
        let map = Terrain::new(3, 7, 2, 42).unwrap();
        let start = [-511.5, 325.125];
        let goal = [511.5, 325.125];
        let blocks = [[0., 325., 3.]];
        let path = map.path(start, goal, false, &blocks).unwrap();
        assert!(path.len() > 500);
        let mut previous = start;
        for next in path.into_iter().rev().chain([goal]) {
            assert!(map.segment(previous, next, false));
            assert!(clear(previous, next, &blocks, false));
            previous = next;
        }
        assert!(map.path(start, [512.01, 325.], false, &[]).is_none());
    }

    #[test]
    fn waterway_around_tournament_island() {
        let map = Terrain::new(6, 2, 2, 42).unwrap();
        let start = [-101., 0.];
        let end = [-29., 0.];
        let mut p = start;
        let path = map.path(p, end, true, &[]).unwrap();
        assert!(!path.is_empty());
        for q in path.into_iter().rev().chain([end]) {
            assert!(map.segment(p, q, true));
            p = q;
        }
        assert!(map.path(map.starts[0], map.starts[1], false, &[]).is_none());
        assert!(!map.surface([f64::NAN, 0.], 0., false));
        assert!(map.landing([0., f64::INFINITY]).is_none());
    }
}
