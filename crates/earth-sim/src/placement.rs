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
    dx.hypot(dz) < site_distance(radius, other, unit)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn site_distance(radius: f64, other: f64, unit: bool) -> f64 {
    other + radius + if unit { 0. } else { 0.25 }
}

// Keep the edge by the hangar fixed. The remaining width grows away from it.
#[derive(Clone, Copy)]
pub(crate) struct Runway {
    pub half: f64,
    pub width: f64,
    pub center: f64,
}
impl Runway {
    pub(crate) fn new(revision: u32) -> Self {
        if revision == 4 {
            Self {
                half: 50.,
                width: 8.,
                center: 4.26,
            }
        } else {
            Self {
                half: 10.,
                width: 1.6,
                center: 1.06,
            }
        }
    }
    fn overlaps(self, dx: f64, dz: f64, radius: f64, other_strip: bool) -> bool {
        let (half_x, half_z, offset, clearance) = if other_strip {
            (2. * self.half, self.width, 0., 0.25)
        } else {
            (self.half, self.width / 2., self.center, radius + 0.25)
        };
        (dx.abs() - half_x)
            .max(0.)
            .hypot(((dz - offset).abs() - half_z).max(0.))
            < clearance
    }
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn runway_dimension(revision: u32, field: u32) -> f64 {
    let r = Runway::new(revision);
    match field {
        0 => 2. * r.half,
        1 => r.width,
        2 => r.center,
        _ => 0.,
    }
}

// A positive yaw rotates local +X towards world -Z, as in the renderer.
// The origin is the terminal, not the centre of the runway.
struct Strip {
    layout: Runway,
    sin: f64,
    cos: f64,
}

impl Strip {
    fn new(yaw: f64, revision: u32) -> Self {
        use std::f64::consts::{FRAC_PI_2, PI};
        // Keep axis-aligned tangencies exact at quarter turns.
        let (sin, cos) = if yaw.abs() == FRAC_PI_2 {
            (yaw.signum(), 0.)
        } else if yaw.abs() == PI {
            (0., -1.)
        } else {
            yaw.sin_cos()
        };
        Self {
            sin,
            cos,
            layout: Runway::new(revision),
        }
    }

    fn local(&self, x: f64, z: f64) -> (f64, f64) {
        (self.cos * x - self.sin * z, self.sin * x + self.cos * z)
    }

    fn corners(&self, x: f64, z: f64) -> [(f64, f64); 4] {
        let h = self.layout.half;
        let end = 0.26 + self.layout.width;
        [(-h, 0.26), (-h, end), (h, 0.26), (h, end)].map(|(u, v)| {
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
        let separated = local.iter().all(|&(u, _)| u > self.layout.half)
            || local.iter().all(|&(u, _)| u < -self.layout.half)
            || local.iter().all(|&(_, v)| v > 0.26 + self.layout.width)
            || local.iter().all(|&(_, v)| v < 0.26);
        let close = local
            .iter()
            .any(|&(u, v)| self.layout.overlaps(u, v, 0., false));
        (separated, close)
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn runway_circle(dx: f64, dz: f64, yaw: f64, radius: f64, revision: u32) -> bool {
    let strip = Strip::new(yaw, revision);
    let (u, v) = strip.local(dx, dz);
    strip.layout.overlaps(u, v, radius, false)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn runway_pair(dx: f64, dz: f64, yaw: f64, other_yaw: f64, revision: u32) -> bool {
    let a = Strip::new(yaw, revision);
    if yaw == other_yaw {
        let (u, v) = a.local(dx, dz);
        return a.layout.overlaps(u, v, 0., true);
    }
    let b = Strip::new(other_yaw, revision);
    let (sep_a, near_a) = a.separation(b.corners(dx, dz));
    let (sep_b, near_b) = b.separation(a.corners(-dx, -dz));
    // Crossing strips need not contain any of each other's corners.
    near_a || near_b || !(sep_a || sep_b)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn runway_land(x: f64, z: f64, yaw: f64, river: bool) -> bool {
    yaw.abs() <= std::f64::consts::PI
        && Strip::new(yaw, 3)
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
        assert!(runway_circle(1.06, -9., FRAC_PI_2, 0.5, 3));
        assert!(!runway_circle(1.06, -9., -FRAC_PI_2, 0.5, 3));
        assert!(!runway_circle(1.06, 10.75, FRAC_PI_2, 0.5, 3));
        assert!(runway_circle(1.06, 10.74999, FRAC_PI_2, 0.5, 3));
        assert!(runway_circle(9., -1.06, PI, 0., 3));
        assert!(!runway_circle(9., 1.06, PI, 0., 3));
        for yaw in [-2.57, -1.1, 0., 0.45, 2.71] {
            for (x, z) in Strip::new(yaw, 3).corners(0., 0.) {
                assert!(runway_circle(x, z, yaw, 0., 3));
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
            assert_eq!(runway_pair(x, z, 0., other, 3), expected, "{x} {z}");
            assert_eq!(runway_pair(-x, -z, other, 0., 3), expected);
        }
    }

    #[test]
    fn continental_runways_keep_clearance_on_rotated_edges() {
        use std::f64::consts::FRAC_PI_2;
        assert!(runway_circle(4.26, -50.74, FRAC_PI_2, 0.5, 4));
        assert!(!runway_circle(4.26, -50.75, FRAC_PI_2, 0.5, 4));
        assert!(runway_pair(34., 38., 0., FRAC_PI_2, 4));
        assert!(!runway_pair(34., 38., 0., FRAC_PI_2, 3));
        assert!(!runway_pair(0., 8.25, 0., 0., 4));
        assert!(runway_pair(0., 8.249, 0., 0., 4));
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
