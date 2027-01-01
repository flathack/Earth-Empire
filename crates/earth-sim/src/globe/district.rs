//! Free construction inside a certified dry camp. Coordinates are metres
//! in the camp's exponential map, never rounded to navigation samples.
use super::{
    Body, Pose,
    settlement::{camps, offset},
    surface::Surface,
};
use crate::{
    Kind,
    aviation::airfield_radius,
    placement::{Runway, runway_circle, runway_pair, site_overlaps},
    terrain::{barracks_radius, housing_radius, large_camp},
};
use std::{collections::VecDeque, f64::consts::PI};

pub mod logging;
type Point = [f64; 2];
const PERSON: f64 = 0.35;
#[derive(Clone, Copy, Debug, PartialEq, serde::Serialize)]
pub struct Plot {
    pub at: Point,
    pub yaw: f64,
    pub airfield: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u32)]
pub enum Failure {
    Invalid = 1,
    Outside,
    Occupied,
    Slope,
    Access,
}

impl Plot {
    fn radius(self) -> f64 {
        if self.airfield {
            airfield_radius()
        } else {
            housing_radius()
        }
    }
    fn local(self, u: f64, v: f64) -> Point {
        let (s, c) = libm::sincos(self.yaw);
        [self.at[0] + c * u + s * v, self.at[1] - s * u + c * v]
    }
    pub fn door(self) -> Point {
        self.local(0., -self.radius() - 1.6)
    }
    fn hits(self, [x, z]: Point, r: f64, unit: bool) -> bool {
        let [dx, dz] = [x - self.at[0], z - self.at[1]];
        site_overlaps(dx, dz, self.radius(), r, unit)
            || (self.airfield && runway_circle(dx, dz, self.yaw, r, 4))
    }
    fn intersects(self, other: Self) -> bool {
        self.hits(other.at, other.radius(), false)
            || other.hits(self.at, self.radius(), false)
            || (self.airfield
                && other.airfield
                && runway_pair(
                    other.at[0] - self.at[0],
                    other.at[1] - self.at[1],
                    self.yaw,
                    other.yaw,
                    4,
                ))
    }
}

#[derive(Clone)]
pub struct District {
    centre: Pose,
    surface: Surface,
    half: f64,
    fixed: Vec<(Point, f64, bool)>,
    plots: Vec<Plot>,
}

impl District {
    pub fn new(body: Body, seed: u32, seat: u32) -> Option<Self> {
        let camp = camps(body, seed, seat.checked_add(1)?)?.pop()?;
        let mut fixed = Vec::new();
        large_camp(seed, |kind, x, z| {
            let (r, mobile) = match kind {
                Kind::Town | Kind::Barracks => (barracks_radius(), false),
                Kind::Villager | Kind::Soldier => (PERSON, true),
                _ => (0.8, false),
            };
            fixed.push(([x, z], r, mobile));
        });
        Some(Self {
            centre: camp.centre,
            surface: Surface::new(body, seed),
            half: camp.half_width,
            fixed,
            plots: vec![],
        })
    }
    pub fn plots(&self) -> &[Plot] {
        &self.plots
    }
    pub fn position(&self, [x, z]: Point) -> Option<Pose> {
        (x.abs() <= self.half && z.abs() <= self.half).then(|| offset(self.centre, x, z))
    }
    fn terrain(&self, p: Plot) -> Result<(), Failure> {
        let radius = p.radius();
        if p.at.iter().any(|v| v.abs() + radius > self.half) {
            return Err(Failure::Outside);
        }
        let height = |point| self.surface.height(self.position(point)?.up());
        let mut lo = f64::INFINITY;
        let mut hi = f64::NEG_INFINITY;
        let mut sample = |point| -> Result<(), Failure> {
            let h = height(point).ok_or(Failure::Outside)?;
            lo = lo.min(h);
            hi = hi.max(h);
            if hi - lo > radius / 5. {
                return Err(Failure::Slope);
            }
            Ok(())
        };
        sample(p.at)?;
        let n = radius.ceil() as i32;
        for x in -n..=n {
            for z in -n..=n {
                let (a, b) = (f64::from(x), f64::from(z));
                let scale = radius / (a * a + b * b).sqrt().max(radius);
                sample([p.at[0] + a * scale, p.at[1] + b * scale])?;
            }
        }
        if p.airfield {
            let strip = Runway::new(4);
            let mut prev = [0_f64; 9];
            for i in -50..=50 {
                let mut last = 0.;
                for (j, prior) in prev.iter_mut().enumerate() {
                    let h =
                        height(p.local(f64::from(i), strip.center - strip.width / 2. + j as f64))
                            .ok_or(Failure::Outside)?;
                    // Bound adjacent changes as well as total rise along the runway.
                    lo = lo.min(h);
                    hi = hi.max(h);
                    if hi - lo > strip.half / 5.
                        || (i > -50 && (h - *prior).abs() > 0.6)
                        || (j > 0 && (h - last).abs() > 0.6)
                    {
                        return Err(Failure::Slope);
                    }
                    *prior = h;
                    last = h;
                }
            }
        }
        Ok(())
    }
    pub fn preview(&self, body: Body, p: Plot) -> Result<Pose, Failure> {
        if body != self.centre.body()
            || !p.at.iter().all(|v| v.is_finite())
            || !(-PI..=PI).contains(&p.yaw)
        {
            return Err(Failure::Invalid);
        }
        if self
            .fixed
            .iter()
            .any(|&(point, r, unit)| p.hits(point, r, unit))
            || self.plots.iter().any(|&old| p.intersects(old))
        {
            return Err(Failure::Occupied);
        }
        self.terrain(p)?;
        if !self.access(p) {
            return Err(Failure::Access);
        }
        self.position(p.at)
            .and_then(|centre| centre.turn(p.yaw))
            .ok_or(Failure::Invalid)
    }
    pub fn place(&mut self, body: Body, p: Plot) -> Result<Pose, Failure> {
        let pose = self.preview(body, p)?;
        self.plots.push(p);
        Ok(pose)
    }

