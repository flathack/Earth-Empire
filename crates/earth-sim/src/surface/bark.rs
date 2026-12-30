//! Mature hardwood. U follows the circumference, V the growth axis.
//! One tile represents roughly 1.2 metres in each direction.
use super::{AREA, SIDE, grain, normals, strata};

// Elongated scales with fissures where two patches of bark meet.
// Sample across tile boundaries by wrapping the seeds, not the distances.
fn fissure(u: f32, v: f32) -> f32 {
    let (x, y) = (u.floor() as i32, v.floor() as i32);
    let mut first = f32::MAX;
    let mut second = f32::MAX;
    for j in y - 1..=y + 1 {
        for i in x - 1..=x + 1 {
            let a = i.rem_euclid(20) as usize;
            let b = j.rem_euclid(5) as usize;
            let dx = i as f32 + 0.5 + 0.85 * grain(a, b, SIDE) - u;
            let dy = j as f32 + 0.5 + 0.85 * grain(a + 31, b + 17, SIDE) - v;
            let d = dx * dx + dy * dy;
            second = second.min(first.max(d));
            first = first.min(d);
        }
    }
    (1. - (second.sqrt() - first.sqrt()) * 3.5).max(0.)
}

fn bark(x: usize, y: usize) -> (f32, [u8; 3], [u8; 2]) {
    let (x, y) = (x % SIDE, y % SIDE);
    let grit = grain(x, y, SIDE);
    let fleck = strata(x + 21, y, 4);
    let bend = strata(x, y, 32) * 9. + strata(x, y + 47, 8) * 3. + fleck * 1.5;
    let u = (x as f32 + bend) * 20. / SIDE as f32;
    let v = (y as f32 + 6. * strata(x + 17, y, 16) + 2. * fleck) * 5. / SIDE as f32;
    let furrow = fissure(u, v);
    let fibre = strata(x * 4, y + 43, 16);
    let crack = (1. - (fibre + 0.12 * fleck + 0.07 * grit).abs() * 13.).max(0.);
    let cavity = (furrow + 0.36 * crack).min(1.);
    let weather = strata(x + 67, y + 33, 32);
    let lichen = ((weather + 0.41 * fleck + 0.19 * grit - 0.31) * 8.).clamp(0., 1.) * (1. - cavity);
    let height =
        0.46 * fibre + 0.24 * fleck + 0.33 * grit + 0.21 * lichen - 1.42 * furrow - 0.38 * crack;
    let tone = 111. + 28. * weather + 31. * fibre + 23. * fleck + 26. * grit - 31. * cavity;
    let albedo = [
        (tone + 21. * lichen) as u8,
        (tone - 17. + 46. * lichen) as u8,
        (tone - 32. + 33. * lichen) as u8,
    ];
    let ao = 249. - 109. * cavity;
    let roughness = 216. + 22. * cavity + 13. * lichen + 25. * grit;
    (height, albedo, [ao as u8, roughness as u8])
}

fn tile() -> Vec<u8> {
    let mut layers = vec![0; 12 * AREA];
    let mut heights = vec![0.; AREA];
    for (i, h) in heights.iter_mut().enumerate() {
        let (height, [r, g, b], [ao, roughness]) = bark(i % SIDE, i / SIDE);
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
pub extern "C" fn bark_surface() -> *const u8 {
    thread_local! { static TILE: Vec<u8> = tile(); }
    TILE.with(|t| t.as_ptr())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn repeatable_bark_layers_follow_the_trunk() {
        let bytes = tile();
        assert_eq!(bytes.len(), 12 * AREA);
        assert_eq!(bytes, tile());
        let mut slopes = [0_u32; 2];
        let mut lichen = 0;
        let mut cavities = 0;
        for i in 0..AREA {
            let (x, y) = (i % SIDE, i / SIDE);
            let texel = bark(x, y);
            assert_eq!(texel, bark(x + SIDE, y));
            assert_eq!(texel, bark(x, y + SIDE));
            for layer in 0..3 {
                assert_eq!(bytes[(layer * AREA + i) * 4 + 3], 255);
            }
            lichen += usize::from(bytes[i * 4 + 1] > bytes[i * 4]);
            let normal = &bytes[4 * (AREA + i)..];
            for k in 0..2 {
                slopes[k] += u32::from(normal[k].abs_diff(128));
            }
            assert!(normal[2] > 128);
            let orm = &bytes[4 * (2 * AREA + i)..];
            assert!(orm[1] > 190 && orm[2] == 0);
            cavities += usize::from(orm[0] < 180);
        }
        assert!(slopes[0] > slopes[1] * 3 / 2, "{slopes:?}");
        assert!((AREA / 100..AREA / 5).contains(&lichen), "{lichen}");
        assert!((AREA / 20..AREA / 3).contains(&cavities), "{cavities}");
    }
}
