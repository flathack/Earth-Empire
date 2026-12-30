//! Segment clearance and local replanning around stationary units.
//! Keep the host's ordered nodes, including its exact floating point positions.
pub type Point = [f64; 2];
/// Centre x, z and footprint radius before adding the walker's body.
pub type Obstacle = [f64; 3];

fn distance(a: Point, b: Point) -> f64 {
    (a[0] - b[0]).hypot(a[1] - b[1])
}

pub(crate) fn clear(a: Point, b: Point, obstacles: &[Obstacle], river: bool) -> bool {
    segment_clear(a, b, obstacles, river, [usize::MAX; 2])
}

// The host resolves the actual destination and its dock by object identity.
// A different building at the same coordinates must still obstruct the route.
fn segment_clear(
    a: Point,
    b: Point,
    obstacles: &[Obstacle],
    river: bool,
    skip: [usize; 2],
) -> bool {
    let dx = b[0] - a[0];
    let dz = b[1] - a[1];
    if river && a[1].min(b[1]) < 4. && a[1].max(b[1]) > -4. && dz != 0. {
        for bank in [-4., 4.] {
            let t = (bank - a[1]) / dz;
            if (0.0..=1.0).contains(&t) && (a[0] + t * dx).abs() >= 5. {
                return false;
            }
        }
    }
    let len = dx * dx + dz * dz;
    obstacles.iter().enumerate().all(|(index, &[x, z, r])| {
        if skip.contains(&index) {
            return true;
        }
        let x = x - a[0];
        let z = z - a[1];
        let t = if len == 0. {
            0.
        } else {
            ((x * dx + z * dz) / len).clamp(0., 1.)
        };
        let x = x - t * dx;
        let z = z - t * dz;
        x * x + z * z >= (r + 0.35) * (r + 0.35)
    })
}

/// A* with insertion order breaking ties like the stored movement-5 paths.
/// Index zero denotes the start. The next waypoint is last, ready for pop().
pub fn detour(
    points: &[Point],
    goal: Point,
    obstacles: &[Obstacle],
    river: bool,
) -> Option<Vec<usize>> {
    points.first()?;
    if points.iter().flatten().chain(&goal).any(|n| !n.is_finite()) {
        return None;
    }
    let mut cost = vec![f64::INFINITY; points.len()];
    let mut previous = vec![0; points.len()];
    let mut open = vec![0];
    let mut queued = vec![false; points.len()];
    cost[0] = 0.;
    while !open.is_empty() {
        let mut best = 0;
        let mut score = f64::INFINITY;
        for (i, &node) in open.iter().enumerate() {
            let estimate = cost[node] + distance(points[node], goal);
            if estimate < score {
                best = i;
                score = estimate;
            }
        }
        let current = open.remove(best);
        queued[current] = false;
        let from = points[current];
        if clear(from, goal, obstacles, river) {
            let mut path = Vec::new();
            let mut i = current;
            while i != 0 {
                path.push(i);
                i = previous[i];
            }
            return Some(path);
        }
        for (i, &to) in points.iter().enumerate().skip(1) {
            let next = cost[current] + distance(from, to);
            if next >= cost[i] || !clear(from, to, obstacles, river) {
                continue;
            }
            cost[i] = next;
            previous[i] = current;
            if !queued[i] {
                queued[i] = true;
                open.push(i);
            }
        }
    }
    None
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::RefCell;
    thread_local! {
        static BLOCKS: RefCell<Vec<Obstacle>> = const {RefCell::new(Vec::new())};
        static DATA: RefCell<Vec<f64>> = const {RefCell::new(Vec::new())};
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn navigation_buffer(count: usize) -> *mut f64 {
        BLOCKS.with_borrow_mut(|rows| {
            rows.resize(count, [0.; 3]);
            rows.as_mut_ptr().cast()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn navigation_clear(
        x: f64,
        z: f64,
        u: f64,
        v: f64,
        river: bool,
        goal: usize,
        dock: usize,
    ) -> bool {
        BLOCKS.with_borrow(|rows| segment_clear([x, z], [u, v], rows, river, [goal, dock]))
    }

    // One synchronous call per blocked waypoint. The buffer holds the start,
    // the graph nodes and the obstacles. Reuse its prefix for the result.
    #[unsafe(no_mangle)]
    pub extern "C" fn detour_buffer(points: usize, obstacles: usize) -> *mut f64 {
        DATA.with_borrow_mut(|data| {
            data.resize(2 * points + 3 * obstacles, 0.);
            data.as_mut_ptr()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn detour_path(count: usize, x: f64, z: f64, river: bool) -> i32 {
        DATA.with_borrow_mut(|data| {
            let (points, obstacles) = data.split_at(2 * count);
            let Some(path) = detour(
                points.as_chunks::<2>().0,
                [x, z],
                obstacles.as_chunks::<3>().0,
                river,
            ) else {
                return -1;
            };
            for (dst, &index) in data.iter_mut().zip(&path) {
                *dst = (index - 1) as f64;
            }
            path.len() as i32
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn destination_exceptions_are_local_to_obstacle_rows() {
        let buildings = [[7.25, 4., 1.], [7.25, 4., 2.]];
        let end = [7.25, 4.];
        assert!(!segment_clear(end, end, &buildings, false, [0, usize::MAX]));
        assert!(segment_clear(end, end, &buildings, false, [0, 1]));
        assert!(!segment_clear([7.25, -5.], end, &buildings, true, [0, 1]));
    }

    #[test]
    fn idle_builder_on_the_first_house_waypoint() {
        let house = [27., 0., 1.65];
        let builder = [29.25, 0., 0.35];
        let mut points = vec![[31., -11.]];
        let goal = [25., 11.];
        for [x, z, r] in [house, builder] {
            let ring = (r + 0.36) / (std::f64::consts::PI / 12.).cos();
            for i in 0..12 {
                let angle = std::f64::consts::PI * f64::from(i) / 6.;
                points.push([x + ring * angle.cos(), z + ring * angle.sin()]);
            }
        }
        let original = detour(&points[..13], goal, &[house], false).unwrap();
        let waypoint = points[*original.last().unwrap()];
        let both = [house, builder];
        assert!(!clear(waypoint, waypoint, &both, false));
        // Position after three blocked steps, measured from the movement-5 save.
        points[0] = [29.540608970231933, -0.6431525442359414];
        assert_eq!(detour(&points, waypoint, &both, false), None);
        for start in [[31., -11.], points[0]] {
            points[0] = start;
            let path = detour(&points, goal, &both, false).unwrap();
            assert!(!path.is_empty());
            let mut from = start;
            for to in path.iter().rev().map(|&i| points[i]).chain([goal]) {
                assert!(clear(from, to, &both, false));
                from = to;
            }
        }
    }

    #[test]
    fn banks_and_tangent_clearance() {
        assert!(!clear([5., -6.], [5., 7.], &[], true));
        assert!(clear([4.9, -6.], [4.9, 7.], &[], true));
        let house = [[27., 0., 1.65]];
        assert!(clear([29., -4.], [29., 4.], &house, false));
        assert!(!clear([28.999, -4.], [28.999, 4.], &house, false));
    }
}
