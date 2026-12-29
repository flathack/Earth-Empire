//! Candidate order for land gathering. The host resolves ownership, sight,
//! mine reservations and navigation against the current worker's world.
use crate::navigation::Point;

// World coordinates followed by an exact JS integer (entity ID,
// ignored for depots). On output the first column holds distance².
pub type Site = [f64; 3];

/// Preserve simulation order on a tie. Unlike a replacement source, a depot
/// has no search radius and only the nearest result is needed per path try.
pub fn nearest_depot([x, z]: Point, sites: &[Site]) -> Option<usize> {
    let mut best = None;
    let mut min = f64::INFINITY;
    for (i, &[sx, sz, _]) in sites.iter().enumerate() {
        let d = (sx - x).powi(2) + (sz - z).powi(2);
        if d < min {
            min = d;
            best = Some(i);
        }
    }
    best
}

/// Distances are relative to the exhausted source, not the worker. Return
/// a sorted prefix so the host can try paths lazily in deterministic order.
pub fn rank_sources([x, z]: Point, sites: &mut [Site]) -> usize {
    let mut count = 0;
    for i in 0..sites.len() {
        let [sx, sz, id] = sites[i];
        let d = (sx - x).powi(2) + (sz - z).powi(2);
        if d <= 12. * 12. {
            sites[count] = [d, 0., id];
            count += 1;
        }
    }
    sites[..count]
        .sort_unstable_by(|a, b| a[0].total_cmp(&b[0]).then_with(|| a[2].total_cmp(&b[2])));
    count
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::RefCell;
    thread_local! {
        static SITES: RefCell<Vec<Site>> = const { RefCell::new(Vec::new()) };
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn haul_buffer(count: usize) -> *mut f64 {
        SITES.with_borrow_mut(|sites| {
            sites.resize(count, [0.; 3]);
            sites.as_mut_ptr().cast()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn haul_depot(x: f64, z: f64) -> i32 {
        SITES.with_borrow(|sites| nearest_depot([x, z], sites).map_or(-1, |i| i as i32))
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn haul_sources(x: f64, z: f64) -> usize {
        SITES.with_borrow_mut(|sites| rank_sources([x, z], sites))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exact_boundary_and_ties_at_fractional_positions() {
        let mut sites = [
            [12.251, 1., 1.],
            [12.25, 1., 4.],
            [0.25, -11., 2.],
            [0.26, 1., 8.],
        ];
        let origin = [0.25, 1.];
        assert_eq!(nearest_depot(origin, &sites[..3]), Some(1));
        assert_eq!(nearest_depot(origin, &sites[..1]), Some(0));
        assert_eq!(nearest_depot(origin, &[]), None);
        assert_eq!(rank_sources(origin, &mut sites), 3);
        assert_eq!(
            sites[..3].iter().map(|s| s[2]).collect::<Vec<_>>(),
            [8., 2., 4.]
        );
    }
}
