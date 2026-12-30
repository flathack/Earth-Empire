//! Free match revision 1. Manual III–VI, despite the readme listing VII.
use crate::orbit::powers::Power;

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn flaming_preset(expansion: bool, preset: u32) -> bool {
    Power::for_preset(expansion, preset) == Some(Power::FlamingArrows)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn flaming_object(revision: u32, epoch: u32, object: u32) -> u32 {
    if revision != 1 {
        return 0;
    }
    match (object, epoch) {
        (10, 3..=6) => 726,
        (15, 5..=6) => 729,
        (17, 6) => 733,
        _ => 0,
    }
}

// Provisional 5% per direct hit (calamity 23, F104). Independent of
// entity iteration, unrelated random draws and the tick of impact.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn flaming_ignites(seed: u32, tick: u32, shooter: u32, target: u32) -> bool {
    let mut x = seed;
    for key in [tick, shooter, target] {
        x = (x ^ key).wrapping_mul(0x9e37_79b9);
        x ^= x >> 16;
    }
    x < u32::MAX / 20
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ballistics::{blast_divisor, flight_ticks};
    #[test]
    fn only_three_bows_gain_single_target_flight() {
        for preset in 0..=23 {
            assert!(!flaming_preset(false, preset));
            assert_eq!(flaming_preset(true, preset), preset == 1);
        }
        for (bow, first, arrow) in [(10, 3, 726), (15, 5, 729), (17, 6, 733)] {
            assert_eq!(flaming_object(0, first, bow), 0);
            assert_eq!(flaming_object(1, first - 1, bow), 0);
            assert_eq!(flaming_object(1, first, bow), arrow);
            assert_eq!(flaming_object(1, 6, bow), arrow);
            assert_eq!(flaming_object(1, 7, bow), 0);
            assert_eq!(flight_ticks(bow, 5.), 0);
            assert_eq!(flight_ticks(arrow, 5.), 3);
            assert_eq!(blast_divisor(arrow, true, true, 0., 1.), 1);
            assert_eq!(blast_divisor(arrow, true, false, 0., 1.), 0);
        }
        for other in [207, 16, 12, 277, 726] {
            assert_eq!(flaming_object(1, 6, other), 0);
        }
        let count = (0..10000)
            .filter(|i| flaming_ignites(42, i * 20, 3, 4))
            .count();
        assert!((400..600).contains(&count), "{count}");
    }
}
