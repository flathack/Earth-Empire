//! Seat-local fog for the original 100 by 100 scenarios. Water, the ford and
//! the plain use the same cell metric. Never use these cells for placement.
use earth_protocol::vision::{CELLS, EXPLORED, SIDE, UNKNOWN, VISIBLE, contact};

pub type Mask = [u8; CELLS];

fn cell(x: f64, z: f64) -> Option<(usize, usize)> {
    let coordinate = |v: f64| ((v + 50.).floor() as usize).min(SIDE - 1);
    (x.is_finite() && z.is_finite()).then(|| (coordinate(x), coordinate(z)))
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn vision_index(x: f64, z: f64) -> usize {
    cell(x, z).map_or(CELLS, |(x, z)| z * SIDE + x)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn vision_access(level: u8, own: bool, planned: bool, memory: bool) -> u8 {
    contact(level, own, planned, memory) as u8
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn vision_covers(x: f64, z: f64, tx: f64, tz: f64, radius: u32) -> bool {
    let (Some((x, z)), Some((tx, tz))) = (cell(x, z), cell(tx, tz)) else {
        return false;
    };
    let radius = radius.min(2 * SIDE as u32) as usize;
    x.abs_diff(tx).pow(2) + z.abs_diff(tz).pow(2) <= radius * radius
}

/// Demote last tick's sight before adding any living scouts. A revealed map
/// changes terrain only. Existing exploration remains independent per seat.
pub fn begin(mask: &mut Mask, previous: bool, revealed: bool) {
    if !previous {
        mask.fill(if revealed { EXPLORED } else { UNKNOWN });
        return;
    }
    for value in mask {
        *value = match *value {
            VISIBLE | EXPLORED => EXPLORED,
            _ => UNKNOWN,
        };
    }
}

pub fn reveal(mask: &mut Mask, x: f64, z: f64, radius: u32) {
    let Some((x, z)) = cell(x, z) else { return };
    let radius = radius.min(2 * SIDE as u32) as usize;
    for row in z.saturating_sub(radius)..=(z + radius).min(SIDE - 1) {
        let half = (radius * radius - row.abs_diff(z).pow(2)).isqrt();
        let start = row * SIDE + x.saturating_sub(half);
        let end = row * SIDE + (x + half + 1).min(SIDE);
        mask[start..end].fill(VISIBLE);
    }
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::RefCell;
    thread_local! {
        static MASK: RefCell<Mask> = const { RefCell::new([UNKNOWN;CELLS]) };
    }

    // One scratch buffer. The server copies a complete mask in and out
    // synchronously per seat and retains no references across calls.
    #[unsafe(no_mangle)]
    pub extern "C" fn vision_buffer() -> *mut u8 {
        MASK.with_borrow_mut(|grid| grid.as_mut_ptr())
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn vision_begin(previous: bool, revealed: bool) {
        MASK.with_borrow_mut(|grid| begin(grid, previous, revealed))
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn vision_reveal(x: f64, z: f64, radius: u32) {
        MASK.with_borrow_mut(|grid| reveal(grid, x, z, radius))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn target_and_mask_match_at_edges_and_across_water() {
        for (x, z, r) in [
            (-50., 0., 17),
            (50., 50., 12),
            (20., 6., 12),
            (0., -6., 12),
            (-0.1, 0.1, 18),
        ] {
            let mut mask = [UNKNOWN; CELLS];
            reveal(&mut mask, x, z, r);
            for (i, &value) in mask.iter().enumerate() {
                let tx = (i % SIDE) as f64 - 50.;
                let tz = (i / SIDE) as f64 - 50.;
                assert_eq!(value == VISIBLE, vision_covers(x, z, tx, tz, r));
            }
        }
        assert!(!vision_covers(f64::NAN, 0., 0., 0., 12));
        assert_eq!(vision_index(f64::INFINITY, 0.), CELLS);
    }

    #[test]
    fn losing_the_last_scout_leaves_exploration_only() {
        let mut mask = [UNKNOWN; CELLS];
        reveal(&mut mask, 20., 6., 12);
        assert_eq!(mask.iter().filter(|&&b| b == VISIBLE).count(), 441);
        begin(&mut mask, true, false);
        assert_eq!(mask.iter().filter(|&&b| b == EXPLORED).count(), 441);
        assert!(!mask.contains(&VISIBLE));
        begin(&mut mask, false, false);
        assert_eq!(mask, [UNKNOWN; CELLS]);
        begin(&mut mask, false, true);
        assert_eq!(mask, [EXPLORED; CELLS]);
    }
}
