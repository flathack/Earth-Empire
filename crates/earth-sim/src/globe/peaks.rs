//! Mountains, volcanoes and table mountains on a sphere. One candidate per
//! lattice cell near the surface, so any point finds its neighbours without
//! a stored list. The whole foot of a mountain is closed to everyone on foot.
use super::{Body, Vector, dot, unit};
use crate::terrain::mix;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u32)]
pub enum Shape {
    Mountain,
    Volcano,
    Mesa,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Peak {
    pub up: Vector,
    pub shape: Shape,
    /// Metres from the centre to the edge of the closed foot.
    pub foot: f64,
    pub rise: f64,
    /// Free bits for the shape of its ridges.
    pub grain: u32,
}

const SHELL: f64 = 0.27;

/// Lattice cells per planet radius. Larger bodies carry more mountains at
/// wider intervals.
pub(super) fn lattice(radius: f64) -> f64 {
    1.6 * libm::pow(radius / 384., 0.42)
}

fn candidate(body: Body, key: u32, cell: [i32; 3]) -> Option<Peak> {
    let frequency = lattice(body.radius());
    let hash = mix(key
        ^ (cell[0] as u32).wrapping_mul(0x9e3779b9)
        ^ (cell[1] as u32).wrapping_mul(0x85ebca6b)
        ^ (cell[2] as u32).wrapping_mul(0xc2b2ae35));
    let draw = |lane: u32| f64::from(mix(hash.wrapping_add(lane))) / 4294967296.;
    let mut at = [0.; 3];
    for axis in 0..3 {
        at[axis] = f64::from(cell[axis]) + 0.25 + 0.5 * draw(axis as u32 + 1);
    }
    let length = dot(at, at).sqrt();
    if (length - frequency).abs() > SHELL {
        return None;
    }
    let scale = (body.radius() / 2048.).sqrt().clamp(0.5, 1.15);
    let pick = draw(7);
    // The moon has no lava and no water to carve table mountains.
    let shape = if body.id() == 1 || pick < 0.5 {
        Shape::Mountain
    } else if pick < 0.76 {
        Shape::Volcano
    } else {
        Shape::Mesa
    };
    let size = draw(8);
    let (foot, rise) = match shape {
        Shape::Mountain => (52. + 46. * size, 0.62),
        Shape::Volcano => (56. + 30. * size, 0.54),
        Shape::Mesa => (34. + 22. * size, 0.36),
    };
    Some(Peak {
        up: unit(at)?,
        shape,
        foot: foot * scale,
        rise: foot * scale * (rise + 0.2 * draw(9)),
        grain: hash,
    })
}

/// Every candidate whose foot lies within `reach` metres of a point.
pub(super) fn near(
    body: Body,
    key: u32,
    up: Vector,
    reach: f64,
) -> impl Iterator<Item = (Peak, f64)> {
    let frequency = lattice(body.radius());
    // A peak is pulled onto the surface from at most one shell away.
    let span = (reach + 120.) / body.radius() * frequency + SHELL;
    let low = up.map(|v| (v * frequency - span).floor() as i32);
    let high = up.map(|v| (v * frequency + span).floor() as i32);
    (low[0]..=high[0])
        .flat_map(move |x| (low[1]..=high[1]).map(move |y| (x, y)))
        .flat_map(move |(x, y)| (low[2]..=high[2]).map(move |z| [x, y, z]))
        .filter_map(move |cell| {
            let peak = candidate(body, key, cell)?;
            let d = [0, 1, 2].map(|i| peak.up[i] - up[i]);
            // Chords never exceed the distance along the surface.
            let gap = dot(d, d).sqrt() * body.radius() - peak.foot;
            (gap < reach).then_some((peak, gap))
        })
}

pub(super) fn all(body: Body, key: u32) -> Vec<Peak> {
    let n = lattice(body.radius()).ceil() as i32 + 1;
    let mut list = Vec::new();
    for x in -n..n {
        for y in -n..n {
            for z in -n..n {
                list.extend(candidate(body, key, [x, y, z]));
            }
        }
    }
    list
}
