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

fn compose_local(pose: &[f64]) -> Matrix {
    let (px, py, pz) = (pose[0], pose[1], pose[2]);
    let (x, y, z, w) = (pose[3], pose[4], pose[5], pose[6]);
    let (sx, sy, sz) = (pose[7], pose[8], pose[9]);
    let (x2, y2, z2) = (x + x, y + y, z + z);
    let (xx, xy, xz) = (x * x2, x * y2, x * z2);
    let (yy, yz, zz) = (y * y2, y * z2, z * z2);
    let (wx, wy, wz) = (w * x2, w * y2, w * z2);
    [
        (1. - (yy + zz)) * sx,
        (xy + wz) * sx,
        (xz - wy) * sx,
        0.,
        (xy - wz) * sy,
        (1. - (xx + zz)) * sy,
        (yz + wx) * sy,
        0.,
        (xz + wy) * sz,
        (yz - wx) * sz,
        (1. - (xx + yy)) * sz,
        0.,
        px,
        py,
        pz,
        1.,
    ]
}

fn multiply_affine(a: &Matrix, b: &Matrix) -> Matrix {
    let mut out = [0.; 16];
    for row in 0..3 {
        let (a0, a1, a2, a3) = (a[row], a[row + 4], a[row + 8], a[row + 12]);
        out[row] = a0 * b[0] + a1 * b[1] + a2 * b[2];
        out[row + 4] = a0 * b[4] + a1 * b[5] + a2 * b[6];
        out[row + 8] = a0 * b[8] + a1 * b[9] + a2 * b[10];
        out[row + 12] = a0 * b[12] + a1 * b[13] + a2 * b[14] + a3;
    }
    out[15] = 1.;
    out
}

#[derive(Default)]
struct Palette {
    input: Vec<Matrix>,
    parents: Vec<i32>,
    pose_input: Vec<f64>,
    worlds: Vec<Matrix>,
    output: Vec<Rows>,
    joints: usize,
    used: usize,
    pose_joints: usize,
    pose_count: usize,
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

/// Parent index per bone in topological order (`-1` attaches to the figure root).
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn palette_parents(joints: usize) -> *mut i32 {
    PALETTE.with_borrow_mut(|p| {
        // Replacing the hierarchy invalidates the previous batch even when
        // the next skeleton is smaller and its pose has not yet arrived.
        p.pose_joints = 0;
        p.pose_count = 0;
        if joints == 0 || joints > 256 {
            p.parents.clear();
            return std::ptr::null_mut();
        }
        p.parents.resize(joints, -1);
        p.parents.fill(-1);
        p.parents.as_mut_ptr()
    })
}

/// Inverse bind matrices (`joints * 16`), then per figure: root world matrix (`16`)
/// followed by `joints` local `(px, py, pz, qx, qy, qz, qw, sx, sy, sz)` records.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn palette_pose_input(joints: usize, count: usize) -> *mut f64 {
    PALETTE.with_borrow_mut(|p| {
        if joints == 0
            || joints > 256
            || count == 0
            || count > palette_capacity()
            || p.parents.len() != joints
        {
            p.pose_joints = 0;
            p.pose_count = 0;
            return std::ptr::null_mut();
        }
        let stride = 16 + joints * 10;
        let needed = joints * 16 + count * stride;
        if p.pose_input.len() < needed {
            p.pose_input.resize(needed, 0.);
        }
        if p.worlds.len() < joints {
            p.worlds.resize(joints, [0.; 16]);
        }
        let out_size = joints * count;
        if p.output.len() < out_size {
            p.output.resize(out_size, [0.; 12]);
        }
        p.pose_joints = joints;
        p.pose_count = count;
        p.pose_input.as_mut_ptr()
    })
}

