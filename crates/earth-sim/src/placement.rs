//! Free placement uses the exact hit point, independent of fog cells or
//! terrain mesh resolution. The caller supplies only relevant obstacles.

/// Preserve the existing scenario border and dry strip on both riverbanks.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn site_allowed(x: f64, z: f64, river: bool) -> bool {
    x.is_finite() && z.is_finite() && x.abs() <= 48. && z.abs() <= 48. && (!river || z.abs() >= 6.)
}

/// A tangent footprint is legal. Buildings and deposits need an extra
/// quarter metre, units use their actual collision radius.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn site_overlaps(dx: f64, dz: f64, radius: f64, other: f64, unit: bool) -> bool {
    dx.hypot(dz) < other + radius + if unit { 0. } else { 0.25 }
}

// A walkable runway reserves construction space independently of the solid
// circular terminal. The aircraft taxi axis runs east-west at local z=1.06.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn runway_overlap(dx: f64, dz: f64, radius: f64, other_strip: bool) -> bool {
    let (half_x, half_z, offset, clearance) = if other_strip {
        (20., 1.6, 0., 0.25)
    } else {
        (10., 0.8, 1.06, radius + 0.25)
    };
    (dx.abs() - half_x)
        .max(0.)
        .hypot(((dz - offset).abs() - half_z).max(0.))
        < clearance
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn exact_border_and_shore() {
        assert!(site_allowed(47.99991, 6.00001, true));
        assert!(!site_allowed(48.00001, 6.00001, true));
        assert!(!site_allowed(-2.12345, -5.99999, true));
        assert!(site_allowed(-2.12345, -5.99999, false));
        assert!(!site_allowed(f64::NAN, 0., false));
        assert!(!site_allowed(0., f64::INFINITY, false));
    }
    #[test]
    fn fractions_change_the_collision_result() {
        assert!(site_overlaps(3.54999, 0., 1.65, 1.65, false));
        assert!(!site_overlaps(3.55, 0., 1.65, 1.65, false));
        assert!(!site_overlaps(2., 0., 1.65, 0.35, true));
    }
}
