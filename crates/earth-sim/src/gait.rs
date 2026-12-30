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

/// Visual deformation only. Half a stride is planted. Ease pressure
/// in and out at contact, keeping full weight through mid-stance.
/// Return the pad's height ratio. The renderer conserves volume by
/// spreading both horizontal axes equally around the sole centre.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn elephant_pad_height(phase: f64, moving: bool, fore: bool) -> f64 {
    let load = if moving && phase.is_finite() {
        let t = phase.rem_euclid(1.);
        let u = (t.min(0.5 - t) / 0.125).clamp(0., 1.);
        u * u * (3. - 2. * u)
    } else {
        0.6
    };
    1. - load * if fore { 0.085 } else { 0.07 }
}

/// The distal trunk follows the shoulder with a delay. Angles are local
/// radians. Stance uses the relaxed, sculpted curve without an idle clock.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn trunk_angle(phase: f64, joint: u32) -> f64 {
    if !phase.is_finite() {
        return 0.;
    }
    let t = phase.rem_euclid(1.) * std::f64::consts::TAU;
    match joint {
        0 => 0.083 * t.sin(),
        1 => 0.052 * (t - 0.4).cos(),
        2 => 0.19 * (t - 1.1).sin() - 0.06,
        _ => 0.,
    }
}

/// Render-only organic trunk crease factor around 1.0. Breaks up periodic rings
/// with warped longitudinal spacing, irregular fold depth and stronger anterior
/// ridges that fade cleanly at segment ends.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn trunk_crease(t: f64, angle: f64, folds: u32, seed: u32) -> f64 {
    if !t.is_finite() || !angle.is_finite() || folds == 0 {
        return 1.;
    }
    let u = t.clamp(0., 1.);
    let end_fade = (u * 7.).min(1.) * ((1. - u) * 7.).min(1.);
    let s = f64::from(seed) * 1.37;
    let tau = std::f64::consts::TAU;
    let warp = u
        + 0.032 * (tau * (1.37 * u + s * 0.31)).sin()
        + 0.017 * (tau * (2.83 * u + s * 0.73)).cos();
    let f = f64::from(folds);
    let primary = (tau * f * warp + 0.35 * angle.sin()).cos();
    let secondary = (tau * (f * 0.53) * warp + 1.1 + s).sin();
    let depth = 0.026 + 0.014 * (0.5 + 0.5 * secondary);
    // Anterior/dorsal trunk skin bunches more deeply than the softer underside.
    let side = 0.34 + 0.66 * (0.5 + 0.5 * angle.cos()).powf(1.35);
    let pinch = if primary > 0. {
        primary.powf(1.4)
    } else {
        -(-primary).powf(0.85)
    };
    1. - end_fade * side * depth * pinch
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

/// The operator's two steps span 1.20 m. Use exactly the travel accepted
/// by the wheel rig so interpolation and frame rate cannot change the cadence.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn ram_stride(phase: f64, travel: f64) -> f64 {
    use std::f64::consts::TAU;
    if !(0.0..2.0).contains(&travel) || !phase.is_finite() {
        return 0.;
    }
    (phase + travel * TAU / 1.2).rem_euclid(TAU)
}

/// Elapsed time in ten-Hz ticks from a confirmed hit. The sling reverses
/// after contact, overshoots its vertical rest, then settles before reload.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn ram_swing(ticks: f64) -> f64 {
    if !(0.0..6.0).contains(&ticks) {
        return 0.;
    }
    let (a, b, t) = if ticks < 2.5 {
        (0.37, -0.23, ticks / 2.5)
    } else {
        (-0.23, 0., (ticks - 2.5) / 3.5)
    };
    a + (b - a) * t * t * (3. - 2. * t)
}

