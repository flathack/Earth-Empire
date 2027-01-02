//! Versioned starting regions for spherical free matches.
use super::{
    Body, Pose, dot,
    surface::{Surface, relief_bound},
};
use crate::terrain::large_camp;

pub const VERSION: u32 = 1;
#[derive(Debug, Clone)]
pub struct Camp {
    pub centre: Pose,
    pub half_width: f64,
    pub entities: Vec<(u32, Pose)>,
}

// The exponential map contracts transverse distances (sin(a)/a) and
// preserves radial distance. A planar bounding circle thus covers the
// projected square even across a pole.
pub(super) fn offset(centre: Pose, x: f64, z: f64) -> Pose {
    let d = (x * x + z * z).sqrt();
    if d == 0. {
        return centre;
    }
    let angle = libm::atan2(x, z);
    centre
        .turn(angle)
        .unwrap()
        .advance(d)
        .unwrap()
        .turn(-angle)
        .unwrap()
}

pub(super) fn dry(surface: Surface, centre: Pose, x: f64, z: f64, half: f64, bound: f64) -> bool {
    let height = surface.height(offset(centre, x, z).up()).unwrap();
    if height > 1.42 * half * bound {
        return true;
    }
    if height <= 0. || half <= 1. {
        return false;
    }
    let h = half / 2.;
    [(-h, -h), (-h, h), (h, -h), (h, h)]
        .into_iter()
        .all(|(a, b)| dry(surface, centre, x + a, z + b, h, bound))
}

/// Farthest-first distribution. Reject an unsuitable seed as a whole,
/// never silently remove seats or shrink buildings to fit.
pub fn camps(body: Body, seed: u32, seats: u32) -> Option<Vec<Camp>> {
    camps_on(body, seed, seats, 0)
}

/// The same distribution on the surface of a given landscape revision.
pub fn camps_on(body: Body, seed: u32, seats: u32, landscape: u8) -> Option<Vec<Camp>> {
    let r = body.radius();
    if !(1..=8).contains(&seats) || !(384.0..=12000.).contains(&r) {
        return None;
    }
    let surface = Surface::with_landscape(body, seed, landscape);
    let half = (r / 16.).clamp(32., 128.);
    let bound = relief_bound() * r.min(2048.) / r;
    let mut candidates = Vec::new();
    for i in 0..1024 {
        let y = (f64::from(i) + 0.5) / 512. - 1.;
        let d = (1. - y * y).sqrt();
        let (s, c) = libm::sincos(f64::from(i) * 2.399963229728653);
        let pose = body.pose([d * c, y, d * s], [0., 1., 0.])?;
        let height = surface.height(pose.up())?;
        if height > 0. {
            candidates.push((pose, height));
        }
    }
    let mut out = Vec::new();
    for _ in 0..seats {
        candidates.sort_by(|a, b| a.1.total_cmp(&b.1));
        let centre = loop {
            let (p, _) = candidates.pop()?;
            if dry(surface, p, 0., 0., half, bound) {
                break p;
            }
        };
        candidates.retain_mut(|(p, score)| {
            let separation = 1. - dot(centre.up(), p.up());
            if out.is_empty() {
                *score = separation
            } else {
                *score = score.min(separation)
            }
            // Squared chord length is a lower bound for squared arc length.
            2. * separation * r * r >= (4. * half).powi(2)
        });
        let mut entities = Vec::with_capacity(24);
        large_camp(seed, |kind, x, z| {
            entities.push((kind as u32, offset(centre, x, z)))
        });
        out.push(Camp {
            centre,
            half_width: half,
            entities,
        });
    }
    Some(out)
}

/// Per seat: centre normal, forward, half-width, then 24 rows of kind,
/// normal and forward. Body identity belongs to the match header.
pub fn rows(body: Body, seed: u32, seats: u32, landscape: u8) -> Option<Vec<f64>> {
    let mut values = Vec::new();
    for camp in camps_on(body, seed, seats, landscape)? {
        values.extend(camp.centre.up());
        values.extend(camp.centre.forward());
        values.push(camp.half_width);
        for (kind, p) in camp.entities {
            values.push(f64::from(kind));
            values.extend(p.up());
            values.extend(p.forward());
        }
    }
    Some(values)
}

