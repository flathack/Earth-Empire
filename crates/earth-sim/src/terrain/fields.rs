//! Choose a visible field or reserve space for two before building a granary.
use super::{Terrain, sites::distance};
use crate::placement::{site_allowed, site_overlaps};
use crate::vision::{Mask, vision_index};
use crate::workforce::{farm_layout, granary_offset};
use earth_protocol::vision::VISIBLE;
use serde::Deserialize;

type Point = [f64; 2];

// Original host directions at i * PI / 6. Keep the low bits so that
// tangent footprints and points on fog boundaries remain reproducible.
const RING: [Point; 12] = [
    [1., 0.],
    [0.8660254037844387, 0.49999999999999994],
    [0.5000000000000001, 0.8660254037844386],
    [6.123233995736766e-17, 1.],
    [-0.4999999999999998, 0.8660254037844387],
    [-0.8660254037844387, 0.49999999999999994],
    [-1., 1.2246467991473532e-16],
    [-0.8660254037844388, -0.4999999999999997],
    [-0.5000000000000004, -0.8660254037844385],
    [-1.8369701987210297e-16, -1.],
    [0.5000000000000001, -0.8660254037844386],
    [0.8660254037844384, -0.5000000000000004],
];

fn offset([x, z]: Point, [dx, dz]: Point, r: f64) -> Point {
    [x + r * dx, z + r * dz]
}

#[derive(Deserialize)]
pub struct Plots {
    center: Point,
    field: bool,
    generated: bool,
    river: bool,
    field_radius: f64,
    granary_radius: f64,
    // Own walkers never block either building. Other walkers block only a granary.
    obstacles: Vec<(Point, f64, bool)>,
    stores: Vec<Point>,
    soldiers: Vec<Point>,
}

impl Plots {
    pub fn choose(&self, mask: &Mask, active: Option<&Terrain>) -> Option<Point> {
        // A previous generated room may still be active on a legacy map.
        let terrain = if self.generated { Some(active?) } else { None };
        let width = terrain.map_or(100, |t| t.width as u32);
        let free = |p: Point, field: bool| {
            let [x, z] = p;
            if mask[vision_index(x, z, width)] != VISIBLE {
                return false;
            }
            let r = if field {
                self.field_radius
            } else {
                self.granary_radius
            };
            let allowed = match terrain {
                Some(t) => t.site(p, r),
                None => site_allowed(x, z, self.river),
            };
            allowed
                && !self.obstacles.iter().any(|&([a, b], other, walker)| {
                    !(field && walker) && site_overlaps(a - x, b - z, r, other, walker)
                })
        };
        let layout = |center: Point| {
            let mut slots = 0;
            for (i, dir) in RING.iter().enumerate() {
                let p = offset(center, *dir, 4.5);
                // The proposed granary is always 4.5 metres away and can serve
                // both fields. Existing granaries must be complete and have space.
                if self.field && !self.stores.iter().any(|&s| distance(s, p) <= 6.) {
                    continue;
                }
                if free(p, true) {
                    slots |= 1 << i
                }
            }
            farm_layout(slots)
        };
        if self.field {
            let first = layout(self.center).trailing_zeros() as usize;
            return RING.get(first).map(|&dir| offset(self.center, dir, 4.5));
        }
        for dir in RING {
            let p = offset(self.center, dir, 8.);
            if free(p, false) && layout(p).count_ones() >= 2 {
                return Some(p);
            }
        }
        let map = terrain?;
        for i in 0..160 {
            let p = offset(
                self.center,
                [granary_offset(i, 0), granary_offset(i, 1)],
                1.,
            );
            if free(p, false)
                && map.segment(self.center, p, false)
                && !self.soldiers.iter().any(|&s| distance(s, p) < 12.)
                && layout(p).count_ones() >= 2
            {
                return Some(p);
            }
        }
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use earth_protocol::vision::{CELLS, EXPLORED};

    fn plan() -> Plots {
        Plots {
            center: [0.125, 12.25],
            field: false,
            generated: false,
            river: true,
            field_radius: 1.65,
            granary_radius: 1.65,
            obstacles: vec![],
            stores: vec![],
            soldiers: vec![],
        }
    }

    #[test]
    fn only_a_pair_of_non_overlapping_visible_fields_unlocks_storage() {
        let mut mask = [EXPLORED; CELLS];
        let p = plan();
        let store = [8.125, 12.25];
        mask[vision_index(store[0], store[1], 100)] = VISIBLE;
        for (i, dir) in RING.iter().take(3).enumerate() {
            let [x, z] = offset(store, *dir, 4.5);
            mask[vision_index(x, z, 100)] = VISIBLE;
            assert_eq!(p.choose(&mask, None), (i == 2).then_some(store));
        }
    }

    #[test]
    fn walkers_block_storage_but_fields_need_only_an_available_store() {
        let mut p = plan();
        let mask = [VISIBLE; CELLS];
        let first = p.choose(&mask, None).unwrap();
        p.obstacles.push((first, 0.35, true));
        assert_ne!(p.choose(&mask, None), Some(first));
        p.field = true;
        assert_eq!(p.choose(&mask, None), None);
        p.stores.push(p.center);
        p.obstacles.push(([4.625, 12.25], 0.35, true));
        assert_eq!(p.choose(&mask, None), Some([4.625, 12.25]));
        p.obstacles.push(([4.625, 12.25], 0.8, false));
        assert_ne!(p.choose(&mask, None), Some([4.625, 12.25]));
    }

    #[test]
    fn missing_terrain_never_uses_legacy_rules() {
        let mut p = plan();
        p.generated = true;
        assert_eq!(p.choose(&[VISIBLE; CELLS], None), None);
    }
}
