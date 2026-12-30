//! Shared positions for right-drag previews and directed move/patrol orders.
use super::formation::MAX_GROUP;
use crate::navigation::Point;

const GAP: f64 = 1.7;
const MARGIN: f64 = 1e-10;
/// x, z, facing (radians clockwise from +Z towards +X).
pub type Slot = [f64; 3];

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Shape {
    Short,
    Long,
    Loose,
    Staggered,
    Deep,
    Shallow,
    Circle,
    Outward,
}

pub const SHAPES: [Shape; 8] = [
    Shape::Short,
    Shape::Long,
    Shape::Loose,
    Shape::Staggered,
    Shape::Deep,
    Shape::Shallow,
    Shape::Circle,
    Shape::Outward,
];

fn ranks(slots: &mut [Slot], shape: Shape, bridge: bool) {
    let step = if shape == Shape::Loose { 2.2 } else { GAP };
    let wide = matches!(shape, Shape::Long | Shape::Staggered);
    let columns = ((slots.len() * if wide { 2 } else { 1 }) as f64)
        .sqrt()
        .ceil() as usize;
    let columns = if bridge {
        columns.min(6)
    } else {
        columns.min(slots.len())
    };
    let (mut left, mut right) = (f64::INFINITY, f64::NEG_INFINITY);
    let mut filled = 0;
    for row in 0..slots.len() {
        let width = match shape {
            Shape::Deep => 1 + row,
            Shape::Shallow => 1 + 2 * row,
            _ => columns,
        };
        let n = width.min(slots.len() - filled);
        // Keep a partial bridge row on the same lanes as the full rows.
        let offset = if bridge {
            ((columns - n) / 2) as f64 - (columns - 1) as f64 / 2.
        } else {
            -((n - 1) as f64) / 2.
                + if shape == Shape::Staggered && row % 2 == 1 {
                    0.5
                } else {
                    0.
                }
        };
        for (i, p) in slots[filled..filled + n].iter_mut().enumerate() {
            let x = (i as f64 + offset) * step;
            left = left.min(x);
            right = right.max(x);
            *p = [x, -(row as f64) * step, 0.];
        }
        filled += n;
        if filled == slots.len() {
            break;
        }
    }
    let mid_z = slots[slots.len() - 1][1] / 2.;
    for p in slots {
        p[0] -= (left + right) / 2.;
        p[1] -= mid_z;
    }
}

// Regenerate with tools/formation-angles.mjs. A ring occupies 2n+1 values.
// The largest outer ring is 53 at 176 members, before the fifth ring opens.
fn coefficient(index: usize) -> f64 {
    const VALUES: &[u8; (54 * 54 - 4) * 8] = include_bytes!("rings.f64le");
    let start = index * 8;
    f64::from_le_bytes(VALUES[start..start + 8].try_into().unwrap())
}

fn rings(slots: &mut [Slot], outward: bool) {
    let count = slots.len();
    let total = count.div_ceil(44);
    let base = count / total - 3 * (total - 1);
    let mut radius = 0.;
    let mut filled = 0;
    for i in 0..total {
        let n = base + 6 * i + usize::from(i >= total - count % total);
        let start = n * n - 4;
        radius = f64::max(
            radius + if i == 0 { 0. } else { GAP },
            GAP / (2. * coefficient(start)),
        );
        for (j, p) in slots[filled..filled + n].iter_mut().enumerate() {
            let index = start + 1 + j * 2;
            let angle = if outward {
                std::f64::consts::TAU * j as f64 / n as f64
            } else {
                0.
            };
            *p = [
                radius * coefficient(index),
                radius * coefficient(index + 1),
                angle,
            ];
        }
        filled += n;
    }
}

