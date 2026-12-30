//! Render-only mount gait. Phase is measured in strides, independent of tick rate.
//! The first half of each stride keeps the foot fixed relative to the ground.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn hoof_offset(phase: f64) -> f64 {
    let t = phase.rem_euclid(1.0);
    let s = (2.0 * t - 1.0).max(0.0);
    0.25 - t + s * s * (3.0 - 2.0 * s)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn hoof_lift(phase: f64) -> f64 {
    let s = (2.0 * phase.rem_euclid(1.0) - 1.0).max(0.0);
    (4.0 * s * (1.0 - s)).powi(2)
}

/// Keep the current mesh through a small zoom reversal. Reduced graphics
/// skips the closest tier, including small buckles and other fittings.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn mount_detail(distance: f64, previous: u32, lite: bool) -> u32 {
    let near = if previous == 0 { 24.0 } else { 21.0 };
    let far = match (lite, previous == 2) {
        (true, true) => 28.0,
        (true, false) => 32.0,
        (false, true) => 50.0,
        (false, false) => 56.0,
    };
    if !distance.is_finite() || distance > far {
        2
    } else if !lite && distance < near {
        0
    } else {
        1
    }
}

/// PlaneGeometry splits each quad along the (1,0) to (0,1) diagonal.
/// Sampling the two triangles avoids a floating foot on a non-planar quad.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn ground_triangle(u: f64, v: f64, a: f64, b: f64, c: f64, d: f64) -> f64 {
    if u + v <= 1.0 {
        a + u * (b - a) + v * (c - a)
    } else {
        d + (1.0 - u) * (c - d) + (1.0 - v) * (b - d)
    }
}

/// Bound visual tilt at cliffs. This does not affect navigation or hit tests.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn mount_incline(rise: f64, run: f64) -> f64 {
    if !rise.is_finite() || !run.is_finite() || run <= 0.0 {
        return 0.0;
    }
    (rise / run).clamp(-0.45, 0.45).atan()
}

/// Convert the residual world-space gap into travel along the rig's local
/// up axis. Limit extension when straddling a cliff or a sharp ridge.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn hoof_adjustment(gap: f64, vertical: f64, length: f64) -> f64 {
    if !gap.is_finite()
        || !vertical.is_finite()
        || vertical <= 0.0
        || !length.is_finite()
        || length <= 0.0
    {
        return 0.0;
    }
    let limit = length * 0.22;
    (gap / vertical).clamp(-limit, limit)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn feet_follow_both_triangles_and_the_shared_edge() {
        let surface = |u, v| ground_triangle(u, v, 0.0, 2.0, 4.0, 10.0);
        assert_eq!(surface(0.25, 0.25), 1.5);
        assert_eq!(surface(0.75, 0.75), 6.5);
        assert_eq!(surface(0.5, 0.5), 3.0);
        assert_eq!(surface(1.0, 1.0), 10.0);
        assert_eq!(mount_incline(-1.0, 4.0), -mount_incline(1.0, 4.0));
        assert!(mount_incline(200.0, 1.0) < 0.43);
        assert_eq!(mount_incline(f64::NAN, 1.0), 0.0);
        assert_eq!(hoof_adjustment(0.05, 0.5, 1.0), 0.1);
        assert_eq!(hoof_adjustment(-4.0, 1.0, 1.0), -0.22);
        assert_eq!(hoof_adjustment(1.0, 0.0, 1.0), 0.0);
    }

    #[test]
    fn zoom_reversals_hold_the_current_mesh() {
        for (lite, far) in [(false, 53.0), (true, 30.0)] {
            assert_eq!(mount_detail(far, 1, lite), 1);
            assert_eq!(mount_detail(far, 2, lite), 2);
            assert_eq!(mount_detail(70.0, 0, lite), 2);
            assert_eq!(mount_detail(7.0, 2, lite), u32::from(lite));
        }
        assert_eq!(mount_detail(22.0, 0, false), 0);
        assert_eq!(mount_detail(22.0, 1, false), 1);
        assert_eq!(mount_detail(24.0, 0, false), 1);
    }

    #[test]
    fn stance_cancels_travel_and_swing_clears_ground() {
        for i in 0..=100 {
            let t = f64::from(i) / 100.0;
            if t <= 0.5 {
                assert!((hoof_offset(t) + t - 0.25).abs() < 1e-12);
                assert_eq!(hoof_lift(t), 0.0);
            } else if t < 1.0 {
                assert!(hoof_lift(t) > 0.0 && hoof_lift(t) <= 1.0);
            }
            assert!((hoof_offset(t) - hoof_offset(t - 1.0)).abs() < 1e-12);
        }
        assert_eq!(hoof_lift(0.75), 1.0);
    }
}
