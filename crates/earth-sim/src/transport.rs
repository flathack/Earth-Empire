//! Transport revision 1. Prototype prices, hold size and beach transfer range.
//! Fishing and troop cargo never share a hold.
use crate::fishing::{BOAT_MS, BOAT_WOOD, BOATS};

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn transport_wood() -> u32 {
    2 * BOAT_WOOD
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn transport_ticks() -> u32 {
    BOAT_MS / 500
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn transport_hp() -> u32 {
    2 * BOATS[0].hp
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn transport_capacity() -> u32 {
    4
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn transport_room(aboard: u32, boarding: u32) -> bool {
    boarding > 0 && aboard.saturating_add(boarding) <= transport_capacity()
}

/// Only a stationary transport can empty its entire hold at the chosen shore.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn transport_can_land(aboard: u32, has_order: bool) -> bool {
    !has_order && (1..=transport_capacity()).contains(&aboard)
}

/// In the river scenario the bridge and opposite bank cannot be used as
/// shortcuts. The host checks both endpoints against the current terrain.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn shore_transfer(sx: f64, sz: f64, x: f64, z: f64, river: bool) -> bool {
    let dx = x - sx;
    let dz = z - sz;
    (!river || (sz * z > 0. && z.abs() >= 4. && x * sx > 0.)) && dx * dx + dz * dz <= 36.
}

/// Try the clicked point, then alternate left and right along the beach.
/// Derive each point from the same origin to avoid drift across saves.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn shore_offset(attempt: u32) -> f64 {
    let sign = if attempt.is_multiple_of(2) { -1. } else { 1. };
    sign * f64::from(attempt.div_ceil(2)) * 0.85
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn landing_requires_an_idle_ship_with_a_valid_load() {
        for count in 0..=transport_capacity() + 1 {
            assert!(!transport_can_land(count, true));
            assert_eq!(transport_can_land(count, false), (1..=4).contains(&count));
        }
    }

    #[test]
    fn vessel_and_beach_limits() {
        assert!(transport_room(2, 2));
        assert!(!transport_room(2, 3));
        assert!(!transport_room(u32::MAX, 1));
        assert!(!transport_room(0, 0));
        assert!(shore_transfer(-12., 1., -12., 7., true));
        assert!(!shore_transfer(-12., 1., -12., 7.001, true));
        assert!(!shore_transfer(-12., 1., -12., -4., true));
        assert!(!shore_transfer(-6., 1., -4., 0., true));
        assert!(!shore_transfer(-6., 1., f64::NAN, 0., false));
        assert_eq!(
            [0, 1, 2, 3, 4].map(|n| shore_offset(n)),
            [0., 0.85, -0.85, 1.7, -1.7]
        );
    }
}
