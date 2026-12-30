//! Scouting uses only seat-local exploration and static land crossings.
use super::{Terrain, expedition::expedition_patrol};
use crate::vision::{Mask, vision_index};
use earth_protocol::vision::UNKNOWN;
use std::f64::consts::FRAC_1_SQRT_2;

type Point = [f64; 2];

// Preserve the original 16 unit vectors at i * PI / 8. Even tiny changes
// in the axial components can cross a fog cell boundary on the old maps.
pub(super) const DIRECTIONS: [Point; 16] = [
    [1., 0.],
    [0.9238795325112867, 0.3826834323650898],
    [FRAC_1_SQRT_2, 0.7071067811865475],
    [0.38268343236508984, 0.9238795325112867],
    [6.123233995736766e-17, 1.],
    [-0.3826834323650897, 0.9238795325112867],
    [-0.7071067811865475, FRAC_1_SQRT_2],
    [-0.9238795325112867, 0.3826834323650899],
    [-1., 1.2246467991473532e-16],
    [-0.9238795325112868, -0.38268343236508967],
    [-0.7071067811865477, -0.7071067811865475],
    [-0.38268343236509034, -0.9238795325112865],
    [-1.8369701987210297e-16, -1.],
    [0.38268343236509, -0.9238795325112866],
    [0.7071067811865474, -0.7071067811865477],
    [0.9238795325112865, -0.3826834323650904],
];

pub struct Scout {
    pub position: Point,
    pub origin: Point,
    pub patrol: Option<(u32, u32)>,
}

// JS Math.round ties go toward positive infinity and preserve negative zero.
fn mirror(v: f64) -> f64 {
    let n = -v;
    let low = n.floor();
    let result = if n - low >= 0.5 { low + 1. } else { low };
    result.copysign(n)
}

impl Scout {
    pub fn frontier(&self, mask: &Mask, river: bool) -> Point {
        let opposite = self.origin.map(mirror);
        let unknown = |[x, z]: Point| mask[vision_index(x, z, 100)] == UNKNOWN;
        if unknown(opposite) {
            return opposite;
        }
        let mut best = opposite;
        let mut distance = f64::INFINITY;
        for z in (-44..=44).step_by(11) {
            if river && z == 0 {
                continue;
            }
            for x in (-44..=44).step_by(11) {
                let p = [f64::from(x), f64::from(z)];
                if !unknown(p) {
                    continue;
                }
                let d = (self.position[0] - p[0]).hypot(self.position[1] - p[1]);
                if d < distance {
                    best = p;
                    distance = d;
                }
            }
        }
        best
    }

    pub fn generated(&self, mask: &Mask, terrain: &Terrain) -> Option<Point> {
        let opposite = self.origin.map(mirror);
        let width = terrain.width as u32;
        let unknown = |[x, z]: Point| mask[vision_index(x, z, width)] == UNKNOWN;
        let reachable = |p| terrain.segment(self.position, p, false);
        if unknown(opposite) && reachable(opposite) {
            return Some(opposite);
        }
        let point =
            |r: f64, [dx, dz]: Point| [self.position[0] + r * dx, self.position[1] + r * dz];
        for radius in (11..=width).step_by(11) {
            for dir in DIRECTIONS {
                let p = point(f64::from(radius), dir);
                if p[0].abs().max(p[1].abs()) < terrain.width / 2. && unknown(p) && reachable(p) {
                    return Some(p);
                }
            }
        }
        // Split forces can revisit explored fog. Keep a lone guard available for pickup.
        let (tick, id) = self.patrol?;
        (0..16)
            .map(|i| point(11., DIRECTIONS[expedition_patrol(tick, id, i) as usize]))
            .find(|&p| reachable(p))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use earth_protocol::vision::{CELLS, EXPLORED};

    #[test]
    fn mirror_rounding_and_row_order() {
        let scout = Scout {
            position: [0., 0.],
            origin: [10.5, -12.5],
            patrol: None,
        };
        let mut mask = [EXPLORED; CELLS];
        assert_eq!(scout.frontier(&mask, true), [-10., 13.]);
        assert!(mirror(0.5).is_sign_negative());
        for [x, z] in [[0., 0.], [0., 11.], [0., -11.]] {
            mask[vision_index(x, z, 100)] = UNKNOWN;
        }
        assert_eq!(scout.frontier(&mask, true), [0., -11.]);
        assert_eq!(scout.frontier(&mask, false), [0., 0.]);
        mask[vision_index(-10., 13., 100)] = UNKNOWN;
        assert_eq!(scout.frontier(&mask, false), [-10., 13.]);
    }

    #[test]
    fn stay_on_land_and_patrol_only_when_requested() {
        let terrain = Terrain::new(5, 0, 2, 42).unwrap();
        let start = terrain.starts[0];
        let mut scout = Scout {
            position: start,
            origin: start,
            patrol: None,
        };
        let mask = [EXPLORED; CELLS];
        assert_eq!(scout.generated(&mask, &terrain), None);
        scout.patrol = Some((200, 31));
        let p = scout.generated(&mask, &terrain).unwrap();
        assert!(terrain.segment(start, p, false));
        assert!(((p[0] - start[0]).hypot(p[1] - start[1]) - 11.).abs() < 1e-10);
        let goal = scout.generated(&[UNKNOWN; CELLS], &terrain).unwrap();
        assert!(terrain.segment(start, goal, false));
        assert_ne!(goal, start.map(mirror));
    }
}
