//! Periodic texture fields and tangent-space normals shared by surface materials.
pub(crate) const SIDE: usize = 256;
pub(crate) const AREA: usize = SIDE * SIDE;

pub(crate) fn grain(x: usize, y: usize, period: usize) -> f32 {
    let a = (x % period) as u32;
    let b = (y % period) as u32;
    let mut v = a.wrapping_mul(2654435761) ^ b.wrapping_mul(2246822519) ^ 0x68bc21eb;
    v = (v ^ (v >> 16)).wrapping_mul(0x7feb352d);
    v = (v ^ (v >> 15)).wrapping_mul(0x846ca68b);
    (v ^ (v >> 16)) as f32 / u32::MAX as f32 - 0.5
}

pub(crate) fn strata(x: usize, y: usize, step: usize) -> f32 {
    let smooth = |i: usize| {
        let t = (i % step) as f32 / step as f32;
        t * t * (3.0 - 2.0 * t)
    };
    let (u, v) = (smooth(x), smooth(y));
    let row = |j| {
        let sample = |i| grain(i, j, SIDE / step);
        sample(x / step) * (1. - u) + sample(x / step + 1) * u
    };
    row(y / step) * (1. - v) + row(y / step + 1) * v
}

pub(crate) fn normals(layers: &mut [u8], heights: &[f32]) {
    for i in 0..AREA {
        let x = i % SIDE;
        let dx = heights[i - x + (x + SIDE - 1) % SIDE] - heights[i - x + (x + 1) % SIDE];
        let dy = heights[(i + AREA - SIDE) % AREA] - heights[(i + SIDE) % AREA];
        let scale = 127. / (1. + dx * dx + dy * dy).sqrt();
        let at = 4 * AREA + i * 4;
        layers[at..at + 4].copy_from_slice(&[
            (128. + dx * scale) as u8,
            (128. + dy * scale) as u8,
            (128. + scale) as u8,
            255,
        ]);
    }
}

#[cfg(any(test, target_arch = "wasm32"))]
mod bark;
#[cfg(any(test, target_arch = "wasm32"))]
mod keep;
#[cfg(any(test, target_arch = "wasm32"))]
mod leaves;
#[cfg(any(test, target_arch = "wasm32"))]
mod soil;
