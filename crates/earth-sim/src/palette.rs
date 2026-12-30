//! Pack Three.js column-major matrices into the three affine rows used by
//! the crowd vertex and shadow shaders. Never round before the final store.
use std::cell::RefCell;

type Matrix = [f64; 16];
type Rows = [f32; 12];

fn transform(world: &Matrix, rest: &Matrix, rows: &mut Rows) {
    for row in 0..3 {
        for col in 0..4 {
            let k = col * 4;
            rows[row * 4 + col] = (world[row] * rest[k]
                + world[row + 4] * rest[k + 1]
                + world[row + 8] * rest[k + 2]
                + world[row + 12] * rest[k + 3]) as f32;
        }
    }
}

#[derive(Default)]
struct Palette {
    input: Vec<Matrix>,
    output: Vec<Rows>,
    joints: usize,
    used: usize,
}
thread_local! {
    static PALETTE: RefCell<Palette> = RefCell::new(Palette::default());
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn palette_capacity() -> usize {
    64
}

/// First row of matrices contains inverse bind transforms, followed by
/// one row per figure. Storage is borrowed until the next batch.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn palette_input(joints: usize, count: usize) -> *mut f64 {
    PALETTE.with_borrow_mut(|p| {
        if joints == 0 || joints > 256 || count == 0 || count > palette_capacity() {
            p.joints = 0;
            return std::ptr::null_mut();
        }
        let size = joints * count;
        p.joints = joints;
        if p.input.len() < size + joints {
            p.input.resize(size + joints, [0.; 16]);
        }
        p.used = size;
        if p.output.len() < size {
            p.output.resize(size, [0.; 12]);
        }
        p.input.as_mut_ptr().cast()
    })
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn palette_rows() -> *const f32 {
    PALETTE.with_borrow_mut(|p| {
        if p.joints == 0 {
            return std::ptr::null();
        }
        let (rest, worlds) = p.input.split_at(p.joints);
        for (pose, output) in worlds
            .chunks_exact(p.joints)
            .zip(p.output[..p.used].chunks_exact_mut(p.joints))
        {
            for ((world, bind), rows) in pose.iter().zip(rest).zip(output) {
                transform(world, bind, rows);
            }
        }
        p.output.as_ptr().cast()
    })
}

#[test]
fn palette_keeps_pose_and_joint_order_across_resizes() {
    for count in [4, 64, 1, 7] {
        assert!(!palette_input(2, count).is_null());
        PALETTE.with_borrow_mut(|p| {
            for (i, m) in p.input.iter_mut().enumerate() {
                *m = [0.; 16];
                for j in [0, 5, 10, 15] {
                    m[j] = 1.;
                }
                m[12] = i as f64;
                m[13] = if i < 2 { -0.025 } else { 0.125 };
            }
        });
        assert!(!palette_rows().is_null());
        PALETTE.with_borrow(|p| {
            for (i, row) in p.output[..p.used].iter().enumerate() {
                assert_eq!(
                    *row,
                    [
                        1.,
                        0.,
                        0.,
                        (i + 2 + i % 2) as f32,
                        0.,
                        1.,
                        0.,
                        0.1,
                        0.,
                        0.,
                        1.,
                        0.
                    ]
                )
            }
        });
    }
    for (joints, count) in [(0, 2), (1, 0), (257, 1), (2, 65), (255, usize::MAX)] {
        assert!(palette_input(joints, count).is_null());
        assert!(palette_rows().is_null());
    }
}
