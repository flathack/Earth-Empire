//! Red deer, object 261 in both profiles. HP and food are reference data.
//! The grazing route, military yield and spoilage time are scenario rules.
const FOOD: u32 = 120;
const TICKS_PER_SECOND: u32 = 10;

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn deer_health() -> u32 {
    12
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn deer_meat(military: bool) -> u32 {
    if military { FOOD / 5 } else { FOOD }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn deer_lifetime() -> u32 {
    120 * TICKS_PER_SECOND
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn deer_spoiled(age: u32) -> bool {
    age >= deer_lifetime()
}

/// Signed x step at 0.6 m/s. Stagger rests across the eight starting slots.
/// Each twelve-second cycle has two equal, opposite two-second walks.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn deer_stride(tick: u32, slot: u32) -> f64 {
    let phase = (tick % 120 + 5 * (slot % 8)) % 120;
    let step = 0.6 / f64::from(TICKS_PER_SECOND);
    match phase {
        40..60 => step,
        100..120 => -step,
        _ => 0.,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn carcass_yield_and_expiration() {
        assert_eq!(deer_health(), 12);
        assert_eq!(deer_meat(false), 120);
        assert_eq!(deer_meat(true), 24);
        assert!(!deer_spoiled(1199));
        assert!(deer_spoiled(1200));
        assert!(deer_spoiled(u32::MAX));
    }

    #[test]
    fn grazing_returns_to_the_spawn_position() {
        for slot in 0..8 {
            let mut dx = 0.;
            let mut steps = 0;
            for tick in 1..=120 {
                let step = deer_stride(tick, slot);
                steps += u32::from(step != 0.);
                dx += step;
                assert!(dx.abs() < 1.200001);
                assert_eq!(step, deer_stride(tick + 120, slot));
            }
            assert_eq!(steps, 40);
            assert!(dx.abs() < 1e-12);
        }
    }
}
