//! Low-resolution screen mask shared by pointer picking and fragment shading.
//! Each texel records how far along the view axis an obstruction may be cut.
use std::cell::RefCell;

const WIDTH: usize = 384;
const HEIGHT: usize = 216;

thread_local! {
    static MASK: RefCell<Vec<f32>> = RefCell::new(vec![0.; WIDTH * HEIGHT]);
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn cutaway_width() -> usize {
    WIDTH
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn cutaway_height() -> usize {
    HEIGHT
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn cutaway_clear() -> *const f32 {
    MASK.with_borrow_mut(|mask| {
        mask.fill(0.);
        mask.as_ptr()
    })
}

/// Centre in NDC. The two scales convert metres into NDC at unit depth.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn cutaway_stamp(x: f32, y: f32, depth: f32, sx: f32, sy: f32) {
    if ![x, y, depth, sx, sy].iter().all(|v| v.is_finite()) || depth <= 0. || sx <= 0. || sy <= 0. {
        return;
    }
    let cx = (x + 1.) * WIDTH as f32 * 0.5;
    let cy = (y + 1.) * HEIGHT as f32 * 0.5;
    let rx = (0.74 * sx * WIDTH as f32 * 0.5).max(1.5);
    let ry = (1.16 * sy * HEIGHT as f32 * 0.5).max(2.);
    MASK.with_borrow_mut(|mask| {
        for row in (cy - ry) as usize..HEIGHT.min((cy + ry).ceil() as usize) {
            let dy = (row as f32 + 0.5 - cy) / ry;
            if dy.abs() > 1. {
                continue;
            }
            let span = rx * (1. - dy * dy).sqrt();
            let start = (cx - span - 0.5).ceil() as usize;
            let end = WIDTH.min((cx + span + 0.5) as usize);
            if start >= end {
                continue;
            }
            for cell in &mut mask[row * WIDTH + start..row * WIDTH + end] {
                *cell = cell.max(depth);
            }
        }
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    fn at(x: usize, y: usize) -> f32 {
        MASK.with_borrow(|mask| mask[y * WIDTH + x])
    }

    #[test]
    fn bounded_windows_clip_at_edges_and_keep_farthest_depth() {
        cutaway_clear();
        cutaway_stamp(0., 0., 12., 0.05, 0.1);
        cutaway_stamp(0., 0., 6., 0.05, 0.1);
        assert_eq!(at(192, 108), 12.);
        assert_eq!(at(192, 119), 12.);
        assert_eq!(at(200, 108), 0.);
        assert_eq!(at(198, 119), 0.);
        cutaway_stamp(-1., 1., 7., 0.05, 0.1);
        assert_eq!(at(0, 215), 7.);
        assert_eq!(at(383, 214), 0.);
        cutaway_clear();
        cutaway_stamp(0., 0., -1., 1., 1.);
        assert_eq!(at(192, 108), 0.);
    }
}

// Camera-relative sight segments, copied once per frame. Keep the candidate
// order stable so the browser can stop at the first exact triangle hit.
#[derive(Default)]
struct Rays {
    ends: Vec<[f64; 3]>,
    hits: Vec<u32>,
}

thread_local! {
    static RAYS: RefCell<Rays> = RefCell::new(Rays::default());
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn cutaway_rays(count: usize) -> *mut f64 {
    RAYS.with_borrow_mut(|rays| {
        rays.ends.resize(count, [0.; 3]);
        rays.hits.resize(count, 0);
        rays.ends.as_mut_ptr().cast()
    })
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn cutaway_hits() -> *const u32 {
    RAYS.with_borrow(|rays| rays.hits.as_ptr())
}

fn intersects(end: [f64; 3], center: [f64; 3], radius2: f64) -> bool {
    let [x, y, z] = end;
    let [a, b, c] = center;
    let len2 = x * x + y * y + z * z;
    let dot = x * a + y * b + z * c;
    let t = if dot <= 0. {
        0.
    } else if dot >= len2 {
        1.
    } else {
        dot / len2
    };
    let (dx, dy, dz) = (a - t * x, b - t * y, c - t * z);
    dx * dx + dy * dy + dz * dz <= radius2
}

/// Broad phase only. Include grazing hits despite camera-relative rounding.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn cutaway_candidates(x: f64, y: f64, z: f64, radius: f64, first: bool) -> usize {
    let radius2 = (radius + 1e-9).powi(2);
    RAYS.with_borrow_mut(|rays| {
        let mut count = 0;
        for (i, &end) in rays.ends.iter().enumerate() {
            if intersects(end, [x, y, z], radius2) {
                rays.hits[count] = i as u32;
                count += 1;
                if first {
                    break;
                }
            }
        }
        count
    })
}

#[test]
fn sight_segments_end_at_units_and_include_tangencies() {
    cutaway_rays(4);
    RAYS.with_borrow_mut(|r| {
        r.ends
            .copy_from_slice(&[[0., 0., 0.], [0., 0., 4.], [1., 0., 8.], [0., 0., 8.]])
    });
    assert_eq!(cutaway_candidates(0., 0., 5., 1., false), 3);
    RAYS.with_borrow(|r| assert_eq!(&r.hits[..3], &[1, 2, 3]));
    assert_eq!(cutaway_candidates(0., 0., 5., 1., true), 1);
    assert_eq!(cutaway_candidates(0., 0., -2., 1., false), 0);
    assert_eq!(cutaway_candidates(0., 0., 10., 1., false), 0);
    assert_eq!(cutaway_candidates(0., 0., 0., 1., false), 4);
    cutaway_rays(0);
    assert_eq!(cutaway_candidates(0., 0., 0., 1., false), 0);
}
