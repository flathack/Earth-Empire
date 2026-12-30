//! Sandstone ashlar, four courses of two blocks in a square metre.
//! Height and cavity depth describe wear independently of the light direction.
use super::{AREA, SIDE, grain, normals, strata};

fn ashlar(x: usize, y: usize) -> (f32, [u8; 3], [u8; 2]) {
    const COURSE: usize = SIDE / 4;
    const BLOCK: usize = COURSE * 2;
    let row = (y % SIDE) / COURSE;
    let offset = x + (row % 2) * COURSE;
    let column = (offset % SIDE) / BLOCK;
    let variation = grain(column + 13, row + 23, SIDE);
    let mineral = strata(x, y, 32) + 0.6 * strata(x + 37, y, 8);
    let bedding = strata(x + 64, 4 * y + 16, 16);
    let grit = grain(x, y, SIDE);
    let coarse = strata(x, y, 4);
    let fine = strata(x + 13, y, 2);
    let pit = ((fine + 0.65 * coarse + 0.45 * grit - 0.36) * 4.).clamp(0., 1.);
    // The edge distance wraps on both axes. Widen the joint locally where
    // the arris has chipped away, rolling off more at the corners.
    let edge = |coord: usize, period: usize| {
        let local = coord % period;
        local.min(period - 1 - local) as f32 + 0.5
    };
    let u = edge(offset, BLOCK);
    let v = edge(y, COURSE);
    let corner = (1. - u.max(v) / 8.).max(0.);
    let chip = (coarse + 0.6 * fine - 0.18).max(0.);
    let inset = u.min(v) - chip * 6. - corner * 3. - grit * 0.7;
    let face = ((inset - 0.9) / 2.8).clamp(0., 1.);
    let stone = face * face * (3. - 2. * face);
    let height = stone * (1.75 + 0.45 * variation + 0.35 * mineral)
        + 0.25 * bedding
        + 0.32 * coarse
        + 0.19 * grit
        - 0.62 * pit;
    let tone = 182. + 70. * variation + 50. * mineral + 28. * bedding;
    let value = 77. + stone * (tone - 77.) + 37. * grit + 21. * fine - 38. * pit;
    let albedo = [
        value as u8,
        (value - stone * (11. + 6. * variation)) as u8,
        (value - stone * (28. + 15. * mineral + 14. * variation)) as u8,
    ];
    let occlusion = 128. + 123. * stone - 48. * pit;
    let roughness = 235. - 30. * stone + 27. * grit + 18. * pit - 20. * coarse;
    (height, albedo, [occlusion as u8, roughness as u8])
}

fn tile() -> Vec<u8> {
    let mut layers = vec![0; AREA * 12];
    let mut heights = vec![0.; AREA];
    for (i, h) in heights.iter_mut().enumerate() {
        let (height, [r, g, b], [ao, roughness]) = ashlar(i % SIDE, i / SIDE);
        *h = height;
        layers[4 * i..4 * i + 4].copy_from_slice(&[r, g, b, 255]);
        let at = 8 * AREA + 4 * i;
        layers[at..at + 4].copy_from_slice(&[ao, roughness, 0, 255]);
    }
    normals(&mut layers, &heights);
    layers
}

#[cfg(target_arch = "wasm32")]
#[unsafe(no_mangle)]
pub extern "C" fn keep_surface() -> *const u8 {
    thread_local! { static TILE: Vec<u8> = tile(); }
    TILE.with(|t| t.as_ptr())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn staggered_bonds_repeat_without_seams() {
        for y in 0..SIDE {
            for x in 0..SIDE {
                let sample = ashlar(x, y);
                assert_eq!(sample, ashlar(x + SIDE, y));
                assert_eq!(sample, ashlar(x, y + SIDE));
            }
        }
        for row in 0..4 {
            for column in 0..2 {
                let x = column * 128 + (row % 2) * 64;
                let y = row * 64;
                let (h, _, [ao, _]) = ashlar(x + 64, y + 32);
                for (u, v) in [(x, y + 32), (x + 64, y)] {
                    let (joint, _, [cavity, _]) = ashlar(u, v);
                    assert!(joint < h && cavity < ao);
                }
            }
        }
    }

    #[test]
    fn keep_layers_are_repeatable_opaque_and_nonmetallic() {
        let bytes = tile();
        assert_eq!(bytes.len(), 12 * AREA);
        assert_eq!(bytes, tile());
        for pixel in bytes.as_chunks::<4>().0 {
            assert_eq!(pixel[3], 255);
        }
        for p in bytes[4 * AREA..8 * AREA].as_chunks::<4>().0 {
            let length = p[..3]
                .iter()
                .map(|&v| (f32::from(v) - 128.).powi(2))
                .sum::<f32>()
                .sqrt();
            assert!((length - 127.).abs() < 1.8 && p[2] > 128);
        }
        for p in bytes[8 * AREA..].as_chunks::<4>().0 {
            assert!(p[1] > 160 && p[2] == 0);
        }
    }
}
