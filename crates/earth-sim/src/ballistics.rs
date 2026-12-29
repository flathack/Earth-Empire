//! Scenario revision 1. Catalogue object IDs, metres and 10 Hz ticks.
//! Shell velocity and falloff are provisional pending full-match measurements.
fn explosive(object: u32) -> bool {
    matches!(object, 676 | 152 | 219 | 657 | 92)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn weapon_range(range: f64) -> f64 {
    weapon_reach(range, 0.0)
}

/// Weapons measure to the edge of the target, not its centre.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn weapon_reach(range: f64, target_radius: f64) -> f64 {
    if !range.is_finite() || !target_radius.is_finite() || target_radius < 0.0 {
        return 0.0;
    }
    range.max(0.7) + target_radius
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn reload_ticks(interval: f64) -> u32 {
    (interval * 2.0).round().max(1.0) as u32
}

/// Zero means a direct hit. Even point-blank shells land on a later tick.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn flight_ticks(object: u32, distance: f64) -> u32 {
    if !explosive(object) || !distance.is_finite() || distance < 0.0 {
        return 0;
    }
    (distance / 2.0).ceil().max(1.0) as u32
}

/// Zero skips the damage calculation. The original victim can leave the
/// impact point, and new contacts can enter the blast while the shell flies.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn blast_divisor(
    object: u32,
    hostile: bool,
    primary: bool,
    distance: f64,
    radius: f64,
) -> u32 {
    if !hostile || !explosive(object) || distance < 0.0 || radius < 0.0 {
        return 0;
    }
    if primary && distance <= radius {
        1
    } else if distance <= radius + 1.5 {
        2
    } else {
        0
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn after_blast(hp: u32, points: u32, divisor: u32) -> u32 {
    if divisor == 0 {
        return hp;
    }
    hp.saturating_sub(points.div_ceil(divisor))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reach_includes_the_target_once() {
        for range in [4.0, 5.0] {
            assert_eq!(weapon_reach(range, 0.35), range + 0.35);
            assert_eq!(weapon_reach(range, 1.65), range + 1.65);
        }
        assert_eq!(weapon_reach(0.0, 1.0), 1.7);
        assert_eq!(weapon_reach(f64::INFINITY, 0.35), 0.0);
        assert_eq!(weapon_reach(4.0, -0.5), 0.0);
    }

    #[test]
    fn launch_and_reload_are_independent() {
        for object in [676, 152, 219, 657, 92] {
            assert_eq!(flight_ticks(object, 0.0), 1);
            assert_eq!(flight_ticks(object, 10.0), 5);
            assert_eq!(flight_ticks(object, 10.01), 6);
        }
        assert_eq!(flight_ticks(19, 7.0), 0);
        assert_eq!(weapon_range(0.0), 0.7);
        assert_eq!(reload_ticks(8.0), 16);
        assert_eq!(reload_ticks(4.0), 8);
    }

    #[test]
    fn impact_respects_the_current_footprint_and_alliances() {
        assert_eq!(blast_divisor(152, true, true, 0.35, 0.35), 1);
        assert_eq!(blast_divisor(152, true, true, 0.36, 0.35), 2);
        assert_eq!(blast_divisor(152, true, false, 1.85, 0.35), 2);
        assert_eq!(blast_divisor(152, true, false, 1.86, 0.35), 0);
        assert_eq!(blast_divisor(152, false, true, 0.0, 0.35), 0);
        assert_eq!(after_blast(15, 15, 2), 7);
        assert_eq!(after_blast(15, 0, 1), 15);
        assert_eq!(after_blast(8, 15, 1), 0);
    }
}
