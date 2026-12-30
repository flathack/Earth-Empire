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
