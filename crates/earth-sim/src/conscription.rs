//! Scenario v4, single-player AoC. The range and windup use provisional
//! interpretations of the ability record and the accelerated scenario clock.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn conscription_gold() -> u32 {
    25
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn conscription_ticks() -> u32 {
    2
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn conscription_range() -> u32 {
    7
}

/// A single owned worker changes profession without adding a population slot.
/// Zero rejects the target. Re-evaluate the same conditions at resolution.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn conscription_result(
    version: u32,
    expansion: bool,
    consul: bool,
    own_worker: bool,
    carrying: bool,
    dx: f64,
    dz: f64,
) -> u32 {
    if version == 4
        && expansion
        && consul
        && own_worker
        && !carrying
        && dx * dx + dz * dz <= f64::from(conscription_range()).powi(2)
    {
        96
    } else {
        0
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_a_nearby_unladen_worker_in_the_special_mission() {
        assert_eq!(conscription_result(4, true, true, true, false, 0., 7.), 96);
        assert_eq!(conscription_result(4, true, true, true, false, 0.01, 7.), 0);
        assert_eq!(
            conscription_result(4, true, true, true, false, f64::NAN, 0.),
            0
        );
        assert_eq!(conscription_result(3, true, true, true, false, 0., 0.), 0);
        assert_eq!(conscription_result(4, false, true, true, false, 0., 0.), 0);
        assert_eq!(conscription_result(4, true, false, true, false, 0., 0.), 0);
        assert_eq!(conscription_result(4, true, true, false, false, 0., 0.), 0);
        assert_eq!(conscription_result(4, true, true, true, true, 0., 0.), 0);
    }
}
