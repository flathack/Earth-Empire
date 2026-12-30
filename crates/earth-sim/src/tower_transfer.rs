//! Siege v5. One simultaneous transfer. Negative radii identify walls,
//! positive radii above the walker radius mark impassable structures.
use crate::navigation::Point;

fn clear(a: Point, b: Point, blocks: &[[f64; 3]], boarding: bool) -> bool {
    let (dx, dz) = (b[0] - a[0], b[1] - a[1]);
    let length = dx.hypot(dz);
    for &[x, z, r] in blocks {
        let limit = r.abs() + 0.35;
        if !boarding && (x - b[0]).hypot(z - b[1]) < limit {
            return false;
        }
        if r == 0.35 || (!boarding && r < 0.) {
            continue;
        }
        let t = if length == 0. {
            0.
        } else {
            (((x - a[0]) * dx + (z - a[1]) * dz) / (length * length)).clamp(0., 1.)
        };
        if (x - a[0] - dx * t).hypot(z - a[1] - dz * t) < limit {
            return false;
        }
    }
    true
}

fn offset(index: u32) -> f64 {
    let side = if index.is_multiple_of(2) { -1. } else { 1. };
    side * f64::from(index.div_ceil(2)) * 0.72
}

pub fn transfer(
    tower: Point,
    goal: Point,
    passengers: u32,
    blocks: &[[f64; 3]],
    land: impl Fn(Point, Point) -> bool,
) -> Option<Vec<Point>> {
    let (dx, dz) = (goal[0] - tower[0], goal[1] - tower[1]);
    let d = dx.hypot(dz);
    if !d.is_finite() || d > 4. || passengers > 12 || !land(tower, goal) {
        return None;
    }
    // Zero passengers requests a reach check for a single boarding unit.
    if passengers == 0 {
        return (d <= 3. && clear(tower, goal, blocks, true)).then(|| vec![goal]);
    }
    if d < 0.7 || !clear(tower, goal, blocks, false) {
        return None;
    }
    let mut places = Vec::with_capacity(passengers as usize);
    // Prefer a rank through the exact click. Near a long wall there may
    // be space for two tighter ranks only, shifted toward the outer edge.
    for anchor in [d, 3.55] {
        places.clear();
        for row in 0..7 {
            let depth = anchor + offset(row);
            if !(0.7..=4.).contains(&depth) {
                continue;
            }
            for column in 0..9 {
                let side = offset(column);
                if depth.hypot(side) > 4. {
                    continue;
                }
                let p = if anchor == d && row == 0 && column == 0 {
                    goal
                } else {
                    [
                        tower[0] + (dx * depth - dz * side) / d,
                        tower[1] + (dz * depth + dx * side) / d,
                    ]
                };
                // Every exit must be connected to the clicked spot without crossing
                // another wall. This keeps the entire formation on the chosen side.
                if land(tower, p)
                    && land(goal, p)
                    && clear(tower, p, blocks, false)
                    && clear(goal, p, blocks, true)
                {
                    places.push(p);
                    if places.len() == passengers as usize {
                        return Some(places);
                    }
                }
            }
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn heavy_tower_can_exit_behind_a_continuous_wall() {
        let wall: [[f64; 3]; 9] = std::array::from_fn(|i| [1.65, (i as f64 - 4.) * 1.4, -0.7]);
        let places = transfer([0., 0.], [3.3, 0.], 12, &wall, |_, _| true).unwrap();
        assert_eq!(places.len(), 12);
        assert!(places.iter().all(|p| p[0] > 2.7 && p[0].hypot(p[1]) <= 4.));
    }

    #[test]
    fn tower_bridges_walls_only_on_exit() {
        let wall = [[1.5, 0., -0.7]];
        let plan = |n, b: &[[f64; 3]]| transfer([0., 0.], [3., 0.], n, b, |_, _| true);
        assert!(plan(0, &wall).is_none());
        assert!(plan(0, &[]).is_some());
        assert!(plan(1, &[[1.5, 0., 1.65]]).is_none());
        assert!(plan(1, &[[3., 0., 0.35]]).is_none());
        assert!(plan(13, &[]).is_none());
        let points = plan(8, &wall).unwrap();
        assert_eq!(points[0], [3., 0.]);
        for (i, p) in points.iter().enumerate() {
            assert!(p[0].hypot(p[1]) <= 4.);
            assert!(
                points[..i]
                    .iter()
                    .all(|q| (q[0] - p[0]).hypot(q[1] - p[1]) >= 0.7)
            );
        }
        assert_eq!(plan(12, &[]).unwrap().len(), 12);
        assert!(transfer([0.; 2], [3., 0.], 2, &[], |_, p| p == [3., 0.]).is_none());
        for x in [4.1, f64::NAN, f64::INFINITY] {
            assert!(transfer([0.; 2], [x, 0.], 1, &[], |_, _| true).is_none());
        }
    }
}