/// The host supplies the exact sine and cosine of a free heading for
/// compatibility with existing replays. Server and preview each compute these locally.
pub fn layout(
    slots: &mut [Slot],
    [mut x, mut z]: Point,
    shape: Shape,
    [heading, sine, cosine]: [f64; 3],
    river: bool,
    width: f64,
) -> bool {
    if !(1..=MAX_GROUP).contains(&slots.len())
        || width < 100.
        || ![x, z, width, heading, sine, cosine]
            .iter()
            .all(|v| v.is_finite())
    {
        return false;
    }
    if slots.len() == 1 {
        slots[0] = [x, z, heading];
        return true;
    }
    let bridge = river && z.abs() < 4.;
    match shape {
        _ if bridge => ranks(slots, Shape::Short, true),
        Shape::Circle | Shape::Outward => rings(slots, shape == Shape::Outward),
        _ => ranks(slots, shape, false),
    }
    let (sin, cos) = if bridge { (0., 1.) } else { (sine, cosine) };
    let half = width / 2.;
    let edge = if bridge { 4.95 } else { half };
    let near = if river && z >= 4. { 4. } else { -half };
    let far = if river && z <= -4. { -4. } else { half };
    let (mut left, mut right) = (f64::NEG_INFINITY, f64::INFINITY);
    let (mut low, mut high) = (left, right);
    for [dx, dz, _] in slots.iter_mut() {
        (*dx, *dz) = (*dx * cos + *dz * sin, *dz * cos - *dx * sin);
        left = left.max(-edge - *dx);
        right = right.min(edge - *dx);
        low = low.max(near - *dz);
        high = high.min(far - *dz);
    }
    // Move the entire group so the final addition cannot round into water.
    x = (left + MARGIN).max((right - MARGIN).min(x));
    z = (low + MARGIN).max((high - MARGIN).min(z));
    for p in slots {
        *p = [x + p[0], z + p[1], heading + p[2]];
    }
    true
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::RefCell;
    thread_local! {
        static RESULT: RefCell<[Slot; MAX_GROUP]> = const { RefCell::new([[0.; 3]; MAX_GROUP]) };
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn march_directed(
        count: usize,
        x: f64,
        z: f64,
        kind: usize,
        heading: f64,
        sine: f64,
        cosine: f64,
        river: bool,
        width: f64,
    ) -> *const f64 {
        RESULT.with_borrow_mut(|out| {
            if let (Some(slots), Some(&shape)) = (out.get_mut(..count), SHAPES.get(kind))
                && layout(slots, [x, z], shape, [heading, sine, cosine], river, width)
            {
                return slots.as_ptr().cast();
            }
            std::ptr::null()
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    const NORTH: [f64; 3] = [0., 0., 1.];

    #[test]
    fn ring_table_covers_every_group_including_transitions() {
        let mut points = [[0.; 3]; MAX_GROUP];
        for count in 2..=MAX_GROUP {
            let group = &mut points[..count];
            assert!(layout(group, [0., 0.], Shape::Outward, NORTH, false, 100.));
            assert_eq!(
                group.iter().filter(|p| p[2] == 0.).count(),
                count.div_ceil(44)
            );
            for &[x, z, facing] in group.iter() {
                assert!(x.hypot(z) > 0.8);
                assert!((x.atan2(z) - facing).cos() > 1. - 1e-12);
            }
        }
    }

    #[test]
    fn bridge_keeps_rank_lanes_and_requested_facing() {
        let mut points = [[0.; 3]; 38];
        let angle = std::f64::consts::FRAC_PI_2;
        for shape in SHAPES {
            assert!(layout(
                &mut points,
                [4.99, -3.99],
                shape,
                [angle, 1., 0.],
                true,
                100.
            ));
            assert!(points.iter().all(|p| p[0].abs() < 4.95 && p[2] == angle));
            assert_eq!(points[36][0], points[2][0]);
            assert_eq!(points[37][0], points[3][0]);
        }
    }

    #[test]
    fn invalid_requests_do_not_touch_previous_slots() {
        let mut points = [[1.; 3]; MAX_GROUP + 1];
        assert!(!layout(
            &mut points,
            [0., 0.],
            Shape::Short,
            NORTH,
            true,
            100.
        ));
        assert!(!layout(
            &mut points[..1],
            [0., f64::NAN],
            Shape::Short,
            NORTH,
            true,
            100.
        ));
        assert!(!layout(
            &mut points[..0],
            [0., 0.],
            Shape::Short,
            NORTH,
            true,
            100.
        ));
        assert_eq!(points, [[1.; 3]; MAX_GROUP + 1]);
    }
}
