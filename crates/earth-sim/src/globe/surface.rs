//! Versioned relief in body-local 3D space. No longitude, pole stitching,
//! per-sector state, or dependence on the order in which chunks load.
use super::{
    Body, Pose, Vector, cross,
    peaks::{self, Peak},
    unit,
};
use crate::terrain::mix;
use std::f64::consts::TAU;

pub const VERSION: u32 = 1;
const LAYERS: [(f64, f64); 5] = [
    (2.0, 0.04),
    (5.0, 0.016),
    (13.0, 0.005),
    (37.0, 0.0015),
    (101.0, 0.0004),
];

#[derive(Debug, Clone, Copy)]
pub struct Surface {
    body: Body,
    key: u32,
    /// Matches since landscape 1 have mountains that nobody can enter.
    mountains: bool,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Progress {
    Complete = 0,
    Coast = 1,
    Continue = 2,
}

#[derive(Clone, Copy, Debug)]
pub struct Travel {
    pub pose: Pose,
    pub metres: f64,
    pub progress: Progress,
}

fn noise(seed: u32, at: Vector) -> f64 {
    let [x, y, z] = at.map(|v| v.floor() as i32);
    let [u, v, w] = at.map(|value| {
        let t = value - value.floor();
        t * t * (3. - 2. * t)
    });
    let corner = |a: i32, b: i32, c: i32| {
        let h = mix(seed
            ^ (a as u32).wrapping_mul(0x9e3779b9)
            ^ (b as u32).wrapping_mul(0x85ebca6b)
            ^ (c as u32).wrapping_mul(0xc2b2ae35));
        f64::from(h) / f64::from(u32::MAX) * 2. - 1.
    };
    let row = |b, c| corner(x, b, c) * (1. - u) + corner(x + 1, b, c) * u;
    let layer = |c| row(y, c) * (1. - v) + row(y + 1, c) * v;
    layer(z) * (1. - w) + layer(z + 1) * w
}

pub(super) fn relief_bound() -> f64 {
    // Corners in [-1,1], smoothstep derivative <= 1.5. Each axis
    // changes by <= 3 per lattice unit, hence the norm is <= 3*sqrt(3).
    // Chord length on the unit sphere never exceeds angular distance.
    3. * 3_f64.sqrt() * LAYERS.iter().map(|(f, w)| f * w).sum::<f64>()
}

impl Surface {
    pub(super) fn body(self) -> Body {
        self.body
    }

    pub fn new(body: Body, seed: u32) -> Self {
        Self {
            body,
            key: mix(seed ^ mix(body.id().wrapping_add(1))),
            mountains: false,
        }
    }

    /// Surface of a match. Landscape 0 has no mountains.
    pub fn with_landscape(body: Body, seed: u32, landscape: u8) -> Self {
        Self {
            mountains: landscape > 0,
            ..Self::new(body, seed)
        }
    }

    fn mountain_key(self) -> u32 {
        mix(self.key ^ 0x5045_414b)
    }

    /// Mountains need dry land all around their foot. Volcanoes also rise
    /// from open water, where they block nobody.
    fn stands(self, peak: &Peak) -> Option<bool> {
        let centre = self.ground(peak.up);
        let axis = if peak.up[1].abs() < 0.9 {
            [0., 1., 0.]
        } else {
            [1., 0., 0.]
        };
        let east = unit(cross(axis, peak.up))?;
        let north = cross(peak.up, east);
        let dry = centre > 0.;
        let ring = (peak.foot + 34.) / self.body.radius();
        for step in 0..8 {
            let (s, c) = libm::sincos(f64::from(step) * TAU / 8.);
            let at = unit([0, 1, 2].map(|i| peak.up[i] + ring * (east[i] * c + north[i] * s)))?;
            if (self.ground(at) > 0.) != dry {
                return None;
            }
        }
        if !dry && (peak.shape != peaks::Shape::Volcano || centre > -0.004) {
            return None;
        }
        Some(dry)
    }

    /// Mountains on land and volcanic islands with a flag for dry ground.
    pub fn mountains(self) -> Vec<(Peak, bool)> {
        if !self.mountains {
            return Vec::new();
        }
        peaks::all(self.body, self.mountain_key())
            .into_iter()
            .filter_map(|peak| Some((peak, self.stands(&peak)?)))
            .collect()
    }

