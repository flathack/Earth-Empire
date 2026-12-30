//! Periodic limestone in linear colour space. The client copies three RGBA
//! layers once per session. Rendering never consumes simulation randomness.
use crate::surface::{AREA, SIDE, grain, normals, strata};

/// Albedo, tangent-space normal and packed occlusion / roughness / metalness.
pub fn tile() -> Vec<u8> {
    let mut layers = vec![0; AREA * 12];
    let mut heights = vec![0.; AREA];
    for (i, h) in heights.iter_mut().enumerate() {
        let (x, y) = (i % SIDE, i / SIDE);
        let cloud = strata(x, y, 64) + 0.6 * strata(x, y, 16);
        let bedding = strata(x, (y * 4 + 32) % SIDE, 32);
        let grit = grain(x, y, SIDE);
        let chips = strata(x, y, 4) + 0.55 * strata(x, y, 2);
        let pit = (0.32 - chips - 0.18 * grit).clamp(0., 0.22) / 0.22;
        *h = 2.2 * cloud + 0.65 * bedding + 0.68 * chips + 0.28 * grit + 0.44 * pit;
        let light = 184. + 55. * cloud + 31. * bedding + 59. * chips + 58. * grit + 24. * pit;
        layers[i * 4..i * 4 + 4].copy_from_slice(&[
            light as u8,
            (light - 4.) as u8,
            (light - 10. - 12. * cloud) as u8,
            255,
        ]);
        let at = 8 * AREA + i * 4;
        layers[at..at + 4].copy_from_slice(&[
            (175. + 80. * pit) as u8,
            (221. + 29. * grit - 24. * chips) as u8,
            0,
            255,
        ]);
    }
    normals(&mut layers, &heights);
    layers
}

#[cfg(target_arch = "wasm32")]
#[unsafe(no_mangle)]
pub extern "C" fn limestone_tile() -> *const u8 {
    thread_local! { static TILE: Vec<u8> = tile(); }
    TILE.with(|t| t.as_ptr())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn periodic_grain_and_unit_normals() {
        for step in [2, 4, 16, 32, 64] {
            for i in 0..SIDE {
                assert_eq!(strata(i, 0, step), strata(i, SIDE, step));
                assert_eq!(strata(0, i, step), strata(SIDE, i, step));
            }
        }
        let bytes = tile();
        assert_eq!(bytes.len(), 12 * AREA);
        for n in bytes[4 * AREA..8 * AREA].as_chunks::<4>().0 {
            let length = n[..3]
                .iter()
                .map(|&x| (f32::from(x) - 128.).powi(2))
                .sum::<f32>()
                .sqrt();
            assert!((length - 127.).abs() < 1.8);
            assert!(n[2] > 128);
        }
    }
}