#[cfg(target_arch = "wasm32")]
// SAFETY: Unique kernel export. Copy seats * 175 doubles before calling
// again. Null denotes an invalid request or insufficient land.
#[unsafe(no_mangle)]
pub extern "C" fn globe_camps(id: u32, radius: f64, seed: u32, seats: u32) -> *const f64 {
    camp_rows(id, radius, seed, seats, 0)
}

/// Starting sites of a new match, clear of its mountains.
#[cfg(target_arch = "wasm32")]
// SAFETY: Unique kernel export with the same contract as `globe_camps`.
#[unsafe(no_mangle)]
pub extern "C" fn globe_match_camps(id: u32, radius: f64, seed: u32, seats: u32) -> *const f64 {
    camp_rows(id, radius, seed, seats, 1)
}

#[cfg(target_arch = "wasm32")]
fn camp_rows(id: u32, radius: f64, seed: u32, seats: u32, landscape: u8) -> *const f64 {
    use std::cell::RefCell;
    thread_local! {static OUTPUT: RefCell<Vec<f64>>=const{RefCell::new(Vec::new())};}
    let Some(data) = Body::new(id, radius).and_then(|b| rows(b, seed, seats, landscape)) else {
        return std::ptr::null();
    };
    OUTPUT.with_borrow_mut(|buf| {
        *buf = data;
        buf.as_ptr()
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{Kind, globe::surface::Progress};
    #[test]
    fn separate_dry_camps_with_equal_supplies() {
        for (id, r) in [(0, 2048.), (1, 384.), (2, 12000.), (0, 1024.), (1, 4096.)] {
            let b = Body::new(id, r).unwrap();
            for seed in [0, 7, 42, u32::MAX] {
                let surface = Surface::new(b, seed);
                let all = camps(b, seed, 8).unwrap();
                assert_eq!(all.len(), 8);
                for (i, camp) in all.iter().enumerate() {
                    for other in &all[..i] {
                        assert!(camp.centre.distance(other.centre).unwrap() >= 4. * camp.half_width)
                    }
                    for x in -8..=8 {
                        for z in -8..=8 {
                            let scale = camp.half_width / 8.;
                            let p = offset(camp.centre, f64::from(x) * scale, f64::from(z) * scale);
                            assert!(surface.height(p.up()).unwrap() > 0.);
                        }
                    }
                    let mut counts = [0; 9];
                    for &(k, p) in &camp.entities {
                        counts[k as usize] += 1;
                        assert!(p.distance(camp.centre).unwrap() < camp.half_width);
                        if matches!(k,n if n==Kind::Tree as u32 || n<=Kind::Gold as u32 || n==Kind::Berries as u32)
                        {
                            for &(_, worker) in &camp.entities[2..6] {
                                let d = worker.distance(p).unwrap();
                                let step = worker.approach(p, 0.01).unwrap();
                                let travel = surface.walk(step, d - 0.01).unwrap();
                                assert_eq!(travel.progress, Progress::Complete);
                                assert!(travel.pose.distance(p).unwrap() < 1e-6);
                            }
                        }
                    }
                    assert_eq!(counts, [1, 1, 1, 12, 1, 1, 4, 2, 1]);
                    assert!(
                        (camp.entities[0].1.distance(camp.entities[1].1).unwrap() - 13.).abs()
                            < 1e-8
                    );
                }
            }
        }
    }
    #[test]
    fn stable_prefix_and_bounded_requests() {
        let b = Body::new(0, 2048.).unwrap();
        let full = rows(b, 42, 8, 0).unwrap();
        for n in 1..=8 {
            assert_eq!(rows(b, 42, n, 0).unwrap(), full[..175 * n as usize]);
        }
        for n in [0, 9, u32::MAX] {
            assert!(camps(b, 42, n).is_none())
        }
        for r in [1., 383., 12001.] {
            assert!(camps(Body::new(0, r).unwrap(), 42, 2).is_none())
        }
    }
}
