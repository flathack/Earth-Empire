//! Automatic ranks for ordinary move and patrol orders without a heading.
use crate::navigation::Point;

pub const MAX_GROUP: usize = 200;

/// Fill in stable entity order. The caller still checks each destination
/// against walkable terrain and falls back to the clicked point if needed.
pub fn layout(out: &mut [Point], [mut x, mut z]: Point, modern: bool, river: bool, width: f64) {
    let count = out.len();
    if count == 0 {
        return;
    }
    let gap = if modern { 1.65 } else { 1.25 };
    let bridge = modern && river && z.abs() < 4.;
    let square = (count as f64).sqrt().ceil() as usize;
    let columns = if bridge { square.min(6) } else { square };
    let rows = count.div_ceil(columns);
    let half_rows = (rows - 1) as f64 / 2.;
    if modern {
        let half = width / 2.;
        let limit = (if bridge { 4.95 } else { half }) - (columns - 1) as f64 * gap / 2.;
        x = x.clamp(-limit, limit);
        let dz = gap * half_rows;
        if !river {
            z = z.clamp(-half + dz, half - dz);
        } else if !bridge {
            z = z.abs().clamp(4. + dz, 50. - dz).copysign(z);
        }
    }
    for (row, rank) in out.chunks_mut(columns).enumerate() {
        let half_rank = (rank.len() - 1) as f64 / 2.;
        for (col, point) in rank.iter_mut().enumerate() {
            *point = [
                x + gap * (col as f64 - half_rank),
                z + gap * (row as f64 - half_rows),
            ];
        }
    }
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::RefCell;
    thread_local! {
        static SLOTS: RefCell<[Point;MAX_GROUP]> = const { RefCell::new([[0.;2];MAX_GROUP]) };
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn march_formation(
        count: usize,
        x: f64,
        z: f64,
        modern: bool,
        river: bool,
        width: f64,
    ) -> *const f64 {
        if !(1..=MAX_GROUP).contains(&count)
            || !width.is_finite()
            || width < 100.
            || !x.is_finite()
            || !z.is_finite()
        {
            return std::ptr::null();
        }
        SLOTS.with_borrow_mut(|out| {
            layout(&mut out[..count], [x, z], modern, river, width);
            out.as_ptr().cast()
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn short_final_rank_centres_on_the_group() {
        let mut points = [[0.; 2]; 7];
        layout(&mut points, [0., 0.], true, false, 100.);
        assert_eq!(points[0], [-1.65, -1.65]);
        assert_eq!(points[6], [0., 1.65]);
    }
    #[test]
    fn six_abreast_only_inside_the_crossing() {
        let mut points = [[0.; 2]; MAX_GROUP];
        layout(&mut points, [4.99, 0.], true, true, 100.);
        assert!(points.iter().all(|p| p[0].abs() < 5.));
        assert_eq!(points[0][1], points[5][1]);
        assert!(points[6][1] > points[5][1]);
        layout(&mut points, [49., -4.], true, true, 100.);
        assert!(points.iter().all(|p| p[0] <= 50. && p[1] <= -4.));
        assert_eq!(points[0][1], points[14][1]);
    }
}
