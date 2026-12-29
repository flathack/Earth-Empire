//! Lane allocation for the ten-unit ford. Saved orders retain their
//! coordinates and movement version across restarts.

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn bridge_lane(index: u32, target_z: f64) -> f64 {
    target_z.signum() * (0.6 + 0.96 * f64::from(index % 5))
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn bridge_wide_lane(index: u32, count: u32, version: u32) -> f64 {
    if version == 2 {
        return 0.96 * (f64::from(index % 10) - 4.5);
    }
    if count < 2 {
        return 0.;
    }
    // Keep the formation's columns and half a unit of margin at each edge.
    let columns = f64::from(count).sqrt().ceil() as u32;
    let span = f64::from(columns - 1);
    let gap = (9. / span).min(1.25);
    gap * (f64::from(index % columns) - span / 2.)
}

/// A one-way column on the destination side can turn early. A column
/// crossing its neighbours stays on its line a little longer. Never send
/// a short move past its own destination or shorten the opposing ramp.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn bridge_exit(version: u32, count: u32, wide_lane: f64, x: f64, z: f64) -> f64 {
    // Stagger only when adjacent columns are closer than a body diameter.
    let span = f64::from(count).sqrt().ceil() - 1.;
    if version < 6 || span * 0.7 <= 9. || wide_lane == 0. || x == 0. {
        return 7.;
    }
    let offset = if wide_lane.signum() == x.signum() {
        6_f64
    } else {
        8_f64
    };
    offset.min(z.abs())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn formation_columns_use_the_width_in_both_directions() {
        for n in 2..=200 {
            let columns = f64::from(n).sqrt().ceil() as u32;
            for i in 0..n {
                let lane = bridge_wide_lane(i, n, 6);
                assert!(lane.abs() <= 4.5 + 1e-12);
                assert_eq!(lane, bridge_wide_lane(i % columns, n, 5));
                assert_eq!(bridge_lane(i, 8.), -bridge_lane(i, -8.));
            }
        }
        assert_eq!(bridge_wide_lane(0, 200, 6), -4.5);
        assert_eq!(bridge_wide_lane(14, 200, 6), 4.5);
    }
    #[test]
    fn only_new_one_way_orders_stagger_the_exit() {
        for side in [-1., 1.] {
            for version in 1..=5 {
                assert_eq!(bridge_exit(version, 200, 2., 4., side * 26.), 7.);
            }
            assert_eq!(bridge_exit(6, 200, 2., 4., side * 26.), 6.);
            assert_eq!(bridge_exit(6, 200, -2., 4., side * 26.), 8.);
            assert_eq!(bridge_exit(6, 200, -2., 4., side * 7.5), 7.5);
            assert_eq!(bridge_exit(6, 200, 0., 4., side * 26.), 7.);
            assert_eq!(bridge_exit(6, 169, -2., 4., side * 26.), 7.);
        }
    }
}
