//! A spray of overlapping broad leaves. Transparent pixels retain a
//! neutral tint so filtering the cutout will not add black fringes.
use super::{AREA, SIDE, grain};
use std::f32::consts::TAU;

fn tile() -> Vec<u8> {
    let mut pixels = [163, 165, 155, 0].repeat(AREA);
    for i in 0..165 {
        let random = |j| 0.5 + grain(i, j, SIDE);
        let angle = TAU * random(0);
        let radius = random(1).sqrt() * (87. + 10. * (angle * 5.).sin());
        let (s, c) = angle.sin_cos();
        let base = (128. + radius * c, 128. + radius * s);
        let tilt = angle + grain(i, 2, SIDE) * 2.;
        for j in 0..16 {
            let k = 4 + j * 5;
            let (sin, cos) = (tilt + 2.4 * j as f32 + random(k)).sin_cos();
            let reach = random(k + 1) * 16.;
            let (x, y) = (base.0 + cos * reach, base.1 + sin * reach);
            let half = 3. + random(k + 2) * 3.;
            let width = half * (0.32 + 0.22 * random(k + 3));
            let light = 120. + random(3) * 57. + random(k + 4) * 53. + reach;
            for dy in -6..=6 {
                for dx in -6..=6 {
                    let (u, v) = (x as i32 + dx, y as i32 + dy);
                    let (a, b) = (u as f32 - x, v as f32 - y);
                    let t = (a * cos + b * sin) / half;
                    let w = (a * sin - b * cos) / width;
                    if t * t + w * w + 0.35 * t.abs() * w.abs() > 1. {
                        continue;
                    }
                    let tone = light + if w.abs() < 0.15 { 19. } else { w * 26. };
                    let at = (u as usize + v as usize * SIDE) * 4;
                    pixels[at..at + 4].copy_from_slice(&[
                        tone as u8,
                        (tone + 3.) as u8,
                        (tone * 0.88) as u8,
                        255,
                    ]);
                }
            }
        }
    }
    pixels
}

#[cfg(target_arch = "wasm32")]
#[unsafe(no_mangle)]
pub extern "C" fn leaf_surface() -> *const u8 {
    thread_local! { static TILE: Vec<u8> = tile(); }
    TILE.with(|t| t.as_ptr())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn spray_has_an_open_edge_and_dense_core() {
        let rgba = tile();
        assert_eq!(rgba, tile());
        let mut core = 0;
        let mut outer = 0;
        for (i, p) in rgba.as_chunks::<4>().0.iter().enumerate() {
            if p[3] == 0 {
                continue;
            }
            let (x, y) = (i % SIDE, i / SIDE);
            assert!((4..252).contains(&x) && (4..252).contains(&y));
            if (64..192).contains(&x) && (64..192).contains(&y) {
                core += 1;
            } else {
                outer += 1;
            }
        }
        assert!(
            core > 8500 && outer > 4200 && outer < 18000,
            "{core} {outer}"
        );
    }
}
