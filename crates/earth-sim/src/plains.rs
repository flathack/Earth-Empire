//! Version 1 of the 100 m plains map. Preserve draw order, arithmetic order
//! and resource order because saved games depend on all three.
use std::f64::consts::TAU;

pub const VERSION: u32 = 1;

#[derive(Debug, PartialEq)]
pub struct Layout {
    pub starts: Vec<[f64; 2]>,
    /// Resource IDs: stone 0, iron 1, gold 2, tree 3.
    pub resources: Vec<(u32, [f64; 2])>,
    /// Input to the next draw, independent of renderer randomness.
    pub state: u32,
}

fn quantize(n: f64) -> f64 {
    // JavaScript Math.round resolves exact halves toward positive infinity.
    let scaled = n * 1000.0;
    if scaled.fract() == -0.5 {
        scaled.ceil() / 1000.0
    } else {
        scaled.round() / 1000.0
    }
}

fn polar(radius: f64, angle: f64) -> [f64; 2] {
    [
        quantize(radius * angle.sin()),
        quantize(radius * angle.cos()),
    ]
}

/// Camera offset from the town towards the centre, turned to put the
/// starting wood behind the town and the workers in the foreground.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn plains_yaw(x: f64, z: f64) -> f64 {
    x.atan2(z) + std::f64::consts::PI - 0.48
}

/// Rotate the local starting formation about a town at (x, z).
pub fn radial_position(x: f64, z: f64, dx: f64, dz: f64) -> [f64; 2] {
    let r = x.hypot(z);
    [
        quantize(x + (z * dx + x * dz) / r),
        quantize(z + (z * dz - x * dx) / r),
    ]
}

pub fn layout(count: u32, seed: u32) -> Option<Layout> {
    if !(1..=8).contains(&count) {
        return None;
    }
    let mut state = seed;
    let mut draw = || {
        state = state.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
        f64::from(state) / 4_294_967_296.0
    };
    for _ in 0..5 {
        draw();
    }
    let turn = draw() * TAU;
    let radius = 32.0 + 2.0 * draw();
    let sector = |i| TAU * f64::from(i) / f64::from(count);
    let starts = (0..count)
        .map(|i| polar(radius, turn + sector(i)))
        .collect();

    // Rotate each cluster around the centre for equal access from all towns.
    let width = if count >= 7 { 2 } else { 3 };
    let mut resources = Vec::with_capacity(((3 + 2 * width) * count) as usize);
    let mut ring = |r: f64, angle: f64, kind: u32| {
        for i in 0..count {
            resources.push((kind, polar(r, angle + turn + sector(i))));
        }
    };
    let shift = (draw() * 3.0) as u32;
    for j in 0..3 {
        let angle = (f64::from(j) + 0.37 + 0.26 * draw()) * TAU / f64::from(3 * count);
        ring(12.0 + draw() * 1.7, angle, (j + shift) % 3);
    }
    let bend = draw() * 0.18;
    for row in [0.0, 1.0] {
        for j in 0..width {
            let offset = f64::from(j) - f64::from(width - 1) / 2.0;
            ring(8.7 - row * 2.35, offset * 0.34 + bend + row * 0.085, 3);
        }
    }
    Some(Layout {
        starts,
        resources,
        state,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn javascript_half_rounding() {
        assert_eq!(quantize(-1.2345), -1.234);
        assert_eq!(quantize(1.2345), 1.235);
        assert!(quantize(-0.0005).is_sign_negative());
    }

    #[test]
    fn seed_42_matches_the_two_browser_fixture() {
        let map = layout(2, 42).unwrap();
        assert_eq!(map.starts, [[5.281, 32.468], [-5.281, -32.468]]);
        assert_eq!(map.resources[0], (0, [9.693, 9.669]));
        assert_eq!(map.resources[17], (3, [-4.06, -4.883]));
        assert_eq!(map.state, 2_561_818_183);
        let [x, z] = map.starts[0];
        assert_eq!(radial_position(x, z, 7.0, 1.0), [12.351, 32.331]);
    }

    #[test]
    fn starting_camera_separates_workers_and_wood_on_every_seat() {
        for seed in [0, 42, u32::MAX] {
            for seats in 2..=8 {
                let rows = crate::map_rows(seats, Some(seed)).unwrap();
                let entities = rows[4..].as_chunks::<3>().0;
                for seat in 0..seats as usize {
                    let start = &entities[24 * seat..][..24];
                    let [_, x, z] = start[0];
                    let (s, c) = plains_yaw(x, z).sin_cos();
                    let depth = |[_, px, pz]: &[f64; 3]| s * (px - x) + c * (pz - z);
                    assert!(start[2..6].iter().all(|row| depth(row) > 3.));
                    assert!(start[12..].iter().all(|row| depth(row) < -5.));
                }
            }
        }
    }

    #[test]
    fn bounds_and_compact_woods() {
        assert!(layout(0, 0).is_none());
        assert!(layout(9, 0).is_none());
        let single = layout(1, 0).unwrap();
        assert_eq!(single.state, 28_987_765);
        assert_eq!(single.resources[0], (1, [-12.598, 3.163]));
        let full = layout(8, u32::MAX).unwrap();
        assert_eq!(full.state, 3_343_299_440);
        assert_eq!(full.resources[0], (2, [-7.555, 10.445]));
        assert_eq!(full.resources[55], (3, [-5.875, 2.411]));
        for n in 1..=8 {
            let map = layout(n, 42).unwrap();
            assert_eq!(map.starts.len(), n as usize);
            assert_eq!(map.resources.len(), n as usize * if n >= 7 { 7 } else { 9 });
        }
    }
}
