//! Navigation samples the continuous surface. Only intermediate waypoints
//! use a search lattice. Orders, buildings and shoreline exits never snap.
use super::{RING, Terrain};
use crate::navigation::{Obstacle, Point, clear};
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

    /// The stack excludes the final target, which may be a moving unit.
    pub fn path(
        &self,
        start: Point,
        end: Point,
        water: bool,
        blocks: &[Obstacle],
    ) -> Option<Vec<Point>> {
        let legal = |a, b| clear(a, b, blocks, false) && self.segment(a, b, water);
        if legal(start, end) {
            return Some(vec![]);
        }
        let r = if water { 0.4 } else { UNIT };
        if !self.surface(start, r, water) || !self.surface(end, r, water) {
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
            if (a[0] - end[0]).hypot(a[1] - end[1]) <= 5. && legal(a, end) {
                let mut path = vec![];
                let mut j = i;
                while j != root {
                    path.push(pos(j));
                    j = prev[j];
                }
                return Some(path);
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
