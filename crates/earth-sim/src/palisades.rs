//! Timed Palisades armor bonus for free AoC matches (Preset 12).
//! Provisional scenario values from earth-sim::orbit: epochs I–VI, +4 armor
//! on civic centers (settlement/town/capital) and watchtowers, bypassed by
//! siege weapons and fire damage.
use crate::orbit::powers::Power;

const PALISADES_ARMOR: u32 = 4;

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn palisades_preset(expansion: bool, preset: u32) -> bool {
    Power::for_preset(expansion, preset) == Some(Power::Palisades)
}

/// Building classes eligible for Palisades: 1 = civic center, 2 = watchtower.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn palisades_armor(
    revision: u32,
    expansion: bool,
    preset: u32,
    epoch: u32,
    building: u32,
    siege_or_fire: bool,
) -> u32 {
    if revision != 1 || siege_or_fire || !matches!(building, 1 | 2) {
        return 0;
    }
    let Ok(age) = u8::try_from(epoch) else {
        return 0;
    };
    if Power::for_preset(expansion, preset) == Some(Power::Palisades)
        && Power::Palisades.allows_epoch(age)
    {
        PALISADES_ARMOR
    } else {
        0
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn palisades_ready(elapsed: u32) -> bool {
    elapsed >= Power::Palisades.spec().cooldown
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn palisades_active(elapsed: u32) -> bool {
    elapsed < Power::Palisades.spec().duration
}
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn protection_can_overlap_by_twenty_ticks() {
        assert!(!palisades_ready(99));
        assert!(palisades_ready(100));
        assert!(palisades_active(119));
        assert!(!palisades_active(120));
    }

    #[test]
    fn only_aoc_preset_12_grants_palisades_armor_in_early_epochs() {
        for preset in 0..=23 {
            assert!(!palisades_preset(false, preset));
            assert_eq!(palisades_preset(true, preset), preset == 12);
            for epoch in [0, 1, 3, 6, 7, 14, 15, u32::MAX] {
                for building in 0..=4 {
                    for siege_or_fire in [false, true] {
                        let expected = if preset == 12
                            && (1..=6).contains(&epoch)
                            && matches!(building, 1 | 2)
                            && !siege_or_fire
                        {
                            4
                        } else {
                            0
                        };
                        assert_eq!(
                            palisades_armor(1, true, preset, epoch, building, siege_or_fire),
                            expected
                        );
                        assert_eq!(
                            palisades_armor(1, false, preset, epoch, building, siege_or_fire),
                            0
                        );
                        for rev in [0, 2] {
                            assert_eq!(
                                palisades_armor(rev, true, preset, epoch, building, siege_or_fire),
                                0
                            );
                        }
                    }
                }
            }
        }
    }
}