    /// Walkable relief. Like the sea, a mountain falls below zero, with a
    /// slope inside the same bound, so every route treats it as a coast.
    fn relief(self, up: Vector) -> f64 {
        let ground = self.ground(up);
        if !self.mountains || ground <= 0. {
            return ground;
        }
        let slope = 0.9 * relief_bound() / self.body.radius();
        peaks::near(self.body, self.mountain_key(), up, ground / slope)
            .filter(|(_, gap)| gap * slope < ground)
            .filter(|(peak, _)| self.stands(peak) == Some(true))
            .fold(ground, |low, (_, gap)| low.min(gap * slope))
    }

    fn ground(self, up: Vector) -> f64 {
        LAYERS
            .iter()
            .enumerate()
            .map(|(i, &(frequency, weight))| {
                weight
                    * noise(
                        mix(self.key.wrapping_add(i as u32)),
                        up.map(|x| x * frequency),
                    )
            })
            .sum()
    }

    /// Signed metres above sea level. The same ray on two adjacent cube
    /// faces samples the same point. Relief never exceeds the body radius.
    pub fn height(self, direction: Vector) -> Option<f64> {
        Some(self.relief(unit(direction)?) * self.body.radius().min(2048.))
    }

    /// Follow the current great circle on dry land. A tick with a large
    /// budget can span many coastlines, so testing the endpoint is unsafe.
    pub fn walk(self, start: Pose, budget: f64) -> Option<Travel> {
        self.walk_disc(start, budget, 0.)
    }

    /// Keep a full circular footprint dry throughout travel. Subtract the
    /// worst possible drop across the disc before bounding the next step.
    /// This is conservative near shallow shores. Obstacles are separate.
    pub fn walk_disc(self, start: Pose, budget: f64, clearance: f64) -> Option<Travel> {
        self.walk_counted(start, budget, clearance, &mut 0)
    }

    pub(super) fn walk_counted(
        self,
        start: Pose,
        budget: f64,
        clearance: f64,
        samples: &mut usize,
    ) -> Option<Travel> {
        if !clearance.is_finite() || clearance < 0. {
            return None;
        }
        if self.body != start.body() || !budget.is_finite() || budget < 0. {
            return None;
        }
        let radius = self.body.radius();
        let limit = budget.min(TAU * radius);
        let bound = relief_bound();
        let mut pose = start;
        let mut metres = 0.;
        let margin = bound * clearance / radius;
        *samples += 1;
        let mut height = self.relief(start.up()) - margin;
        if height <= 0. {
            return None;
        }
        for _ in 0..4096 {
            if metres >= limit {
                // A proven dry circuit can be repeated without resampling.
                return Some(Travel {
                    pose: start.advance(budget)?,
                    metres: budget,
                    progress: Progress::Complete,
                });
            }
            let safe = 0.99 * height / bound * radius;
            let next = (metres + safe).min(limit);
            if next <= metres || safe < 0.0001_f64.min(radius * 1e-8) {
                return Some(Travel {
                    pose,
                    metres,
                    progress: Progress::Coast,
                });
            }
            let candidate = start.advance(next)?;
            *samples += 1;
            height = self.relief(candidate.up()) - margin;
            if height <= 0. {
                return Some(Travel {
                    pose,
                    metres,
                    progress: Progress::Coast,
                });
            }
            pose = candidate;
            metres = next;
        }
        // A very long, almost tangent path may need another simulation tick.
        Some(Travel {
            pose,
            metres,
            progress: Progress::Continue,
        })
    }
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::Cell;
    thread_local! {
        static OUTPUT: Cell<[f64;8]> = const { Cell::new([0.;8]) };
        static PEAKS: std::cell::RefCell<Vec<f64>> = const { std::cell::RefCell::new(Vec::new()) };
    }

    // SAFETY: Unique kernel export. Invalid rays return NaN.
    #[unsafe(no_mangle)]
    pub extern "C" fn globe_height(id: u32, radius: f64, seed: u32, x: f64, y: f64, z: f64) -> f64 {
        Body::new(id, radius)
            .and_then(|b| Surface::new(b, seed).height([x, y, z]))
            .unwrap_or(f64::NAN)
    }

