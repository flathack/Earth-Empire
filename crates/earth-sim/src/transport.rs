//! Transport revisions 1–5. Revision 3 counts cargo slots separately from passengers.
//! Fishing and troop cargo never share a hold.
use crate::fishing::{BOAT_MS, BOAT_WOOD, BOATS, boat_water};
use crate::navigation::Point;

pub struct Hull {
    pub object: u32,
    pub epoch: u32,
    pub hp: u32,
    pub slots: u32,
    pub upgrade_wood: u32,
    pub speed_hundredths: u32,
}

pub const HULLS: [Hull; 6] = [
    Hull {
        object: 313,
        epoch: 2,
        hp: 120,
        slots: 10,
        upgrade_wood: 0,
        speed_hundredths: 60,
    },
    Hull {
        object: 110,
        epoch: 3,
        hp: 200,
        slots: 10,
        upgrade_wood: 30,
        speed_hundredths: 70,
    },
    Hull {
        object: 111,
        epoch: 4,
        hp: 360,
        slots: 12,
        upgrade_wood: 45,
        speed_hundredths: 65,
    },
    Hull {
        object: 112,
        epoch: 8,
        hp: 530,
        slots: 14,
        upgrade_wood: 90,
        speed_hundredths: 70,
    },
    Hull {
        object: 113,
        epoch: 10,
        hp: 750,
        slots: 14,
        upgrade_wood: 110,
        speed_hundredths: 70,
    },
    Hull {
        object: 114,
        epoch: 13,
        hp: 920,
        slots: 14,
        upgrade_wood: 155,
        speed_hundredths: 70,
    },
];

pub const FERRY_FAMILY: u32 = 9;

