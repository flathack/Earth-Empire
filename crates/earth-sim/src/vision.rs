//! Seat-local fog. Project the entire world onto the fixed mask, keeping
//! sight radii in metres. Never use these cells for placement.
use earth_protocol::vision::{CELLS, EXPLORED, SIDE, UNKNOWN, VISIBLE, contact};

pub mod contacts;
pub mod targets;
pub type Mask = [u8; CELLS];

/// River-1 measures from the occupied cell. Footprint and elevation do not
/// extend this range. Preserve old replays until reference distances exist.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn vision_radius(building: bool, town: bool, extra: u32) -> u32 {
    if !building {
        return 12;
    }
    extra.saturating_add(if town { 17 } else { 12 })
}

fn cell(x: f64, z: f64, width: u32) -> Option<(usize, usize)> {
    if width == 0 {
        return None;
    }
    let scale = SIDE as f64 / f64::from(width);
    let coordinate = |v: f64| ((v * scale + SIDE as f64 / 2.).floor() as usize).min(SIDE - 1);
    (x.is_finite() && z.is_finite()).then(|| (coordinate(x), coordinate(z)))
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn vision_index(x: f64, z: f64, width: u32) -> usize {
    cell(x, z, width).map_or(CELLS, |(x, z)| z * SIDE + x)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn vision_access(level: u8, own: bool, planned: bool, memory: bool) -> u8 {
    contact(level, own, planned, memory) as u8
}

// Only squared cell distances are integral. Rounding the radius first
// would hide diagonal contacts within the actual viewing distance.
fn radius_squared(radius: u32, width: u32) -> usize {
    let scaled = u64::from(radius.min(u32::from(u16::MAX))) * SIDE as u64;
    (scaled.pow(2) / u64::from(width).pow(2)).min((2 * SIDE).pow(2) as u64) as usize
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn vision_covers(x: f64, z: f64, tx: f64, tz: f64, radius: u32, width: u32) -> bool {
    let (Some((x, z)), Some((tx, tz))) = (cell(x, z, width), cell(tx, tz, width)) else {
        return false;
    };
    x.abs_diff(tx).pow(2) + z.abs_diff(tz).pow(2) <= radius_squared(radius, width)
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

pub fn reveal(mask: &mut Mask, x: f64, z: f64, radius: u32, width: u32) {
    paint(mask, x, z, radius, width, VISIBLE)
}

fn paint(mask: &mut Mask, x: f64, z: f64, radius: u32, width: u32, level: u8) {
    let Some((x, z)) = cell(x, z, width) else {
        return;
    };
    let squared = radius_squared(radius, width);
    let radius = squared.isqrt();
    for row in z.saturating_sub(radius)..=(z + radius).min(SIDE - 1) {
        let half = (squared - row.abs_diff(z).pow(2)).isqrt();
        let start = row * SIDE + x.saturating_sub(half);
        let end = row * SIDE + (x + half + 1).min(SIDE);
        if level == VISIBLE {
            mask[start..end].fill(VISIBLE);
        } else {
            for v in &mut mask[start..end] {
                if *v == UNKNOWN {
                    *v = EXPLORED;
                }
            }
        }
    }
}

#[cfg(target_arch = "wasm32")]
pub(crate) use wasm::with_mask;

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::RefCell;
    thread_local! {
        static SHORE_CONTACTS: RefCell<contacts::Contacts> = RefCell::default();
        static SHORE_MASK: RefCell<Mask> = const { RefCell::new([UNKNOWN;CELLS]) };
        static DETECTORS: RefCell<contacts::Contacts> = RefCell::default();
        static TARGETS: RefCell<Vec<[f64;4]>> = const { RefCell::new(Vec::new()) };
        static ACCESS: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
        static CONTACTS: RefCell<contacts::Contacts> = RefCell::default();
        static MASK: RefCell<Mask> = const { RefCell::new([UNKNOWN;CELLS]) };
    }

    // Path requests may run between broadcasts for different seats. Never
    // replace their contact index, sonar contacts or exploration history.
    #[unsafe(no_mangle)]
    pub extern "C" fn shore_sight_reset(width: u32, exact: bool) {
        if exact {
            SHORE_CONTACTS.with_borrow_mut(|c| c.reset(width))
        } else {
            SHORE_MASK.with_borrow_mut(|m| m.fill(UNKNOWN))
        }
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn shore_sight_add(x: f64, z: f64, radius: u32, width: u32, exact: bool) {
        if exact {
            SHORE_CONTACTS.with_borrow_mut(|c| c.add(x, z, radius, None))
        } else {
            SHORE_MASK.with_borrow_mut(|m| reveal(m, x, z, radius, width))
        }
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn shore_visible(
        x: f64,
        z: f64,
        width: u32,
        exact: bool,
        arena: bool,
        housing: u32,
    ) -> bool {
        if exact {
            SHORE_CONTACTS.with_borrow(|c| c.sees_site(x, z, arena, housing))
        } else {
            SHORE_MASK.with_borrow(|m| m.get(vision_index(x, z, width)) == Some(&VISIBLE))
        }
    }

    // Independent scratch space so a detection pass never replaces the
    // normal line-of-sight index or paints extra terrain into the fog.
    #[unsafe(no_mangle)]
    pub extern "C" fn detection_reset(width: u32) {
        DETECTORS.with_borrow_mut(|c| c.reset(width))
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn detection_add(x: f64, z: f64, radius: u32) {
        DETECTORS.with_borrow_mut(|c| c.add(x, z, radius, None))
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn detection_sees(x: f64, z: f64) -> bool {
        DETECTORS.with_borrow(|c| c.sees(x, z))
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn sight_targets(count: usize) -> *mut [f64; 4] {
        TARGETS.with_borrow_mut(|targets| {
            targets.resize(count, [0.; 4]);
            targets.as_mut_ptr()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn sight_classify(seat: u32) -> *const u8 {
        ACCESS.with_borrow_mut(|out| {
            TARGETS.with_borrow(|rows| CONTACTS.with_borrow(|c| c.classify(rows, seat, out)));
            out.as_ptr()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn sight_reset(width: u32) {
        CONTACTS.with_borrow_mut(|c| c.reset(width))
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn sight_add(x: f64, z: f64, radius: u32, paint: bool) {
        CONTACTS
            .with_borrow_mut(|c| MASK.with_borrow_mut(|m| c.add(x, z, radius, paint.then_some(m))))
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn sight_access(
        x: f64,
        z: f64,
        own: bool,
        planned: bool,
        memory: bool,
        explored: bool,
        arena: bool,
        housing: u32,
    ) -> u8 {
        let level = if own || planned {
            UNKNOWN
        } else if CONTACTS.with_borrow(|c| c.sees_site(x, z, arena, housing)) {
            VISIBLE
        } else if memory && explored {
            EXPLORED
        } else {
            UNKNOWN
        };
        contact(level, own, planned, memory) as u8
    }

    pub(crate) fn with_mask<T>(f: impl FnOnce(&Mask) -> T) -> T {
        MASK.with_borrow(f)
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
    pub extern "C" fn vision_explore(x: f64, z: f64, radius: u32, width: u32) {
        MASK.with_borrow_mut(|grid| paint(grid, x, z, radius, width, EXPLORED))
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn vision_reveal(x: f64, z: f64, radius: u32, width: u32) {
        MASK.with_borrow_mut(|grid| reveal(grid, x, z, radius, width))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn terrain_only_preserves_contacts_and_scales_to_large_maps() {
        for width in [100, 1024] {
            let mut mask = [UNKNOWN; CELLS];
            reveal(&mut mask, 0., 0., 12, width);
            paint(&mut mask, 0., 0., 50, width, EXPLORED);
            assert_eq!(mask[vision_index(0., 0., width)], VISIBLE);
            assert_eq!(mask[vision_index(45., 0., width)], EXPLORED);
            assert_eq!(mask[vision_index(-49., -49., width)], UNKNOWN);
        }
    }
    #[test]
    fn building_research_applies_to_the_owner_and_leaves_scouts_unchanged() {
        for town in [false, true] {
            for bonus in 0..=3 {
                let r = vision_radius(true, town, bonus);
                assert_eq!(r, if town { 17 } else { 12 } + bonus);
                assert_eq!(vision_radius(false, town, bonus), 12);
                let mut mask = [UNKNOWN; CELLS];
                reveal(&mut mask, 0.99, -0.01, r, 100);
                assert_eq!(mask[49 * SIDE + 50 + r as usize], VISIBLE);
                assert_eq!(mask[49 * SIDE + 51 + r as usize], UNKNOWN);
            }
        }
    }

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
            reveal(&mut mask, x, z, r, 100);
            for (i, &value) in mask.iter().enumerate() {
                let tx = (i % SIDE) as f64 - 50.;
                let tz = (i / SIDE) as f64 - 50.;
                assert_eq!(value == VISIBLE, vision_covers(x, z, tx, tz, r, 100));
            }
        }
        assert!(!vision_covers(f64::NAN, 0., 0., 0., 12, 100));
        assert_eq!(vision_index(f64::INFINITY, 0., 100), CELLS);
    }

    #[test]
    fn large_maps_keep_fractional_cell_radii_and_distinct_outer_contacts() {
        let mut mask = [UNKNOWN; CELLS];
        reveal(&mut mask, 150., 150., 12, 448);
        // Delta (2,1) cells is 10.02 m. Delta (2,2) cells is 12.67 m.
        for (x, z, expected) in [(159., 155., true), (159., 159., false), (190., 150., false)] {
            assert_eq!(vision_covers(150., 150., x, z, 12, 448), expected);
            assert_eq!(mask[vision_index(x, z, 448)] == VISIBLE, expected);
        }
        assert_eq!(vision_index(0., 0., 0), CELLS);
        assert!(!vision_covers(0., 0., 0., 0., 12, 0));
    }

    #[test]
    fn losing_the_last_scout_leaves_exploration_only() {
        let mut mask = [UNKNOWN; CELLS];
        reveal(&mut mask, 20., 6., 12, 100);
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
