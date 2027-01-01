//! Mounted reconnaissance in free matches. AoC group 156, effect 1565.
//! Duration and cooldown follow the project's isolated scenario. The active
//! bonus is provisional until the spell has been measured in play.
use crate::orbit::powers::Power;

const POWER: Power = Power::Conquistadors;

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn recon_preset(expansion: bool, preset: u32) -> bool {
    (expansion && preset == crate::civilization::SPAIN)
        || Power::for_preset(expansion, preset) == Some(POWER)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn recon_ready(elapsed: u32) -> bool {
    elapsed >= POWER.spec().cooldown
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn recon_sight(epoch: u32, object: u32, elapsed: u32) -> u32 {
    if !matches!(epoch, 7..=9)
        || !matches!(object, 236 | 311 | 312 | 2)
        || (epoch < 9 && matches!(object, 312 | 2))
    {
        return 0;
    }
    crate::vision::vision_radius(false, false, 0)
        + 10
        + if elapsed < POWER.spec().duration {
            10
        } else {
            0
        }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_aoc_mounted_scouts_gain_sight_in_their_epochs() {
        for preset in 0..=24 {
            assert_eq!(recon_preset(true, preset), matches!(preset, 22 | 24));
            assert!(!recon_preset(false, preset));
        }
        for epoch in 1..=15 {
            for id in [236, 311, 312, 2, 136, 137, 139, 513, 0] {
                let allowed = match id {
                    236 | 311 => (7..=9).contains(&epoch),
                    312 | 2 => epoch == 9,
                    _ => false,
                };
                assert_eq!(recon_sight(epoch, id, 99), if allowed { 32 } else { 0 });
                assert_eq!(recon_sight(epoch, id, 100), if allowed { 22 } else { 0 });
            }
        }
        assert!(!recon_ready(119));
        assert!(recon_ready(120));
    }
}