/// Propagate local bone poses through the skeleton hierarchy in f64 and pack
/// the three affine shader rows in f32.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn palette_pose_rows() -> *const f32 {
    PALETTE.with_borrow_mut(|p| {
        let joints = p.pose_joints;
        let count = p.pose_count;
        if joints == 0 || count == 0 {
            return std::ptr::null();
        }
        for (j, &parent) in p.parents[..joints].iter().enumerate() {
            if parent < -1 || parent >= j as i32 {
                return std::ptr::null();
            }
        }
        let rest_len = joints * 16;
        let stride = 16 + joints * 10;
        let (rest_raw, figures_raw) = p.pose_input.split_at(rest_len);
        for (idx, output) in p.output[..joints * count]
            .chunks_exact_mut(joints)
            .enumerate()
        {
            let figure = &figures_raw[idx * stride..(idx + 1) * stride];
            let root: Matrix = figure[..16].try_into().unwrap();
            let poses = &figure[16..];
            for j in 0..joints {
                let local = compose_local(&poses[j * 10..(j + 1) * 10]);
                let parent = p.parents[j];
                let world = if parent < 0 {
                    multiply_affine(&root, &local)
                } else {
                    multiply_affine(&p.worlds[parent as usize], &local)
                };
                p.worlds[j] = world;
                let bind: Matrix = rest_raw[j * 16..(j + 1) * 16].try_into().unwrap();
                transform(&world, &bind, &mut output[j]);
            }
        }
        p.output.as_ptr().cast()
    })
}

#[test]
fn palette_pose_propagates_hierarchy_and_rejects_invalid_parents() {
    let parents_ptr = palette_parents(3);
    assert!(!parents_ptr.is_null());
    PALETTE.with_borrow_mut(|p| {
        p.parents[0] = -1;
        p.parents[1] = 0;
        p.parents[2] = 1;
    });
    assert!(!palette_pose_input(3, 1).is_null());
    PALETTE.with_borrow_mut(|p| {
        let mut eye = [0.; 16];
        for k in [0, 5, 10, 15] {
            eye[k] = 1.;
        }
        for j in 0..3 {
            p.pose_input[j * 16..(j + 1) * 16].copy_from_slice(&eye);
        }
        let mut root = eye;
        root[12] = 10.;
        root[13] = 2.;
        root[14] = -4.;
        let base = 48;
        p.pose_input[base..base + 16].copy_from_slice(&root);
        // Bone 0: translate (0, 1, 0), 90 deg around Z -> x' = -y, y' = x
        let s = std::f64::consts::FRAC_1_SQRT_2;
        p.pose_input[base + 16..base + 26].copy_from_slice(&[0., 1., 0., 0., 0., s, s, 1., 1., 1.]);
        // Bone 1: translate (0, 2, 0) in bone 0 frame -> (-2, 0, 0) in root frame
        p.pose_input[base + 26..base + 36]
            .copy_from_slice(&[0., 2., 0., 0., 0., 0., 1., 0.5, 0.5, 0.5]);
        // Bone 2: translate (0, 4, 0) in scaled bone 1 frame -> (-2, 0, 0) more in root frame
        p.pose_input[base + 36..base + 46]
            .copy_from_slice(&[0., 4., 0., 0., 0., 0., 1., 1., 1., 1.]);
    });
    assert!(!palette_pose_rows().is_null());
    PALETTE.with_borrow(|p| {
        let leaf = p.output[2];
        assert!((leaf[3] - 6.).abs() < 1e-5);
        assert!((leaf[7] - 3.).abs() < 1e-5);
        assert!((leaf[11] + 4.).abs() < 1e-5);
    });
    // Cycle / forward parent must be rejected.
    PALETTE.with_borrow_mut(|p| p.parents[1] = 1);
    assert!(palette_pose_rows().is_null());
    PALETTE.with_borrow_mut(|p| p.parents[1] = -2);
    assert!(palette_pose_rows().is_null());
    assert!(palette_parents(0).is_null());
    assert!(palette_parents(257).is_null());
    assert!(palette_pose_input(3, 65).is_null());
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

#[test]
fn replacing_parents_invalidates_pending_pose() {
    assert!(!palette_parents(3).is_null());
    assert!(!palette_pose_input(3, 1).is_null());
    assert!(!palette_parents(1).is_null());
    assert!(palette_pose_rows().is_null());
    assert!(palette_pose_input(3, 1).is_null());
    assert!(!palette_pose_input(1, 1).is_null());
    assert!(palette_parents(0).is_null());
    assert!(palette_pose_input(1, 1).is_null());
}