    // Each free navigation sample certifies its whole metre square.
    // Four-neighbour paths and the short final step to each unrounded
    // doorway stay in that union. Mobile units can yield to the builder.
    fn access(&self, next: Plot) -> bool {
        let edge = self.half.floor() as i32 - 1;
        let side = (edge * 2 + 1) as usize;
        let mut cells = vec![0u8; side * side];
        let index = |x: i32, z: i32| (z + edge) as usize * side + (x + edge) as usize;
        let guard = PERSON + std::f64::consts::FRAC_1_SQRT_2;
        let mut stamp = |[x, z]: Point, r: f64, plot: Option<Plot>| {
            let span = if plot.is_some_and(|p| p.airfield) {
                54.
            } else {
                r + guard
            };
            for i in ((x - span).ceil() as i32).max(-edge)..=((x + span).floor() as i32).min(edge) {
                for j in
                    ((z - span).ceil() as i32).max(-edge)..=((z + span).floor() as i32).min(edge)
                {
                    let a = f64::from(i) - x;
                    let b = f64::from(j) - z;
                    if a * a + b * b < (r + guard).powi(2)
                        || plot.is_some_and(|p| p.airfield && runway_circle(a, b, p.yaw, guard, 4))
                    {
                        cells[index(i, j)] = 1;
                    }
                }
            }
        };
        for &(at, r, mobile) in &self.fixed {
            if !mobile {
                stamp(at, r, None)
            }
        }
        let all = || self.plots.iter().copied().chain([next]);
        for p in all() {
            stamp(p.at, p.radius(), Some(p))
        }
        // The first citizen starts at (-6,-7). Its first metre is checked
        // separately because its starting square grazes the town foundation.
        let [x, z] = self.fixed[2].0;
        if all().any(|p| p.hits([x, z - 0.5], PERSON + 0.5, true)) {
            return false;
        }
        let first = index(x as i32, z as i32 - 1);
        if cells[first] != 0 {
            return false;
        }
        cells[first] = 2;
        let mut queue = VecDeque::from([first]);
        while let Some(i) = queue.pop_front() {
            let mut visit = |j: usize| {
                if cells[j] == 0 {
                    cells[j] = 2;
                    queue.push_back(j)
                }
            };
            if i >= side {
                visit(i - side)
            }
            if i + side < side * side {
                visit(i + side)
            }
            if !i.is_multiple_of(side) {
                visit(i - 1)
            }
            if !(i + 1).is_multiple_of(side) {
                visit(i + 1)
            }
        }
        all().all(|p| {
            let [x, z] = p.door().map(|v| v.round() as i32);
            x.abs() <= edge && z.abs() <= edge && cells[index(x, z)] == 2
        })
    }
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::RefCell;
    thread_local! {static ACTIVE:RefCell<Option<District>>=const{RefCell::new(None)};}
    // SAFETY: Dedicated exports. Invalid requests clear the last preview.
    #[unsafe(no_mangle)]
    pub extern "C" fn district_open(id: u32, radius: f64, seed: u32, seat: u32) -> bool {
        let next = Body::new(id, radius).and_then(|b| District::new(b, seed, seat));
        let ok = next.is_some();
        ACTIVE.replace(next);
        ok
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn district_check(x: f64, z: f64, yaw: f64, kind: u32, commit: u32) -> u32 {
        ACTIVE.with_borrow_mut(|state| {
            let Some(d) = state else {
                return Failure::Invalid as u32;
            };
            if kind > 1 || commit > 1 {
                return Failure::Invalid as u32;
            }
            let p = Plot {
                at: [x, z],
                yaw,
                airfield: kind == 1,
            };
            let b = d.centre.body();
            let result = if commit == 1 {
                d.place(b, p)
            } else {
                d.preview(b, p)
            };
            result.err().map_or(0, |e| e as u32)
        })
    }
    // Copy fixed obstacles before a new district is opened.
    #[unsafe(no_mangle)]
    pub extern "C" fn district_object(index: u32, field: u32) -> f64 {
        ACTIVE.with_borrow(|state| {
            let Some(&(at, r, _)) = state.as_ref().and_then(|d| d.fixed.get(index as usize)) else {
                return f64::NAN;
            };
            [at[0], at[1], r]
                .get(field as usize)
                .copied()
                .unwrap_or(f64::NAN)
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn house(x: f64, z: f64) -> Plot {
        Plot {
            at: [x, z],
            yaw: 0.,
            airfield: false,
        }
    }
    #[test]
    fn free_commit_preserves_coordinates_and_entrances() {
        let b = Body::new(0, 12000.).unwrap();
        let mut d = District::new(b, 42, 0).unwrap();
        let p = house(42.125, 32.75);
        assert_eq!(d.preview(b, p), d.position(p.at).ok_or(Failure::Invalid));
        assert!(d.plots().is_empty());
        d.place(b, p).unwrap();
        assert_eq!(d.place(b, p), Err(Failure::Occupied));
        assert_eq!(d.place(b, house(42.125, 24.25)), Err(Failure::Access));
        assert_eq!(d.plots(), &[p]);
        assert_eq!(d.preview(b, house(6.5, 0.)), Err(Failure::Occupied));
        assert_eq!(d.preview(b, house(-3., -10.)), Err(Failure::Occupied));
        assert_eq!(d.preview(b, house(126., 0.)), Err(Failure::Outside));
        assert_eq!(d.preview(b, house(f64::NAN, 0.)), Err(Failure::Invalid));
        assert_eq!(
            d.preview(Body::new(1, 12000.).unwrap(), p),
            Err(Failure::Invalid)
        );
        assert!(District::new(b, 42, 8).is_none());
    }
    #[test]
    fn poles_and_sector_seams_keep_local_dimensions() {
        let b = Body::new(0, 12000.).unwrap();
        let mut d = District::new(b, 42, 0).unwrap();
        for up in [[0., 1., 0.], [0., -1., 0.], [1., 0., 1.], [-1., 0., 0.]] {
            d.centre = b.pose(up, [1., 1., 0.]).unwrap();
            let a = d.position([-50., 0.]).unwrap();
            let z = d.position([50., 0.]).unwrap();
            assert!((a.distance(z).unwrap() - 100.).abs() < 1e-8);
            assert!(d.position([129., 0.]).is_none());
        }
    }
    #[test]
    fn rotated_runways_and_crossing_strips() {
        let a = Plot {
            airfield: true,
            ..house(0., 0.)
        };
        let b = Plot {
            airfield: true,
            yaw: PI / 2.,
            ..house(32., 34.)
        };
        assert!(a.intersects(b) && b.intersects(a));
        assert!(a.intersects(house(-49., 6.)));
        assert!(!a.intersects(house(-49., -6.)));
    }
}
