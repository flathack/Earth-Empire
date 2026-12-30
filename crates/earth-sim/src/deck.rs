//! Presentation only. Event ages use the interpolated visible match tick.
//! One circuit of the idle movement is tied to the replay clock.

use std::f64::consts::{PI, TAU};

/// Positive yaw turns a bow pointing along local +Z toward local +X.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn deck_helm(delta: f64) -> f64 {
    if !delta.is_finite() {
        return 0.;
    }
    let arc = (delta + PI).rem_euclid(TAU) - PI;
    // Ignore tiny course corrections. A quarter turn is a full lean.
    arc.signum() * ((arc.abs() - 0.035) / (PI * 0.5 - 0.035)).clamp(0., 1.)
}

fn ease(t: f64) -> f64 {
    t * t * (3. - 2. * t)
}

/// Enter quickly, then recover with zero velocity at both endpoints.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn deck_response(age: f64, shot: bool, steam: bool) -> f64 {
    let (peak, end) = match (shot, steam) {
        (true, true) => (1., 7.),
        (true, false) => (1.5, 10.),
        (false, true) => (2., 9.),
        (false, false) => (3., 13.),
    };
    if !(0.0..end).contains(&age) {
        return 0.;
    }
    if age < peak {
        ease(age / peak)
    } else {
        ease((end - age) / (end - peak))
    }
}

/// Sailors haul in a short pull and release slowly. A steam lookout
/// shades the eyes briefly, then lowers the hand.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn deck_work(seconds: f64, steam: bool) -> f64 {
    if !seconds.is_finite() {
        return 0.;
    }
    let t = seconds.rem_euclid(if steam { 4.8 } else { 2.6 });
    if steam {
        ease((t / 1.15).min(1.)) * ease(((3.7 - t) / 1.05).clamp(0., 1.))
    } else if t < 0.85 {
        ease(t / 0.85)
    } else {
        ease(((2.45 - t) / 1.6).clamp(0., 1.))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn heading_uses_the_short_arc() {
        assert_eq!(deck_helm(TAU - 0.02), 0.);
        assert_eq!(deck_helm(-PI / 2.), -1.);
        assert_eq!(deck_helm(PI / 2.), 1.);
        assert!(deck_helm(TAU - 0.3) < 0.);
        assert!(deck_helm(0.3 - TAU) > 0.);
        assert_eq!(deck_helm(f64::NAN), 0.);
    }

    #[test]
    fn watch_recovers_after_each_event_and_each_work_cycle() {
        for steam in [true, false] {
            for shot in [true, false] {
                let peak = (0..=140)
                    .map(|i| deck_response(f64::from(i) / 10., shot, steam))
                    .fold(0., f64::max);
                assert_eq!(peak, 1.);
                for age in [-1., 0., 13., f64::NAN, f64::INFINITY] {
                    assert_eq!(deck_response(age, shot, steam), 0.);
                }
            }
            let period = if steam { 4.8 } else { 2.6 };
            for i in -100..=100 {
                let t = f64::from(i) / 10.;
                assert!((0.0..=1.0).contains(&deck_work(t, steam)));
                assert!((deck_work(t, steam) - deck_work(t + period, steam)).abs() < 1e-12);
            }
        }
        assert_ne!(deck_work(2., true), deck_work(2., false));
    }
}
