//! Free fortifications, revision 1. Distances are world metres.
//! A wall chain leaves less than a pedestrian diameter between neighbours.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn fort_available(kind: u32, epoch: u32) -> bool {
    match kind {
        1 | 2 => (3..=15).contains(&epoch),
        3 => (1..=15).contains(&epoch),
        _ => false,
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn gate_passable(remaining: u32, mutual: bool) -> bool {
    remaining == 0 && mutual
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn wall_count(dx: f64, dz: f64) -> u32 {
    let length = dx.hypot(dz);
    if !(1.0..=48.).contains(&length) {
        return 0;
    }
    (length / 2.).ceil() as u32 + 1
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn wall_axis(a: f64, b: f64, index: u32, count: u32) -> f64 {
    if !(2..=25).contains(&count) || index >= count {
        return f64::NAN;
    }
    if index == count - 1 {
        return b;
    }
    a + (b - a) * f64::from(index) / f64::from(count - 1)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn tower_damage(distance: f64, hostile: bool) -> u32 {
    if hostile && (0.0..=9.).contains(&distance) {
        12
    } else {
        0
    }
}

/// Select the nearest eligible target, breaking ties by stable entity ID.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn tower_prefer(distance: f64, id: u32, best: f64, previous: u32) -> bool {
    distance < best || (distance == best && id < previous)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn tower_reload() -> u32 {
    10
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn exact_endpoints_and_no_walkable_gaps() {
        for i in 100..=4800 {
            let length = f64::from(i) / 100.;
            let n = wall_count(length, 0.);
            let spacing = length / f64::from(n - 1);
            assert!((1.0..=2.).contains(&spacing));
            assert_eq!(wall_axis(0.123, length, 0, n), 0.123);
            assert_eq!(wall_axis(0.123, length, n - 1, n), length);
        }
        for d in [0., 0.99, 48.01, f64::NAN, f64::INFINITY] {
            assert_eq!(wall_count(d, 0.), 0);
        }
    }
    #[test]
    fn access_and_defence() {
        assert!(gate_passable(0, true));
        assert!(!gate_passable(1, true));
        assert!(!gate_passable(0, false));
        assert!(fort_available(3, 1));
        assert!(!fort_available(2, 2));
        assert!(fort_available(1, 3));
        assert_eq!(tower_damage(9., true), 12);
        assert_eq!(tower_damage(9.001, true), 0);
        assert_eq!(tower_damage(1., false), 0);
        assert!(tower_prefer(8., 2, 8., 3));
        assert!(!tower_prefer(8., 3, 8., 2));
    }
}
