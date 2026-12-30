//! Visual wall joints in metres. Only the local mesh changes, never the
//! building footprint, gate passage or free world coordinates.
use super::{KIND_GATE, KIND_TOWER, KIND_WALL};

/// Distance from this wall centre to its seam on the selected side.
/// Zero excludes neighbours across a gap, off axis or inside a pier.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn wall_joint(kind: u32, along: f64, across: f64) -> f64 {
    let d = along.abs();
    if !(-0.18..=0.18).contains(&across) {
        return 0.;
    }
    match kind {
        KIND_WALL if (0.99..=2.001).contains(&d) => d / 2.,
        KIND_GATE if (1.49..=2.55).contains(&d) => d - 1.36,
        KIND_TOWER if (0.99..=2.22).contains(&d) => d - 0.88,
        _ => 0.,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn seams_follow_free_lengths_and_stop_at_piers() {
        for sign in [-1., 1.] {
            assert_eq!(wall_joint(KIND_WALL, sign * 1.713, 0.), 1.713 / 2.);
            assert_eq!(wall_joint(KIND_GATE, sign * 1.5, 0.), 1.5 - 1.36);
            assert_eq!(wall_joint(KIND_TOWER, sign * 2.12, -0.18), 2.12 - 0.88);
            assert_eq!(wall_joint(KIND_GATE, sign * 1.35, 0.), 0.);
            assert_eq!(wall_joint(KIND_GATE, sign * 2.56, 0.), 0.);
            assert_eq!(wall_joint(KIND_WALL, sign * 2., 0.181), 0.);
            assert_eq!(wall_joint(KIND_WALL, sign * 3., 0.), 0.);
        }
    }
}
