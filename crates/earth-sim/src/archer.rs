//! Visual bow cycle after a visible server shot. No projectile or damage
//! timing is inferred from the pose. An order alone never releases a shot.
fn smooth(t: f64) -> f64 {
    let t = t.clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn bow_draw(phase: f64, aiming: bool) -> f64 {
    if !phase.is_finite() || phase < 0.0 {
        return 0.0;
    }
    if phase < 0.14 {
        return 1.0 - smooth(phase / 0.14);
    }
    if aiming {
        smooth((phase - 0.34) / 0.58)
    } else {
        0.0
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn bow_nocked(phase: f64, aiming: bool) -> bool {
    aiming && phase.is_finite() && phase >= 0.34
}

/// A taut half-string keeps the same length as the tips bend back.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn bow_half_span(rest: f64, setback: f64) -> f64 {
    (rest * rest - setback * setback).max(0.0).sqrt()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn release_then_renock_only_with_a_target() {
        for aiming in [false, true] {
            assert_eq!(bow_draw(0.0, aiming), 1.0);
            assert_eq!(bow_draw(0.07, aiming), 0.5);
            assert_eq!(bow_draw(0.25, aiming), 0.0);
            assert!(!bow_nocked(0.25, aiming));
            assert_eq!(bow_nocked(0.34, aiming), aiming);
        }
        assert_eq!(bow_draw(1.0, false), 0.0);
        assert_eq!(bow_draw(2.0, true), 1.0);
        assert_eq!(bow_draw(f64::NAN, true), 0.0);
        for i in 0..=100 {
            let draw = bow_draw(f64::from(i) / 100.0, true);
            assert!((0.0..=1.0).contains(&draw));
            let offset = draw * 0.26;
            let span = bow_half_span(0.69, offset);
            assert!((span.hypot(offset) - 0.69).abs() < 1e-10);
        }
    }
}
