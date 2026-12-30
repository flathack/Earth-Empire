//! Lane allocation for the ten-unit ford. Saved orders retain their
//! coordinates and movement version across restarts.

pub mod crossing;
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

/// Once a mover is this close to the ramp, switching the entry lane
/// would force a lateral turn into the approaching column.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn bridge_committed(lane: f64, z: f64) -> bool {
    z * lane.signum() >= -4.65
}

/// Keep the entry lane through the midpoint. With late countertraffic,
/// merge onto the direction's half before leaving the ramp.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn bridge_column(z: f64, lane: f64, entry: f64, extended: bool) -> f64 {
    if extended && z * lane.signum() > 0. {
        lane
    } else {
        entry
    }
}

/// Return the next longitudinal target, or zero once the crossing is done.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn bridge_target(
    x: f64,
    z: f64,
    lane: f64,
    column: f64,
    goal_z: f64,
    exit: f64,
    extended: bool,
) -> f64 {
    let side = lane.signum();
    let end = if extended {
        12_f64.min(goal_z.abs())
    } else {
        exit
    };
    if z * side >= end - 0.15 {
        return 0.;
    }
    if !bridge_committed(lane, z) && (x - column).abs() > 0.65 {
        -5. * side
    } else {
        end * side
    }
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

    #[test]
    fn late_countertraffic_preserves_entry_and_clears_the_ramp() {
        for side in [-1., 1.] {
            let lane = 1.56 * side;
            let entry = -2.5 * side;
            assert!(!bridge_committed(lane, -4.651 * side));
            assert!(bridge_committed(lane, -4.65 * side));
            assert_eq!(bridge_column(0., lane, entry, true), entry);
            assert_eq!(bridge_column(0.01 * side, lane, entry, true), lane);
            assert_eq!(bridge_column(0.01 * side, lane, entry, false), entry);
            let target = |z, goal| bridge_target(0., z * side, lane, entry, goal * side, 7., true);
            assert_eq!(target(-5., 26.), -5. * side);
            assert_eq!(target(-4.65, 26.), 12. * side);
            assert_eq!(target(6., 8.), 8. * side);
            assert_eq!(target(11.85, 26.), 0.);
        }
    }
}
