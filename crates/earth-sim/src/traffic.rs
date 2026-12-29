//! Reserve a legal step against the positions of earlier and later movers.
//! The host supplies nearby bodies in the same fixed tick order as the grid.
use crate::navigation::Point;

// cos/sin of 0..120 degrees in 20-degree increments, frozen from the
// original movement rules so native and browser replays use identical bits.
const TURNS: [Point; 7] = [
    [1., 0.],
    [0.9396926207859084, 0.3420201433256687],
    [0.766044443118978, 0.6427876096865393],
    [0.5000000000000001, 0.8660254037844386],
    [0.17364817766693041, 0.984807753012208],
    [-0.1736481776669303, 0.984807753012208],
    [-0.4999999999999998, 0.8660254037844387],
];
const SCALES: [f64; 6] = [1., 0.5, 0.2, -0.5, -0.2, -0.1];
const CLEAR: f64 = 0.49000001;

fn distance2(a: Point, b: Point) -> f64 {
    let dx = a[0] - b[0];
    let dz = a[1] - b[1];
    dx * dx + dz * dz
}

/// Return the earliest collision-free step. Resume at the next index if
/// terrain or a building rules it out. A negative scale backs out of a jam.
pub fn candidate(
    from: Point,
    desired: Point,
    neighbours: &[Point],
    first: usize,
    allow_back: bool,
) -> Option<(usize, Point)> {
    let [x, z] = from;
    let dx = desired[0] - x;
    let dz = desired[1] - z;
    let end = if allow_back { 78 } else { 39 };
    for index in first..end {
        let scale = SCALES[index / 13];
        let turn = index % 13;
        let [c, mut s] = TURNS[turn.div_ceil(2)];
        if c < 0. && scale == 1. {
            continue;
        }
        if turn.is_multiple_of(2) {
            s = -s;
        }
        let next = [x + (dx * c - dz * s) * scale, z + (dz * c + dx * s) * scale];
        // Bodies already touching in a legacy save may move apart.
        if neighbours.iter().all(|&other| {
            let d = distance2(next, other);
            d >= CLEAR || (scale > 0. && d >= distance2(from, other) + 1e-10)
        }) {
            return Some((index, next));
        }
    }
    None
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::RefCell;
    thread_local! {
        static DATA: RefCell<Vec<Point>> = const { RefCell::new(Vec::new()) };
    }
    // Reserve the first pair for the result. The host writes neighbour
    // positions once and can try multiple candidates without recopying.
    #[unsafe(no_mangle)]
    pub extern "C" fn traffic_buffer(count: usize) -> *mut f64 {
        DATA.with_borrow_mut(|data| {
            data.resize(count + 1, [0.; 2]);
            data.as_mut_ptr().cast()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn traffic_step(
        x: f64,
        z: f64,
        tx: f64,
        tz: f64,
        first: usize,
        allow_back: bool,
    ) -> i32 {
        DATA.with_borrow_mut(|data| {
            let Some((index, point)) = candidate([x, z], [tx, tz], &data[1..], first, allow_back)
            else {
                return -1;
            };
            data[0] = point;
            index as i32
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn faster_soldier_overtakes_a_walker_at_safe_distance() {
        let mut walker = [0., 0.];
        let mut soldier = [-1.25, 0.];
        for _ in 0..60 {
            walker[0] += 0.36;
            let target = [soldier[0] + 0.45, soldier[1]];
            let next = candidate(soldier, target, &[walker], 0, false).unwrap().1;
            assert!(distance2(next, walker) >= 0.49);
            assert!(distance2(next, soldier) <= 0.45 * 0.45 + 1e-12);
            soldier = next;
        }
        assert!(soldier[0] > walker[0]);
    }

    #[test]
    fn touching_bodies_can_separate_and_rejected_turns_resume_in_order() {
        let start = [0., 0.];
        let end = [0.36, 0.];
        assert_eq!(candidate(start, end, &[start], 0, false), Some((0, end)));
        let others = [[0.9, 0.]];
        let (first, a) = candidate(start, end, &others, 0, false).unwrap();
        let (second, b) = candidate(start, end, &others, first + 1, false).unwrap();
        assert_eq!(first + 1, second);
        assert_eq!(a, [b[0], -b[1]]);
        assert!(distance2(a, others[0]) >= 0.49);
    }

    #[test]
    fn reverse_step_is_available_only_when_yielding() {
        let from = [0., 0.];
        let to = [0.45, 0.];
        let others = [[0.7, 0.], [0., 0.7], [0., -0.7]];
        assert_eq!(candidate(from, to, &others, 0, false), None);
        let (index, back) = candidate(from, to, &others, 0, true).unwrap();
        assert_eq!(index, 39);
        assert_eq!(back, [-0.225, 0.]);
    }
}
