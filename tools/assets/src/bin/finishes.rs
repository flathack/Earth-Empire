//! Bake repeating, linear-space mount surfaces. Run from the repository root.
use std::{fs::File, io::BufWriter};
const N: usize = 256;
const TYPES: [&str; 4] = ["hide", "coat", "leather", "wood"];

fn noise(u: f32, v: f32, w: i32, h: i32, seed: u32) -> f32 {
    let x = u * w as f32;
    let y = v * h as f32;
    let ix = x.floor() as i32;
    let iy = y.floor() as i32;
    let sample = |i: i32, j: i32| {
        let mut a = seed
            ^ ((ix + i).rem_euclid(w) as u32).wrapping_mul(0x9e3779b9)
            ^ ((iy + j).rem_euclid(h) as u32).wrapping_mul(0x85ebca6b);
        a = (a ^ (a >> 16)).wrapping_mul(0x7feb352d);
        a = (a ^ (a >> 15)).wrapping_mul(0x846ca68b);
        (a ^ (a >> 16)) as f32 / u32::MAX as f32 - 0.5
    };
    let smooth = |t: f32| t * t * (3. - 2. * t);
    let t = smooth(x - x.floor());
    let s = smooth(y - y.floor());
    let row = |j| sample(0, j) * (1. - t) + sample(1, j) * t;
    row(0) * (1. - s) + row(1) * s
}

// Brightness multiplier, perceptual roughness, relief in texels.
fn surface(kind: &str, u: f32, v: f32) -> [f32; 3] {
    let patch = noise(u, v, 5, 4, 91);
    let fleck = noise(u, v, 39, 45, 932);
    let grain = noise(u, v, 197, 213, 721);
    let x = u + 0.052 * patch + 0.005 * fleck;
    let y = v + 0.061 * noise(u, v, 3, 5, 19) + 0.011 * noise(u, v, 13, 16, 75);
    match kind {
        "hide" => {
            let furrow = |n: f32| (1. - n.abs() * 9.).max(0.).powi(2);
            let fold = furrow(noise(x, y, 6, 19, 77)) + 0.55 * furrow(noise(x, y, 13, 6, 78));
            let pores = noise(x, y, 90, 88, 717);
            [
                0.85 + 0.24 * patch + 0.14 * pores - 0.26 * fold + 0.07 * grain,
                0.87 + 0.18 * fleck + 0.1 * fold,
                0.42 * pores + 0.23 * grain - 1.42 * fold,
            ]
        }
        "coat" => {
            let hair = noise(x, v, 180, 13, 17) + 0.55 * noise(x, y, 99, 9, 38);
            [
                0.83 + 0.33 * patch + 0.3 * hair + 0.11 * grain,
                0.58 + 0.25 * hair + 0.19 * patch,
                0.48 * hair + 0.1 * grain,
            ]
        }
        "leather" => {
            let pits = noise(x, y, 97, 88, 3).abs();
            [
                0.77 + 0.31 * fleck + 0.28 * pits,
                0.55 + 0.2 * patch + 0.37 * pits,
                0.25 * grain + 0.83 * pits,
            ]
        }
        "wood" => {
            let ring = (y * std::f32::consts::TAU * 13. + 3. * noise(u, v, 3, 8, 7)).cos();
            let streak = noise(u, y, 7, 132, 27);
            [
                0.79 + 0.14 * patch + 0.38 * streak - 0.22 * ring.powi(9) + 0.11 * grain,
                0.72 + 0.26 * streak - 0.12 * ring,
                0.68 * streak - 0.27 * ring.powi(9) + 0.13 * grain,
            ]
        }
        _ => unreachable!(),
    }
}
fn byte(x: f32) -> u8 {
    (x * 255.).round() as u8
}
fn bake(kind: &str) -> [Vec<u8>; 3] {
    let field: Vec<_> = (0..N * N)
        .map(|i| surface(kind, (i % N) as f32 / N as f32, (i / N) as f32 / N as f32))
        .collect();
    let mut normal = Vec::with_capacity(N * N * 3);
    for y in 0..N {
        for x in 0..N {
            let height = |i: usize, j: usize| field[j % N * N + i % N][2];
            let dx = height(x + 1, y) - height(x + N - 1, y);
            let dy = height(x, y + 1) - height(x, y + N - 1);
            // PNG rows point down and texture V points up.
            let n = glam::Vec3::new(-dx, dy, 2.).normalize();
            normal.extend(n.to_array().map(|t| byte(t * 0.5 + 0.5)));
        }
    }
    [
        field.iter().map(|p| byte(p[0])).collect(),
        field.iter().map(|p| byte(p[1])).collect(),
        normal,
    ]
}
fn main() -> Result<(), Box<dyn std::error::Error>> {
    for kind in TYPES {
        for (suffix, data) in ["tone", "rough", "normal"].into_iter().zip(bake(kind)) {
            let file = File::create(format!("web/mounts/{kind}-{suffix}.png"))?;
            let mut png = png::Encoder::new(BufWriter::new(file), N as u32, N as u32);
            png.set_color(if suffix == "normal" {
                png::ColorType::Rgb
            } else {
                png::ColorType::Grayscale
            });
            png.write_header()?.write_image_data(&data)?;
        }
    }
    Ok(())
}

#[test]
fn periodic_surfaces_and_unit_normals() {
    for kind in TYPES {
        for i in 0..N {
            let t = i as f32 / N as f32;
            for (a, b) in [
                (surface(kind, 0., t), surface(kind, 1., t)),
                (surface(kind, t, 0.), surface(kind, t, 1.)),
            ] {
                for (left, right) in a.into_iter().zip(b) {
                    assert!((left - right).abs() < 0.0001);
                }
            }
        }
        let [tone, rough, normal] = bake(kind);
        for map in [tone, rough] {
            assert!(map.iter().max().unwrap() - map.iter().min().unwrap() > 30)
        }
        for p in normal.as_chunks::<3>().0 {
            let n = glam::Vec3::from_array([p[0], p[1], p[2]].map(|x| x as f32 / 127.5 - 1.));
            assert!(n.z > 0. && (n.length() - 1.).abs() < 0.008);
        }
    }
}