/// Ease the crew into a planted posture when the wheels stop. A paused
/// replay must preserve the pose regardless of how often the view renders.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn ram_effort(previous: f64, travel: f64, dt: f64) -> f64 {
    if !dt.is_finite() || dt <= 0. {
        return previous;
    }
    let effort = (travel / (dt * 0.68)).clamp(0., 1.);
    effort + (previous - effort) * (-18. * dt).exp()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn elephant_pad_unloads_before_swing() {
        for fore in [false, true] {
            let at = |t| elephant_pad_height(t, true, fore);
            let rest = elephant_pad_height(0., false, fore);
            assert!(at(0.25) < rest && rest < at(0.));
            assert_eq!(at(f64::NAN), rest);
            assert_eq!(at(0.125), at(0.375));
            assert_eq!(at(0.0625), at(0.4375));
            for i in 0..=100 {
                let t = f64::from(i) / 100.;
                assert!((at(t) - at(t - 1.)).abs() < 1e-12);
                assert!((0.91..=1.).contains(&at(t)));
                if t >= 0.5 {
                    assert_eq!(at(t), 1.);
                }
            }
        }
        assert!(elephant_pad_height(0.25, true, true) < elephant_pad_height(0.25, true, false));
    }

    #[test]
    fn trunk_motion_is_periodic_and_bounded() {
        for joint in 0..3 {
            for step in -100..=100 {
                let t = f64::from(step) / 100.;
                let angle = trunk_angle(t, joint);
                assert!(angle.abs() <= 0.25);
                assert!((angle - trunk_angle(t + 1., joint)).abs() < 1e-12);
            }
        }
        assert!(trunk_angle(0., 2) < 0.);
        assert_eq!(trunk_angle(f64::NAN, 1), 0.);
        assert_eq!(trunk_angle(0., 3), 0.);
    }

    #[test]
    fn trunk_creases_are_organic_asymmetric_and_tapered() {
        assert_eq!(trunk_crease(0., 0., 14, 1), 1.);
        assert_eq!(trunk_crease(1., 0., 14, 1), 1.);
        assert_eq!(trunk_crease(f64::NAN, 0., 14, 1), 1.);
        assert_eq!(trunk_crease(0.5, 0., 0, 1), 1.);
        let mut front_span = 0.0_f64;
        let mut back_span = 0.0_f64;
        let mut samples = Vec::new();
        for i in 1..100 {
            let t = f64::from(i) / 100.;
            let f = trunk_crease(t, 0., 14, 1);
            let b = trunk_crease(t, std::f64::consts::PI, 14, 1);
            assert!((0.94..=1.06).contains(&f));
            assert!((0.94..=1.06).contains(&b));
            front_span = front_span.max((f - 1.).abs());
            back_span = back_span.max((b - 1.).abs());
            samples.push(f);
        }
        assert!(front_span > back_span * 1.8);
        // Non-periodic spacing: shifting by 1/folds does not repeat identically.
        let diffs: f64 = (20..70).map(|i| (samples[i] - samples[i + 7]).abs()).sum();
        assert!(diffs > 0.05);
    }

    #[test]
    fn ram_pose_tracks_distance_and_replay_time() {
        let half = ram_stride(0., 0.6);
        assert!((half - std::f64::consts::PI).abs() < 1e-12);
        let mut phase = 0.;
        let mut effort = 0.;
        for _ in 0..30 {
            phase = ram_stride(phase, 0.02);
            effort = ram_effort(effort, 0.02, 1. / 60.);
        }
        assert!((phase - half).abs() < 1e-12);
        assert!((effort - ram_effort(0., 0.6, 0.5)).abs() < 1e-12);
        assert_eq!(ram_effort(effort, 0., 0.), effort);
        assert!(ram_effort(effort, 0., 0.5) < 0.001);
        assert_eq!(ram_stride(phase, 5.), 0.);
        assert_eq!(ram_swing(0.), 0.37);
        assert_eq!(ram_swing(2.5), -0.23);
        assert_eq!(ram_swing(6.), 0.);
        assert_eq!(ram_swing(f64::INFINITY), 0.);
    }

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
