//! Free gate conversion on an existing, completed centre wall.
//! Coordinates are offsets from the selected piece in world metres.
use super::{LATEST, gate_slot};
use crate::placement::site_overlaps;

#[derive(Clone, Copy, PartialEq)]
pub enum Kind {
    Obstacle,
    Unit,
    CompletedOwnWall,
}

#[derive(Clone, Copy)]
pub struct Neighbour {
    pub x: f64,
    pub z: f64,
    pub radius: f64,
    pub kind: Kind,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[repr(u32)]
pub enum GateStatus {
    Ready,
    IncompleteLine,
    UnitInWay,
    Occupied,
    Invalid,
}

/// Only the two inner sections may share the new arch's footprint. Even
/// friendly workers must clear the passage before an instant conversion.
pub fn inspect(
    revision: u32,
    radius: f64,
    neighbours: impl IntoIterator<Item = Neighbour>,
) -> GateStatus {
    if !(3..=LATEST).contains(&revision) || !radius.is_finite() || radius <= 0. {
        return GateStatus::Invalid;
    }
    // A unit stepping aside cannot fix an incomplete span. Report shape
    // first, then permanent obstructions, then mobile contacts.
    let mut clearance = GateStatus::Ready;
    let mut walls = Vec::new();
    for n in neighbours {
        if !n.x.is_finite() || !n.z.is_finite() || !n.radius.is_finite() || n.radius < 0. {
            return GateStatus::Invalid;
        }
        let overlaps = site_overlaps(n.x, n.z, radius, n.radius, n.kind == Kind::Unit);
        if n.kind == Kind::CompletedOwnWall && n.x.hypot(n.z) <= 4.00001 {
            walls.push((n.x, n.z, overlaps));
        } else if overlaps {
            if n.kind != Kind::Unit {
                clearance = GateStatus::Occupied;
            } else if clearance == GateStatus::Ready {
                clearance = GateStatus::UnitInWay;
            }
        }
    }
    if walls.len() < 4 {
        return GateStatus::IncompleteLine;
    }
    for &(dx, dz, _) in &walls {
        if gate_slot(revision, dx, dz, dx, dz) == 0 {
            continue;
        }
        let mut mask = 0;
        let mut blocked = false;
        for &(x, z, overlaps) in &walls {
            let slot = gate_slot(revision, dx, dz, x, z);
            if mask & slot != 0 {
                return GateStatus::IncompleteLine;
            }
            mask |= slot;
            blocked |= overlaps && !matches!(slot, 2 | 4);
        }
        if mask == 15 {
            return if blocked {
                GateStatus::Occupied
            } else {
                clearance
            };
        }
    }
    GateStatus::IncompleteLine
}

#[cfg(target_arch = "wasm32")]
mod adapter {
    use super::*;
    use std::cell::RefCell;
    thread_local! {
        static ROWS: RefCell<Vec<[f64; 4]>> = const { RefCell::new(Vec::new()) };
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn gate_buffer(size: usize) -> *mut f64 {
        ROWS.with_borrow_mut(|rows| {
            rows.resize(size, [0.; 4]);
            rows.as_mut_ptr().cast()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn gate_site(revision: u32, radius: f64, count: usize) -> u32 {
        ROWS.with_borrow(|rows| {
            let Some(input) = rows.get(..count) else {
                return GateStatus::Invalid as u32;
            };
            inspect(
                revision,
                radius,
                input.iter().map(|&[x, z, radius, tag]| Neighbour {
                    x,
                    z,
                    radius,
                    kind: match tag {
                        1. => Kind::Unit,
                        2. => Kind::CompletedOwnWall,
                        _ => Kind::Obstacle,
                    },
                }),
            ) as u32
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn can_convert(revision: u32, radius: f64, rows: impl IntoIterator<Item = Neighbour>) -> bool {
        inspect(revision, radius, rows) == GateStatus::Ready
    }
    fn line(dx: f64, dz: f64) -> [Neighbour; 4] {
        [-2., -1., 1., 2.].map(|k| Neighbour {
            x: k * dx,
            z: k * dz,
            radius: 0.7,
            kind: Kind::CompletedOwnWall,
        })
    }

    #[test]
    fn exact_axes_and_revision_bounds() {
        for (x, z) in [(1.5, 0.), (0., -2.), (1.2, 1.6), (-1.3, 1.2)] {
            let mut row = line(x, z);
            for revision in 1..=LATEST + 1 {
                assert_eq!(
                    can_convert(revision, 1.25, row),
                    (3..=LATEST).contains(&revision)
                );
            }
            row.reverse();
            assert!(can_convert(3, 1.25, row));
            assert!(!can_convert(3, 1.25, row.into_iter().chain([row[0]])));
            row[0].x += 0.00001;
            assert!(!can_convert(3, 1.25, row));
        }
    }

    #[test]
    fn report_the_first_actionable_problem_independent_of_order() {
        let unit = Neighbour {
            x: 0.,
            z: 1.,
            radius: 0.35,
            kind: Kind::Unit,
        };
        let bush = Neighbour {
            kind: Kind::Obstacle,
            ..unit
        };
        assert_eq!(inspect(4, 1.25, [bush, unit]), GateStatus::IncompleteLine);
        for blockers in [[unit, bush], [bush, unit]] {
            let row = line(1.7, 0.).into_iter().chain(blockers);
            assert_eq!(inspect(4, 1.25, row), GateStatus::Occupied);
        }
    }

    #[test]
    fn only_inner_masonry_is_exempt() {
        let row = line(1.6, 0.);
        for (kind, radius, edge) in [
            (Kind::Unit, 0.35, 1.6),
            (Kind::Obstacle, 4., 5.5),
            (Kind::CompletedOwnWall, 0.7, 2.2),
        ] {
            let free = |z| {
                can_convert(
                    4,
                    1.25,
                    row.into_iter().chain([Neighbour {
                        x: 0.,
                        z,
                        radius,
                        kind,
                    }]),
                )
            };
            assert!(free(edge));
            assert!(!free(edge - 0.00001));
            assert!(!free(f64::NAN));
        }
    }
}
