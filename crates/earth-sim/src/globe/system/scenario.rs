//! Solo editor layouts. Rows are [tool, longitude, latitude] in millionths
//! of a degree. Integer coordinates survive JSON and replay exactly.
use super::{Body, EntityKind, Pose, Surface, System, settlement};
use crate::globe::surface::relief_bound;

fn position(body: Body, [_, lon, lat]: [i32; 3]) -> Option<Pose> {
    if lon.abs_diff(0) > 180_000_000 || lat.abs_diff(0) > 90_000_000 {
        return None;
    }
    let angle = std::f64::consts::PI / 180_000_000.;
    let (a, b) = libm::sincos(f64::from(lon) * angle);
    let (s, c) = libm::sincos(f64::from(lat) * angle);
    body.pose([c * a, s, c * b], [-s * a, c, -s * b])
}

fn object(tool: i32) -> Option<(EntityKind, Option<u8>)> {
    use EntityKind::*;
    Some(match tool {
        2 => (Tree, None),
        3 => (Berries, None),
        4 => (Stone, None),
        5 => (Gold, None),
        6 => (Iron, None),
        7..=14 => (
            [House, Barracks, Granary, TownCentre][((tool - 7) / 2) as usize],
            Some(((tool - 7) % 2) as u8),
        ),
        _ => return None,
    })
}
fn clearance(tool: i32) -> Option<f64> {
    if matches!(tool, 0 | 1) {
        Some(27.)
    } else {
        Some(object(tool)?.0.footprint())
    }
}

fn check(body: Body, seed: u32, rows: &[[i32; 3]]) -> Option<usize> {
    let surface = Surface::new(body, seed);
    let bound = relief_bound() * body.radius().min(2048.) / body.radius();
    let mut placed = Vec::new();
    for (i, &row) in rows.iter().enumerate() {
        let tool = row[0];
        if (i < 2 && tool != i as i32) || (i >= 2 && tool < 2) {
            return None;
        }
        let pose = position(body, row)?;
        let r = clearance(tool)?;
        if !settlement::dry(surface, pose, 0., 0., r, bound) {
            return Some(1);
        }
        for &(other, size) in &placed {
            if pose.distance(other)? < r + size {
                return Some(2);
            }
        }
        placed.push((pose, r));
    }
    Some(0)
}

pub(super) fn starts(body: Body, seed: u32, rows: &[[i32; 3]]) -> Option<Vec<settlement::Camp>> {
    if !(2..=66).contains(&rows.len()) || check(body, seed, rows) != Some(0) {
        return None;
    }
    rows[..2]
        .iter()
        .map(|&row| {
            let centre = position(body, row)?;
            let mut entities = Vec::new();
            crate::terrain::large_camp(seed, |kind, x, z| {
                entities.push((kind as u32, settlement::offset(centre, x, z)))
            });
            Some(settlement::Camp {
                centre,
                half_width: 27.,
                entities,
            })
        })
        .collect()
}
impl System {
    pub(super) fn append_objects(&mut self) -> Option<()> {
        let body = self.body(0)?;
        for i in 2..self.scenario.len() {
            let row = self.scenario[i];
            let (kind, owner) = object(row[0])?;
            self.spawn(owner, kind, position(body, row)?);
        }
        Some(())
    }
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::RefCell;
    thread_local! {static ROWS:RefCell<[[i32;3];66]>=const{RefCell::new([[0;3];66])};}
    // SAFETY: unique exports, bounded staging buffer, no foreign pointers.
    #[unsafe(no_mangle)]
    pub extern "C" fn globe_scenario_set(index: usize, tool: i32, lon: i32, lat: i32) {
        ROWS.with_borrow_mut(|rows| {
            if let Some(row) = rows.get_mut(index) {
                *row = [tool, lon, lat]
            }
        })
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn globe_scenario_check(radius: u32, seed: u32, n: usize) -> usize {
        if !(2..=66).contains(&n) || !System::playable_radius(radius) {
            return 3;
        }
        ROWS.with_borrow(|rows| {
            Body::new(0, radius.into())
                .and_then(|b| check(b, seed, &rows[..n]))
                .unwrap_or(3)
        })
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn globe_scenario_radius(tool: i32) -> f64 {
        clearance(tool).unwrap_or_default()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn editor_handles_seam_poles_and_invalid_sites() {
        let body = Body::new(0, 2048.).unwrap();
        let mut rows = [
            [0, 180_000_000, 0],
            [1, 0, 90_000_000],
            [7, -179_000_000, 0],
            [5, 178_000_000, 0],
        ];
        assert_eq!(check(body, 12, &rows), Some(0));
        rows[2][1] = -179_990_000;
        assert_eq!(check(body, 12, &rows), Some(2));
        rows[2] = [2, 123_000_000, 90_000_000];
        assert_eq!(check(body, 12, &rows), Some(2));
        rows[2][2] = i32::MIN;
        assert!(starts(body, 12, &rows).is_none());
        assert!(starts(body, 12, &rows[..1]).is_none());
        rows[2] = [99, 0, 0];
        assert!(starts(body, 12, &rows).is_none());
        assert!((0..30).any(|s| check(body, s, &rows[..2]) == Some(1)));
    }
}