/// Presentation only. Far views and reduced graphics omit the small fittings.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn ferry_detail(distance: f64, lite: bool) -> bool {
    !lite && (0.0..=32.0).contains(&distance)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn ferry_count() -> u32 {
    HULLS.len() as u32
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn ferry_object(level: u32) -> u32 {
    HULLS.get(level as usize).map_or(0, |h| h.object)
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn ferry_epoch(level: u32) -> u32 {
    HULLS.get(level as usize).map_or(0, |h| h.epoch)
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn ferry_family() -> u32 {
    FERRY_FAMILY
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn ferry_upgrade(epoch: u32, expansion: bool, level: u32) -> u32 {
    HULLS
        .get(level.saturating_add(1) as usize)
        .filter(|h| (h.epoch..=if expansion { 15 } else { 14 }).contains(&epoch))
        .map_or(0, |h| h.upgrade_wood)
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn ferry_upgrade_ticks() -> u32 {
    75000 / 500
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn ferry_ticks() -> u32 {
    50000 / 500
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn ferry_wood() -> u32 {
    250
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn ferry_speed(level: u32) -> u32 {
    HULLS.get(level as usize).map_or(0, |h| h.speed_hundredths)
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn ferry_hp(level: u32) -> u32 {
    HULLS.get(level as usize).map_or(0, |h| h.hp)
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn ferry_slots(level: u32) -> u32 {
    HULLS.get(level as usize).map_or(0, |h| h.slots)
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn ferry_room(level: u32, aboard: u32, boarding: u32) -> bool {
    boarding > 0 && aboard.saturating_add(boarding) <= ferry_slots(level)
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn ferry_max() -> u32 {
    HULLS.last().unwrap().slots
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn transport_wood() -> u32 {
    2 * BOAT_WOOD
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn transport_ticks() -> u32 {
    BOAT_MS / 500
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn transport_hp() -> u32 {
    2 * BOATS[0].hp
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn transport_capacity() -> u32 {
    10
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn transport_limit(revision: u32) -> u32 {
    match revision {
        1 | 2 => 4,
        3 => transport_capacity(),
        _ => 0,
    }
}

/// Regular land roster, keyed by combat object rather than population.
/// The chariot upgrade keeps its two slots while aboard.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn transport_slots(revision: u32, object: u32) -> u32 {
    match (revision, object) {
        (
            3..=5,
            2 | 311 | 513 | 11 | 12 | 13 | 136 | 137 | 138 | 139 | 236 | 312 | 14 | 104 | 105 | 144
            | 277 | 141 | 107 | 602 | 603 | 106 | 142 | 187 | 143 | 101,
        ) => 2,
        (1..=5, _) => 1,
        _ => 0,
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn transport_room(revision: u32, aboard: u32, boarding: u32) -> bool {
    boarding > 0 && aboard.saturating_add(boarding) <= transport_limit(revision)
}

/// Only a stationary transport can empty its entire hold at the chosen shore.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn transport_can_land(aboard: u32, has_order: bool) -> bool {
    !has_order && (1..=ferry_max()).contains(&aboard)
}

/// In the river scenario the bridge and opposite bank cannot be used as
/// shortcuts. The host checks both endpoints against the current terrain.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn shore_transfer(sx: f64, sz: f64, x: f64, z: f64, river: bool) -> bool {
    let dx = x - sx;
    let dz = z - sz;
    (!river || (sz * z > 0. && z.abs() >= 4. && x * sx > 0.)) && dx * dx + dz * dz <= 36.
}

/// The two halves of the ford are separate convex channels. Project the
/// selected bank onto the boat's channel, never onto the opposite reach.
/// Keep the original fractional land coordinates for the eventual transfer.
pub fn river_approach([sx, sz]: Point, [x, z]: Point) -> Option<Point> {
    if !boat_water(sx, sz) || x.abs() > 50. || sx * x <= 0. {
        return None;
    }
    if shore_transfer(sx, sz, x, z, true) {
        return Some([sx, sz]);
    }
    let u = x.abs().clamp(6., 49.).copysign(sx);
    let v = 2_f64.copysign(z);
    (boat_water(u, v) && shore_transfer(u, v, x, z, true)).then_some([u, v])
}

/// Try the clicked point, then alternate left and right along the beach.
/// Derive each point from the same origin to avoid drift across saves.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn shore_offset(attempt: u32) -> f64 {
    let sign = if attempt.is_multiple_of(2) { -1. } else { 1. };
    sign * f64::from(attempt.div_ceil(2)) * 0.85
}

// Match the two-argument V8 Math.hypot used by transport revisions 1–2.
// A one-bit difference at a tangent can shift every passenger by a slot.
fn length(dx: f64, dz: f64) -> f64 {
    let scale = dx.abs().max(dz.abs());
    if scale == 0. {
        return 0.;
    }
    let x = dx / scale;
    let z = dz / scale;
    scale * (x * x + z * z).sqrt()
}

/// Plan a complete landing without mutating cargo.
pub fn landing(
    ship: Point,
    beach: Point,
    aboard: u32,
    river: bool,
    blocks: &[[f64; 3]],
    land: impl Fn(Point) -> bool,
) -> Option<Vec<Point>> {
    let [sx, sz] = ship;
    let [x, z] = beach;
    let distance = length(x - sx, z - sz);
    let valid = |p: Point| shore_transfer(sx, sz, p[0], p[1], river) && land(p);
    if !transport_can_land(aboard, false)
        || !distance.is_finite()
        || distance <= 0.
        || !valid(beach)
    {
        return None;
    }
    let mut places = Vec::with_capacity(aboard as usize);
    // Keep the first line bit-identical. Only larger loads can require
    // additional ranks, which are impossible in revisions 1–3.
    let rows = if aboard > transport_capacity() { 6 } else { 1 };
    for row in 0..rows {
        for attempt in 0..13 {
            let offset = shore_offset(attempt) / distance;
            let mut p = [x + (z - sz) * offset, z - (x - sx) * offset];
            if row > 0 {
                let depth = shore_offset(row) / distance;
                p[0] += (x - sx) * depth;
                p[1] += (z - sz) * depth;
            }
            if !valid(p)
                || blocks.iter().any(|&[a, b, r]| {
                    let dx = a - p[0];
                    let dz = b - p[1];
                    let limit = r + 0.36;
                    dx.abs() < limit && dz.abs() < limit && length(dx, dz) < limit
                })
            {
                continue;
            }
            places.push(p);
            if places.len() == aboard as usize {
                return Some(places);
            }
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn small_fittings_require_a_near_full_quality_view() {
        assert!(ferry_detail(0., false));
        assert!(ferry_detail(32., false));
        for d in [32_f64.next_up(), -1., f64::NAN, f64::INFINITY] {
            assert!(!ferry_detail(d, false));
        }
        assert!(!ferry_detail(4., true));
    }

    #[test]
    fn ferry_catalogue_uses_combat_ids_and_unlock_epochs() {
        assert_eq!(ferry_count(), 6);
        assert_eq!(ferry_family(), 9);
        for (i, (object, epoch)) in [(313, 2), (110, 3), (111, 4), (112, 8), (113, 10), (114, 13)]
            .into_iter()
            .enumerate()
        {
            let level = i as u32;
            assert_eq!(ferry_object(level), object);
            assert_eq!(ferry_epoch(level), epoch);
            if level > 0 {
                for expansion in [false, true] {
                    assert_eq!(ferry_upgrade(epoch - 1, expansion, level - 1), 0);
                    assert!(ferry_upgrade(epoch, expansion, level - 1) > 0);
                }
            }
        }
        for level in [ferry_count(), u32::MAX] {
            assert_eq!(ferry_object(level), 0);
            assert_eq!(ferry_epoch(level), 0);
        }
    }

    #[test]
    fn full_party_or_none_with_a_blocked_centre() {
        let plan = |n, z| {
            landing([-10., 1.], [-10., z], n, true, &[[-10., 5., 0.35]], |_| {
                true
            })
        };
        assert_eq!(
            plan(4, 5.).unwrap(),
            vec![[-9.15, 5.], [-10.85, 5.], [-8.3, 5.], [-11.7, 5.]]
        );
        assert_eq!(plan(2, 7.), None);
        assert_eq!(plan(1, 7.).unwrap(), vec![[-10., 7.]]);
        assert_eq!(plan(15, 5.), None);
        assert_eq!(plan(14, 5.).unwrap().len(), 14);
    }

    #[test]
    fn approach_changes_banks_but_never_crosses_the_ford() {
        let start = [-12., 1.4];
        assert_eq!(river_approach(start, [-12., 6.]), Some(start));
        assert_eq!(river_approach(start, [-24.25, -5.234]), Some([-24.25, -2.]));
        assert_eq!(river_approach(start, [-50., 4.]), Some([-49., 2.]));
        assert_eq!(river_approach(start, [-30., 8.]), Some([-30., 2.]));
        for land in [
            [12., -5.],
            [-40., 3.9],
            [-30., 8.001],
            [-50.01, 4.],
            [f64::NAN, 4.],
            [-20., f64::INFINITY],
        ] {
            assert_eq!(river_approach(start, land), None);
        }
        assert_eq!(river_approach([-4., 1.4], [-20., 4.]), None);
    }

    #[test]
    fn landing_requires_an_idle_ship_with_a_valid_load() {
        for count in 0..=ferry_max() + 1 {
            assert!(!transport_can_land(count, true));
            assert_eq!(transport_can_land(count, false), (1..=14).contains(&count));
        }
    }

    #[test]
    fn vessel_and_beach_limits() {
        assert!(transport_room(2, 2, 2));
        for rev in [1, 2] {
            assert_eq!(transport_slots(rev, 277), 1);
            assert!(!transport_room(rev, 4, 1));
        }
        for object in [
            11, 12, 14, 104, 105, 144, 277, 141, 107, 602, 603, 106, 142, 187, 143, 101,
        ] {
            assert_eq!(transport_slots(3, object), 2);
        }
        assert_eq!(transport_slots(3, 32), 1);
        assert!(transport_room(3, 8, 2));
        assert!(!transport_room(3, 9, 2));
        assert!(!transport_room(4, 0, 1));
        assert!(!transport_room(2, 2, 3));
        assert!(!transport_room(3, u32::MAX, 1));
        assert!(!transport_room(3, 0, 0));
        assert!(shore_transfer(-12., 1., -12., 7., true));
        assert!(!shore_transfer(-12., 1., -12., 7.001, true));
        assert!(!shore_transfer(-12., 1., -12., -4., true));
        assert!(!shore_transfer(-6., 1., -4., 0., true));
        assert!(!shore_transfer(-6., 1., f64::NAN, 0., false));
        assert_eq!(
            [0, 1, 2, 3, 4].map(|n| shore_offset(n)),
            [0., 0.85, -0.85, 1.7, -1.7]
        );
    }
}
