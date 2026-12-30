//! A spray of overlapping broad leaves. Transparent pixels retain a
//! neutral tint so filtering the cutout will not add black fringes.
use super::{AREA, SIDE, grain};
use std::f32::consts::TAU;

fn tile(climate: u32) -> Vec<u8> {
    let mut pixels = [163, 165, 155, 0].repeat(AREA);
    // More shoots for dense evergreen sprays, fewer for open dry crowns.
    let (shoots, count, length, aspect) = match climate {
        1 => (222, 24, 1.33, 0.30),
        2 => (139, 20, 0.88, 0.85),
        _ => (165, 16, 1., 1.),
    };
    let extent = if climate == 1 { 8 } else { 6 };
    for i in 0..shoots {
        let random = |j| 0.5 + grain(i, j, SIDE);
        let angle = TAU * random(0);
        let radius = random(1).sqrt() * (87. + 10. * (angle * 5.).sin());
        let (s, c) = angle.sin_cos();
        let base = (128. + radius * c, 128. + radius * s);
        let tilt = angle + grain(i, 2, SIDE) * 2.;
        for j in 0..count {
            let k = 4 + j * 5;
            let (sin, cos) = (tilt + 2.4 * j as f32 + random(k)).sin_cos();
            let reach = random(k + 1) * 16.;
            let (x, y) = (base.0 + cos * reach, base.1 + sin * reach);
            let half = (3. + random(k + 2) * 3.) * length;
            let width = half * aspect * (0.32 + 0.22 * random(k + 3));
            let light = 120. + random(3) * 57. + random(k + 4) * 53. + reach;
            for dy in -extent..=extent {
                for dx in -extent..=extent {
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
    thread_local! { static TILE: Vec<u8> = tile(0); }
    TILE.with(|t| t.as_ptr())
}

#[cfg(target_arch = "wasm32")]
#[unsafe(no_mangle)]
pub extern "C" fn climate_leaf_surface(climate: u32) -> *const u8 {
    thread_local! {
        static NEEDLES: Vec<u8> = tile(1);
        static LEAFLETS: Vec<u8> = tile(2);
    }
    match climate {
        1 => NEEDLES.with(|t| t.as_ptr()),
        2 => LEAFLETS.with(|t| t.as_ptr()),
        _ => leaf_surface(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn climate_sprays_leave_clear_mip_borders() {
        let temperate = tile(0);
        for climate in [1, 2] {
            let rgba = tile(climate);
            assert_eq!(rgba, tile(climate));
            assert_ne!(rgba, temperate);
            let mut covered = 0;
            for (i, p) in rgba.as_chunks::<4>().0.iter().enumerate() {
                if p[3] == 0 {
                    continue;
                }
                assert!((3..253).contains(&(i % SIDE)) && (3..253).contains(&(i / SIDE)));
                covered += 1;
            }
            assert!((14000..34000).contains(&covered), "{climate} {covered}");
        }
    }

    #[test]
    fn spray_has_an_open_edge_and_dense_core() {
        let rgba = tile(0);
        assert_eq!(rgba, tile(0));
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
