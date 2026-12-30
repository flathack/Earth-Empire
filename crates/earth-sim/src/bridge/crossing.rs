//! Coordinate both directions when a new order enters the active queue.
use super::{
    bridge_column, bridge_committed, bridge_exit, bridge_lane, bridge_target, bridge_wide_lane,
};
use crate::navigation::Point;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Crossing {
    pub lane: f64,
    pub wide: Option<f64>,
    pub exit: Option<f64>,
    pub extended: bool,
}

impl Crossing {
    /// Called only on the river map. For a queued order the previous waypoint,
    /// not the unit's present position, determines the departure bank.
    pub fn plan(version: u32, index: u32, count: u32, from_z: f64, [x, z]: Point) -> Option<Self> {
        if version == 0
            || count < 2
            || index >= count
            || from_z.abs() <= 4.
            || z.abs() < 7.
            || from_z * z >= 0.
        {
            return None;
        }
        let wide = (version >= 2).then(|| bridge_wide_lane(index, count, version));
        let exit = wide
            .map(|w| bridge_exit(version, count, w, x, z))
            .filter(|&v| v != 7.);
        Some(Self {
            lane: bridge_lane(index, z),
            wide,
            exit,
            extended: false,
        })
    }

    pub fn next(self, [x, z]: Point, goal_z: f64) -> Option<Point> {
        let column = bridge_column(z, self.lane, self.wide.unwrap_or(self.lane), self.extended);
        let target = bridge_target(
            x,
            z,
            self.lane,
            column,
            goal_z,
            self.exit.unwrap_or(7.),
            self.extended,
        );
        (target != 0.).then_some([column, target])
    }
}

/// Each row represents an active crossing order, in entity order.
/// The fourth field starts as a wide-lane presence flag and is replaced
/// with changes to apply. A zero coordinate is itself a valid wide lane.
pub fn coordinate(version: u32, rows: &mut [[f64; 4]]) {
    let (mut positive, mut negative, mut occupied) = (false, false, false);
    for &[lane, z, alive, wide] in rows.iter() {
        if alive == 0. {
            continue;
        }
        positive |= lane > 0.;
        negative |= lane < 0.;
        occupied |= wide != 0. && bridge_committed(lane, z);
    }
    let split = version >= 2 && positive && negative;
    let extend = split && version >= 4 && occupied;
    for [lane, z, _, change] in rows {
        // Keep the entry lane for units already on the ramp. Even a late
        // counter-order must not turn them sideways into the opposing queue.
        let narrow = split && !bridge_committed(*lane, *z);
        *change = f64::from(u8::from(narrow) | (u8::from(extend) << 1));
    }
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::RefCell;
    thread_local! {
        static RESULT: RefCell<[f64; 3]> = const { RefCell::new([0.; 3]) };
        static ORDERS: RefCell<Vec<[f64; 4]>> = const { RefCell::new(Vec::new()) };
    }

    fn result(values: [f64; 3]) -> *const f64 {
        RESULT.with_borrow_mut(|out| {
            *out = values;
            out.as_ptr()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn bridge_plan(
        version: u32,
        index: u32,
        count: u32,
        from_z: f64,
        x: f64,
        z: f64,
    ) -> *const f64 {
        let Some(c) = Crossing::plan(version, index, count, from_z, [x, z]) else {
            return std::ptr::null();
        };
        result([
            c.lane,
            c.wide.unwrap_or(f64::NAN),
            c.exit.unwrap_or(f64::NAN),
        ])
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn bridge_next(
        x: f64,
        z: f64,
        goal_z: f64,
        lane: f64,
        wide: f64,
        exit: f64,
        extended: bool,
    ) -> *const f64 {
        let c = Crossing {
            lane,
            wide: wide.is_finite().then_some(wide),
            exit: exit.is_finite().then_some(exit),
            extended,
        };
        let Some([u, v]) = c.next([x, z], goal_z) else {
            return std::ptr::null();
        };
        result([u, v, 0.])
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn bridge_buffer(count: usize) -> *mut f64 {
        ORDERS.with_borrow_mut(|rows| {
            rows.resize(count, [0.; 4]);
            rows.as_mut_ptr().cast()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn bridge_coordinate(version: u32) {
        ORDERS.with_borrow_mut(|rows| coordinate(version, rows));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_group_leaving_one_bank_for_the_other_gets_lanes() {
        for sign in [1., -1.] {
            let plan = |version, count, from: f64, to: f64| {
                Crossing::plan(version, 0, count, sign * from, [0., sign * to])
            };
            assert_eq!(plan(0, 2, 9., -7.), None);
            assert_eq!(plan(8, 1, 9., -7.), None);
            assert_eq!(plan(8, 2, 4., -7.), None);
            assert_eq!(plan(8, 2, 4.01, -6.99), None);
            assert_eq!(plan(8, 2, 4.01, 7.), None);
            assert_eq!(plan(1, 2, 4.01, -7.).unwrap().wide, None);
            assert_eq!(plan(8, 2, 4.01, -7.).unwrap().lane, -sign * 0.6);
        }
    }

    #[test]
    fn late_traffic_keeps_a_zero_entry_lane_and_extends_both_exits() {
        for (version, flags) in [(1, [0., 0.]), (3, [0., 1.]), (4, [2., 3.])] {
            let mut rows = [[0.6, -4.65, 1., 1.], [-0.6, 4.651, 1., 1.]];
            coordinate(version, &mut rows);
            assert_eq!(rows.map(|r| r[3]), flags);
        }
        let c = Crossing {
            lane: 0.6,
            wide: Some(0.),
            exit: Some(6.),
            extended: true,
        };
        assert_eq!(c.next([0., 0.], 19.), Some([0., 12.]));
        assert_eq!(c.next([0., 1.], 19.), Some([0.6, 12.]));
        assert_eq!(c.next([0., 11.85], 19.), None);
    }

    #[test]
    fn casualties_cannot_trigger_a_split_or_extend_the_ramp() {
        let mut rows = [[1., -8., 1., 1.], [-1., 0., 0., 1.], [-1., 8., 0., 1.]];
        coordinate(8, &mut rows);
        assert_eq!(rows.map(|r| r[3]), [0.; 3]);
        rows[1][3] = 1.;
        rows[2][2] = 1.;
        coordinate(8, &mut rows);
        assert_eq!(rows.map(|r| r[3]), [1., 0., 1.]);
    }
}
