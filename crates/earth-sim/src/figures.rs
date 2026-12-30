//! Visual proportions only. Selection, collision and all orders keep their
//! simulation coordinates. Columns are stature, hips, waist, chest, depth,
//! sleeve and shoulder joint span. Factors relative to the reference rig.
const FIT: [[f64; 7]; 6] = [
    [1.035, 1.02, 1.04, 1.04, 1.03, 1.06, 1.04],
    [1.01, 0.94, 0.91, 0.94, 0.92, 0.89, 0.95],
    [0.98, 1.04, 1.09, 1.02, 1.08, 1.05, 1.03],
    [0.945, 1.02, 0.89, 0.88, 0.93, 0.86, 0.90],
    [0.985, 0.99, 0.93, 0.91, 0.96, 0.91, 0.92],
    [1.06, 0.98, 0.97, 0.98, 0.94, 0.95, 0.98],
];
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn figure_fit(variant: u32, part: u32) -> f64 {
    FIT.get(variant as usize)
        .and_then(|row| row.get(part as usize))
        .copied()
        .unwrap_or(1.)
}

// Preset IDs follow the original project catalogue. Only apply the cut in
// its period. In particular do not dress a copper-age start in Inca regalia.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn figure_textile(heritage: u32, epoch: u32) -> u32 {
    match (heritage, epoch) {
        (1, 3..=4) => 1,
        (6, 4..=5) => 2,
        (2, 6..=7) => 3,
        _ => 0,
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn fit_is_bounded_and_textiles_do_not_cross_periods() {
        for i in 0..6 {
            for j in 0..7 {
                assert!((0.85..=1.1).contains(&figure_fit(i, j)));
            }
        }
        assert_eq!(figure_fit(6, 0), 1.);
        assert_eq!(figure_fit(1, 7), 1.);
        for (nation, first, cloth) in [(1, 3, 1), (6, 4, 2), (2, 6, 3)] {
            for age in 1..=15 {
                assert_eq!(
                    figure_textile(nation, age),
                    if (first..=first + 1).contains(&age) {
                        cloth
                    } else {
                        0
                    }
                );
            }
        }
        assert_eq!(figure_textile(0, 4), 0);
    }
}
