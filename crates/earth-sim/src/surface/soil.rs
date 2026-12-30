//! Low-frequency soil variation for distant terrain. One red channel,
//! independent of the simulation map, terrain height and building rules.
use super::{AREA, SIDE, grain, strata};

fn shade(x: usize, z: usize) -> u8 {
    let (x, z) = (x % SIDE, z % SIDE);
    let value = 0.29 * strata(x, z, 32)
        + 0.21 * strata(x + 13, z, 16)
        + 0.17 * strata(x, z + 11, 8)
        + 0.14 * strata(x + 23, z, 4)
        + 0.11 * strata(x, z + 41, 2)
        + 0.08 * grain(x, z, SIDE);
    (128. + 255. * value) as u8
}

fn tile() -> Vec<u8> {
    (0..AREA).map(|i| shade(i % SIDE, i / SIDE)).collect()
}

#[cfg(target_arch = "wasm32")]
#[unsafe(no_mangle)]
pub extern "C" fn soil_surface() -> *const u8 {
    thread_local! { static TILE: Vec<u8> = tile(); }
    TILE.with(|t| t.as_ptr())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn soil_wraps_without_a_brightness_shift_or_short_repeat() {
        let data = tile();
        assert_eq!(data.len(), AREA);
        let mut total = 0;
        let mut difference = 0;
        for (i, &v) in data.iter().enumerate() {
            let (x, z) = (i % SIDE, i / SIDE);
            assert_eq!(v, shade(x + SIDE, z));
            assert_eq!(v, shade(x, z + SIDE));
            total += usize::from(v);
            difference += usize::from(v.abs_diff(shade(x + 16, z)));
        }
        assert!((120..136).contains(&(total / AREA)));
        assert!(difference / AREA > 9);
    }
}
