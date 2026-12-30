//! Client presentation only. The visual clock may stop during a replay.
//! Local X is starboard, Y up, Z forward. The waterplane is y=0.
#[derive(Clone, Copy)]
struct Pose {
    height: f64,
    pitch: f64,
    roll: f64,
}

fn pose(level: u32, id: u32, elapsed_ms: f64) -> Pose {
    let t = if elapsed_ms.is_finite() {
        elapsed_ms.max(0.) * 0.001
    } else {
        0.
    };
    let phase = f64::from(id % 157) * 0.37;
    let side = if id.is_multiple_of(2) { 1. } else { -1. };
    // Broken logs remain buoyant. A flooded steel hull settles deeper.
    let draft = match level {
        0..=1 => 0.018,
        2..=4 => 0.06,
        5..=7 => 0.1,
        _ => 0.14,
    };
    let decay = (-1.9 * t).exp();
    let swell = (1.38 * t + phase).sin();
    Pose {
        height: -draft + (draft + 0.07) * decay * (5.1 * t).cos() + 0.014 * swell,
        pitch: 0.055 + 0.018 * swell + 0.15 * decay * (4.4 * t).sin(),
        roll: side * (0.13 - 0.12 * decay * (4.8 * t).cos()) + 0.024 * (1.16 * t + phase).cos(),
    }
}

#[cfg(target_arch = "wasm32")]
#[unsafe(no_mangle)]
pub extern "C" fn wreck_pose(level: u32, id: u32, elapsed_ms: f64) -> *const f64 {
    use std::cell::Cell;
    thread_local! { static OUTPUT: Cell<[f64;3]> = const { Cell::new([0.;3]) }; }
    let p = pose(level, id, elapsed_ms);
    OUTPUT.with(|buf| {
        buf.set([p.height, p.pitch, p.roll]);
        buf.as_ptr().cast()
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn list_and_draft_settle_but_the_raft_stays_afloat() {
        for level in 0..=10 {
            let start = pose(level, 2, 0.);
            let settled = pose(level, 2, 5000.);
            assert!(start.height > 0.05 && start.roll.abs() < 0.04);
            assert!(settled.height < 0. && settled.roll > 0.1);
            assert!(pose(level, 3, 5000.).roll < -0.1);
            assert!(pose(level, 2, 620.).roll > settled.roll);
            for t in [-1., f64::NAN, f64::INFINITY, 0., 180., 550., 1000., 1e9] {
                let p = pose(level, 2, t);
                assert!(p.height.abs() < 0.3 && p.pitch.abs() < 0.23 && p.roll.abs() < 0.28);
            }
        }
        assert!(pose(0, 10, 8000.).height > -0.04);
        assert!(pose(10, 10, 8000.).height < -0.12);
    }
}
