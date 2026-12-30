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

// A positive yaw rotates local +X towards world -Z, as in the renderer.
// The origin is the terminal, not the centre of the runway.
struct Strip {
    sin: f64,
    cos: f64,
}

impl Strip {
    fn new(yaw: f64) -> Self {
        use std::f64::consts::{FRAC_PI_2, PI};
        // Keep axis-aligned tangencies exact at quarter turns.
        let (sin, cos) = if yaw.abs() == FRAC_PI_2 {
            (yaw.signum(), 0.)
        } else if yaw.abs() == PI {
            (0., -1.)
        } else {
            yaw.sin_cos()
        };
        Self { sin, cos }
    }

    fn local(&self, x: f64, z: f64) -> (f64, f64) {
        (self.cos * x - self.sin * z, self.sin * x + self.cos * z)
    }

    fn corners(&self, x: f64, z: f64) -> [(f64, f64); 4] {
        [(-10., 0.26), (-10., 1.86), (10., 0.26), (10., 1.86)].map(|(u, v)| {
            (
                x + (self.cos * u + self.sin * v),
                z + (self.cos * v - self.sin * u),
            )
        })
    }

    fn separation(&self, corners: [(f64, f64); 4]) -> (bool, bool) {
        let local = corners.map(|(x, z)| self.local(x, z));
        // A separating axis proves the rectangles disjoint. A corner
        // inside the clearance band still blocks construction.
        let separated = local.iter().all(|&(u, _)| u > 10.)
            || local.iter().all(|&(u, _)| u < -10.)
            || local.iter().all(|&(_, v)| v > 1.86)
            || local.iter().all(|&(_, v)| v < 0.26);
        let close = local.iter().any(|&(u, v)| runway_overlap(u, v, 0., false));
        (separated, close)
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn runway_circle(dx: f64, dz: f64, yaw: f64, radius: f64) -> bool {
    let (u, v) = Strip::new(yaw).local(dx, dz);
    runway_overlap(u, v, radius, false)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn runway_pair(dx: f64, dz: f64, yaw: f64, other_yaw: f64) -> bool {
    let a = Strip::new(yaw);
    if yaw == other_yaw {
        let (u, v) = a.local(dx, dz);
        return runway_overlap(u, v, 0., true);
    }
    let b = Strip::new(other_yaw);
    let (sep_a, near_a) = a.separation(b.corners(dx, dz));
    let (sep_b, near_b) = b.separation(a.corners(-dx, -dz));
    // Crossing strips need not contain any of each other's corners.
    near_a || near_b || !(sep_a || sep_b)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn runway_land(x: f64, z: f64, yaw: f64, river: bool) -> bool {
    yaw.abs() <= std::f64::consts::PI
        && Strip::new(yaw)
            .corners(x, z)
            .iter()
            .all(|&(u, v)| u.abs() <= 50. && v.abs() <= 50. && (!river || v * z.signum() >= 4.))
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

    #[test]
    fn strip_guard_distinguishes_terminal_and_runway() {
        use std::f64::consts::{FRAC_PI_2, PI};
        assert!(runway_circle(1.06, -9., FRAC_PI_2, 0.5));
        assert!(!runway_circle(1.06, -9., -FRAC_PI_2, 0.5));
        assert!(!runway_circle(1.06, 10.75, FRAC_PI_2, 0.5));
        assert!(runway_circle(1.06, 10.74999, FRAC_PI_2, 0.5));
        assert!(runway_circle(9., -1.06, PI, 0.));
        assert!(!runway_circle(9., 1.06, PI, 0.));
        for yaw in [-2.57, -1.1, 0., 0.45, 2.71] {
            for (x, z) in Strip::new(yaw).corners(0., 0.) {
                assert!(runway_circle(x, z, yaw, 0.));
            }
        }
    }

    #[test]
    fn strip_pairs_cross_and_allow_diagonal_clearance() {
        use std::f64::consts::FRAC_PI_2;
        for (x, z, other, expected) in [
            (8., 7., FRAC_PI_2, true),
            (8., -7., FRAC_PI_2, true),
            (9.94, 12.06, FRAC_PI_2, false), // 0.2 per axis, sqrt(0.08) at the corner
            (9.84, 11.96, FRAC_PI_2, true),
            (9.99, 2., FRAC_PI_2, false),
            (9.9899, 2., FRAC_PI_2, true),
            (20.25, 0., 0., false),
            (20.2499, 0., 0., true),
            (1., 1., 0.81, true),
            (14., 14., 0.81, false),
        ] {
            assert_eq!(runway_pair(x, z, 0., other), expected, "{x} {z}");
            assert_eq!(runway_pair(-x, -z, other, 0.), expected);
        }
    }

    #[test]
    fn strip_stays_on_land_along_its_whole_length() {
        use std::f64::consts::{FRAC_PI_2, PI};
        assert!(runway_land(40., 7.2, 0., true));
        assert!(!runway_land(40.001, 7.2, 0., true));
        assert!(runway_land(46., 14., FRAC_PI_2, true));
        assert!(!runway_land(46., 13.99, FRAC_PI_2, true));
        assert!(runway_land(46., -14., FRAC_PI_2, true));
        assert!(!runway_land(46., -13.99, FRAC_PI_2, true));
        assert!(!runway_land(0., 0., FRAC_PI_2, true));
        assert!(runway_land(0., 0., FRAC_PI_2, false));
        assert!(!runway_land(0., 0., PI + 0.01, false));
        assert!(!runway_land(f64::NAN, 10., 0., false));
    }
}
