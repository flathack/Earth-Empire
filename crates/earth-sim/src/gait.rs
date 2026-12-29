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

#[cfg(test)]
mod tests {
    use super::*;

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
