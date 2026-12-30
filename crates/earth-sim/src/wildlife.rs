//! River scenery in display units. Never change simulation or vision data.

/// The 0.60 m source mesh shares the RTS scale of ship fittings and crew.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn mallard_scale() -> f64 {
    0.25
}

/// Frustum height at the radial camera distance. The two-metre
/// wingspan fades between 20% and 40% of the viewport height. Behind the
/// camera the bird can still cast a shadow and appear in the river.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn kite_opacity(view_height: f64) -> f64 {
    if !view_height.is_finite() {
        return 0.;
    }
    let u = ((view_height.abs() - 5.) / 5.).clamp(0., 1.);
    u * u * (3. - 2. * u)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn camera_crossing_is_smooth_on_both_sides() {
        for sign in [-1., 1.] {
            assert_eq!(kite_opacity(sign * 5.), 0.);
            assert_eq!(kite_opacity(sign * 7.5), 0.5);
            assert_eq!(kite_opacity(sign * 10.), 1.);
            let mut last = 0.;
            for step in 0..=1200 {
                let current = kite_opacity(sign * f64::from(step) / 100.);
                assert!((0.0..=0.0031).contains(&(current - last)));
                last = current;
            }
        }
        assert_eq!(kite_opacity(f64::NAN), 0.);
        assert_eq!(kite_opacity(f64::INFINITY), 0.);
    }
}
