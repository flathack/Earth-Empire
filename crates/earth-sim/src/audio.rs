//! Client-only acoustic policy. Project offsets onto the camera right axis.
//! The caller supplies only current contacts, never a hidden world snapshot.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn sound_pan(dx: f64, dz: f64, yaw: f64, zoom: f64) -> f64 {
    if ![dx, dz, yaw, zoom].into_iter().all(f64::is_finite) {
        return 0.;
    }
    ((dx * yaw.cos() - dz * yaw.sin()) / (zoom * 0.55).max(5.)).clamp(-1., 1.)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn sound_gain(dx: f64, dz: f64, zoom: f64) -> f64 {
    if ![dx, dz, zoom].into_iter().all(f64::is_finite) || zoom <= 0. {
        return 0.;
    }
    let radius = (zoom * 1.25).clamp(20., 70.);
    let fade = (1. - (dx * dx + dz * dz) / (radius * radius)).max(0.);
    fade * fade / (1. + zoom / 42.)
}

/// Reserve two sources for the continuous music and ambience buses.
/// Admit higher-priority events even when the transient pool is full.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn sound_slots() -> u32 {
    6
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn panning_follows_camera_rotation_and_distance() {
        assert_eq!(sound_pan(20., 0., 0., 20.), 1.);
        assert_eq!(sound_pan(20., 0., std::f64::consts::PI, 20.), -1.);
        assert_eq!(sound_pan(0., 20., std::f64::consts::FRAC_PI_2, 20.), -1.);
        assert!(sound_gain(0., 0., 10.) > sound_gain(0., 0., 50.));
        assert!(sound_gain(0., 0., 50.) > sound_gain(20., 0., 50.));
        assert_eq!(sound_gain(70., 0., 100.), 0.);
        assert_eq!(sound_gain(f64::NAN, 0., 30.), 0.);
        assert_eq!(sound_pan(f64::INFINITY, 0., 0., 15.), 0.);
    }
}
