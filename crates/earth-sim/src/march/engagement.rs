//! Choose among current hostile contacts in entity order. The host can
//! exclude an immune winner and repeat without rebuilding the contact list.
use super::{AGGRESSIVE, behaviour_action, march_rank};
use crate::{ballistics::weapon_reach, vision::vision_covers};
use earth_protocol::vision::SIDE;

pub struct Observer {
    pub position: [f64; 2],
    pub post: [f64; 2],
    pub range: f64,
    pub sight: u32,
    pub width: u32,
    pub guard: bool,
    /// None means an explicit attack-move, patrol or guard order.
    pub automatic: Option<u32>,
}

/// Conservative bound inside the map. A cell-based sight test can include
/// targets beyond the nominal radius by one cell along either axis.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn march_span(sight: u32, width: u32) -> f64 {
    f64::from(sight) + 2. * f64::from(width) / SIDE as f64
}

#[derive(Debug, PartialEq)]
pub struct Choice {
    pub index: usize,
    pub intercept: bool,
}

impl Observer {
    /// Each row contains x, z, footprint radius and prior target flag.
    /// A negative radius marks a contact that the weapon cannot damage.
    pub fn choose(&self, rows: &[[f64; 4]]) -> Option<Choice> {
        let [x, z] = self.position;
        let mut nearest = f64::INFINITY;
        let mut winner = None;
        for (index, &[tx, tz, radius, prior]) in rows.iter().enumerate() {
            if radius < 0. || !radius.is_finite() {
                continue;
            }
            let locked = self.automatic == Some(AGGRESSIVE) && prior == 1.;
            let d = (tx - x).powi(2) + (tz - z).powi(2);
            if !locked && d >= nearest {
                continue;
            }
            let home = if self.guard {
                (tx - self.post[0]).powi(2) + (tz - self.post[1]).powi(2)
            } else {
                0.
            };
            let reach = weapon_reach(self.range, radius);
            let intercept = if let Some(mode) = self.automatic {
                match behaviour_action(mode, true, d, home, reach) {
                    1 => false,
                    2 => true,
                    _ => continue,
                }
            } else {
                if !march_rank(self.guard, d, home, reach).is_finite() {
                    continue;
                }
                self.guard && d > (reach + 1e-8).powi(2)
            };
            if !vision_covers(x, z, tx, tz, self.sight, self.width) {
                continue;
            }
            nearest = d;
            winner = Some(Choice { index, intercept });
            if locked {
                break;
            }
        }
        winner
    }
}

#[cfg(target_arch = "wasm32")]
mod adapter {
    use super::*;
    use std::cell::RefCell;
    thread_local! {
        static CONTACTS: RefCell<Vec<[f64; 4]>> = const { RefCell::new(Vec::new()) };
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn march_contacts(count: usize) -> *mut f64 {
        CONTACTS.with_borrow_mut(|rows| {
            rows.resize(count, [0.; 4]);
            rows.as_mut_ptr().cast()
        })
    }

    // One-based contact number. Negative means intercept, zero means none.
    #[unsafe(no_mangle)]
    pub extern "C" fn march_choose(
        count: usize,
        x: f64,
        z: f64,
        px: f64,
        pz: f64,
        range: f64,
        sight: u32,
        width: u32,
        guard: bool,
        mode: u32,
    ) -> i32 {
        let observer = Observer {
            position: [x, z],
            post: [px, pz],
            range,
            sight,
            width,
            guard,
            automatic: (mode != 0).then_some(mode),
        };
        CONTACTS.with_borrow(|rows| {
            let Some(chosen) = rows.get(..count).and_then(|input| observer.choose(input)) else {
                return 0;
            };
            let id = chosen.index as i32 + 1;
            if chosen.intercept { -id } else { id }
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::march::{GUARD, STAND};
    fn observer() -> Observer {
        Observer {
            position: [0., 0.],
            post: [0., 0.],
            range: 2.,
            sight: 12,
            width: 100,
            guard: false,
            automatic: None,
        }
    }

    #[test]
    fn lock_requires_personal_sight_and_a_valid_target() {
        let mut o = observer();
        let mut rows = [[1., 0., 0.35, 0.], [-1., 0., 0.35, 0.], [8., 0., 0.35, 1.]];
        assert_eq!(
            o.choose(&rows),
            Some(Choice {
                index: 0,
                intercept: false
            })
        );
        o.automatic = Some(AGGRESSIVE);
        assert_eq!(
            o.choose(&rows),
            Some(Choice {
                index: 2,
                intercept: true
            })
        );
        rows[2][0] = 13.;
        assert_eq!(o.choose(&rows).unwrap().index, 0);
        rows[2][0] = 8.;
        rows[2][2] = -1.;
        rows[0][2] = -1.;
        assert_eq!(o.choose(&rows).unwrap().index, 1);
    }

    #[test]
    fn explicit_guard_and_automatic_guard_use_the_post() {
        let mut o = observer();
        let row = [[11., 0., 0.35, 0.]];
        for mode in [None, Some(GUARD)] {
            o.guard = true;
            o.automatic = mode;
            o.post = [-1., 0.];
            assert!(o.choose(&row).unwrap().intercept);
            o.post = [-1.001, 0.];
            assert_eq!(o.choose(&row), None);
        }
        o.guard = false;
        o.automatic = Some(STAND);
        assert_eq!(o.choose(&row), None);
    }

    #[test]
    fn coarse_map_cells_keep_visible_targets_past_nominal_radius() {
        let mut o = observer();
        o.width = 400;
        o.range = 20.;
        assert!(march_span(12, 400) > 15.9);
        assert_eq!(o.choose(&[[15.9, 0., 0.35, 0.]]).unwrap().index, 0);
        assert_eq!(o.choose(&[[16., 0., 0.35, 0.]]), None);
    }
}
