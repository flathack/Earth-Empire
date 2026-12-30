//! Workshop rendering. These choices do not affect the footprint or simulation.
use crate::surface::{AREA, SIDE, grain, normals, strata};

const TRANSITIONS: [u32; 5] = [6, 7, 9, 12, 14];

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn workshop_style(epoch: u32) -> u32 {
    TRANSITIONS.partition_point(|&start| start <= epoch) as u32
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn workshop_next(epoch: u32) -> u32 {
    TRANSITIONS
        .get(workshop_style(epoch) as usize)
        .copied()
        .unwrap_or_default()
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn workshop_far(distance: f64, lite: bool, was_far: bool) -> bool {
    lite || distance >= if was_far { 22. } else { 25. }
}

/// Brushed painted steel. The exposed scratches are shinier than the coating.
/// Channels use the same ordering as the limestone tile.
pub fn steel() -> Vec<u8> {
    let mut layers = vec![0; AREA * 12];
    let mut heights = vec![0.; AREA];
    for (i, h) in heights.iter_mut().enumerate() {
        let (x, y) = (i % SIDE, i / SIDE);
        let dust = strata(x, y, 32) + 0.4 * strata(x, y, 8);
        let grainy = grain(x, y, SIDE);
        let brushing = grain(0, y, SIDE) * 0.6 + strata(x, y * 8, 8);
        let scratch = (brushing - 0.44).clamp(0., 0.22) / 0.22;
        *h = 0.08 * grainy + 0.12 * brushing - 0.23 * scratch;
        let tint = 211. + dust * 43. + grainy * 19. + brushing * 20. + scratch * 28.;
        layers[4 * i..4 * i + 4].copy_from_slice(&[tint as u8, tint as u8, (tint + 4.) as u8, 255]);
        let at = 8 * AREA + 4 * i;
        layers[at..at + 4].copy_from_slice(&[
            (239. + dust * 23.) as u8,
            (161. + dust * 41. - 69. * scratch) as u8,
            (62. + scratch * 126.) as u8,
            255,
        ]);
    }
    normals(&mut layers, &heights);
    layers
}

#[cfg(target_arch = "wasm32")]
#[unsafe(no_mangle)]
pub extern "C" fn steel_tile() -> *const u8 {
    thread_local! {static TILE:Vec<u8>=steel();}
    TILE.with(|t| t.as_ptr())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn styles_and_preload_agree() {
        for (i, epoch) in TRANSITIONS.into_iter().enumerate() {
            assert_eq!(workshop_next(epoch - 1), epoch);
            assert_eq!(workshop_style(epoch), i as u32 + 1);
        }
        assert_eq!(workshop_next(15), 0);
        assert!(workshop_far(24., false, true));
        assert!(!workshop_far(24., false, false));
        assert!(workshop_far(8., true, false));
    }
    #[test]
    fn stable_brushed_metal_has_both_coating_and_scratches() {
        let tile = steel();
        assert_eq!(tile, steel());
        let orm = tile[8 * AREA..].as_chunks::<4>().0;
        assert!(orm.iter().any(|p| p[2] > 150 && p[1] < 130));
        assert!(orm.iter().any(|p| p[2] < 80 && p[1] > 150));
        assert!(
            tile[4 * AREA..8 * AREA]
                .as_chunks::<4>()
                .0
                .iter()
                .all(|n| n[2] > 200)
        );
    }
}
