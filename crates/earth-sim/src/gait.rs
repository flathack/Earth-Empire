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

#[cfg(test)]
mod tests {
    use super::*;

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