    // SAFETY: Unique export. Returns the number of rows of eight doubles:
    // normal, shape, foot, rise, grain, dry. Read them before the next call.
    #[unsafe(no_mangle)]
    pub extern "C" fn globe_mountains(id: u32, radius: f64, seed: u32) -> usize {
        let list = Body::new(id, radius)
            .map(|b| Surface::with_landscape(b, seed, 1).mountains())
            .unwrap_or_default();
        PEAKS.with_borrow_mut(|rows| {
            rows.clear();
            for (p, dry) in &list {
                rows.extend(p.up);
                rows.extend([
                    f64::from(p.shape as u32),
                    p.foot,
                    p.rise,
                    f64::from(p.grain),
                    f64::from(u8::from(*dry)),
                ]);
            }
        });
        list.len()
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn globe_mountain_ptr() -> *const f64 {
        PEAKS.with_borrow(|rows| rows.as_ptr())
    }

    // SAFETY: Unique export. Read eight doubles before the next walk:
    // normal, forward, travelled metres, progress code. Null means invalid.
    #[unsafe(no_mangle)]
    pub extern "C" fn globe_walk(
        id: u32,
        radius: f64,
        seed: u32,
        x: f64,
        y: f64,
        z: f64,
        dx: f64,
        dy: f64,
        dz: f64,
        metres: f64,
    ) -> *const f64 {
        let travel = Body::new(id, radius).and_then(|body| {
            let start = body.pose([x, y, z], [dx, dy, dz])?;
            Surface::new(body, seed).walk(start, metres)
        });
        let Some(t) = travel else {
            return std::ptr::null();
        };
        let [x, y, z] = t.pose.up();
        let [dx, dy, dz] = t.pose.forward();
        OUTPUT.with(|buf| {
            buf.set([x, y, z, dx, dy, dz, t.metres, t.progress as u32 as f64]);
            buf.as_ptr().cast()
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::globe::{sector::Address, settlement::camps};
    use std::f64::consts::PI;

    #[test]
    fn disc_stops_before_a_point_walker_at_the_coast() {
        let body = Body::new(1, 384.).unwrap();
        let surface = Surface::new(body, 2);
        let start = camps(body, 2, 8).unwrap()[7].centre;
        let point = surface.walk(start, TAU * 384.).unwrap();
        let disc = surface.walk_disc(start, TAU * 384., 0.35).unwrap();
        assert_eq!(point.progress, Progress::Coast);
        assert_eq!(disc.progress, Progress::Coast);
        assert!(disc.metres + 0.35 <= point.metres);
        for i in 0..32 {
            let rim = disc
                .pose
                .turn(TAU * f64::from(i) / 32.)
                .unwrap()
                .advance(0.35)
                .unwrap();
            assert!(surface.height(rim.up()).unwrap() > 0.);
        }
    }

    #[test]
    fn dry_disc_crosses_both_poles_and_a_cube_edge() {
        let body = Body::new(1, 384.).unwrap();
        for (seed, seat, sign) in [(2, 8, 1.), (22, 3, -1.), (0, 3, -1.)] {
            let surface = Surface::new(body, seed);
            let centre = camps(body, seed, 8).unwrap()[seat - 1].centre;
            let start = centre
                .turn(if sign > 0. { 0. } else { PI })
                .unwrap()
                .advance(18.)
                .unwrap();
            let pole = body.pose([0., sign, 0.], [1., 0., 0.]).unwrap();
            let distance = start.distance(pole).unwrap();
            let length = if seed == 0 { 65. } else { distance + 20. };
            let mut here = start;
            let mut left = length;
            while left > 0. {
                let step = left.min(0.36);
                let travel = surface.walk_disc(here, step, 0.35).unwrap();
                assert_eq!(travel.progress, Progress::Complete);
                assert!((here.distance(travel.pose).unwrap() - step).abs() < 1e-9);
                here = travel.pose;
                left -= step;
            }
            assert!(here.distance(start.advance(length).unwrap()).unwrap() < 1e-8);
            if seed == 0 {
                assert_ne!(
                    Address::from(start).sector()[0],
                    Address::from(here).sector()[0]
                );
            } else {
                let at_pole = surface.walk_disc(start, distance, 0.35).unwrap();
                assert!(at_pole.pose.distance(pole).unwrap() < 1e-9);
                assert!((here.distance(pole).unwrap() - 20.).abs() < 1e-8);
                assert!(here.forward()[1] * sign < 0.);
            }
            assert!(surface.walk_disc(start, 0., -1.).is_none());
            assert!(surface.walk_disc(start, 0., f64::NAN).is_none());
            assert!(surface.walk_disc(start, 0., 384.).is_none());
        }
    }
}
