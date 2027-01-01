//! Choose a visible field or reserve space for two before building a granary.
use super::{Terrain, sites::distance};
use crate::placement::{site_allowed, site_overlaps};
use crate::vision::{Mask, vision_index};
use crate::workforce::{farm_layout, granary_offset, plot_reach};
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
    #[serde(default)]
    tick: u32,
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
        let large = self.generated && self.granary_radius == super::barracks_radius();
        let wide = large && self.field_radius == super::housing_radius();
        // Eight 4 m plots leave 2.5 m around the store and 1.56 m
        // between adjacent plots. Keep both former layouts intact.
        let mut compass = super::RING;
        let (directions, ring) = if wide {
            for [dx, dz] in &mut compass {
                let length = dx.hypot(*dz);
                *dx /= length;
                *dz /= length;
            }
            // Change the first choice if a hidden contact blocks a visible centre.
            compass.rotate_left((self.tick as usize / 60) % 8);
            (&compass[..], 12.5)
        } else {
            (&RING[..], if large { 8.85 } else { 4.5 })
        };
        let reach = plot_reach(large, wide);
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
                Some(t) if large && !field => t.barracks(p),
                Some(t) if wide => t.house(p),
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
            for (i, dir) in directions.iter().enumerate() {
                let p = offset(center, *dir, ring);
                // Existing granaries must be complete and have space.
                if self.field && !self.stores.iter().any(|&s| distance(s, p) <= reach) {
                    continue;
                }
                if free(p, true) && (!large || terrain.is_some_and(|t| t.segment(center, p, false)))
                {
                    slots |= 1 << i
                }
            }
            if large { slots } else { farm_layout(slots) }
        };
        if self.field {
            let first = layout(self.center).trailing_zeros() as usize;
            return directions
                .get(first)
                .map(|&dir| offset(self.center, dir, ring));
        }
        if large {
            let map = terrain?;
            // A hidden contact may prevent construction at a visible
            // centre. Change the tie-break every 60 ticks without using
            // contacts that the AI cannot see.
            let phase = (self.tick as usize / 60 * 17) % 64;
            let mut best = None;
            let mut capacity = 1;
            // The outer candidates leave room for a complete ring even
            // on the side facing the 6 m town, when already explored.
            let radii: &[f64] = if wide {
                &[12.5, 14.5, 16., 21.5, 23.]
            } else {
                &[12., 14.5, 16., 10.]
            };
            for &radius in radii {
                for i in 0..64 {
                    let angle = std::f64::consts::TAU * ((i + phase) % 64) as f64 / 64.;
                    let p = offset(self.center, [angle.cos(), angle.sin()], radius);
                    if !free(p, false)
                        || !map.segment(self.center, p, false)
                        || self.soldiers.iter().any(|&s| distance(s, p) < 12.)
                    {
                        continue;
                    }
                    let n = layout(p).count_ones();
                    if n >= 8 {
                        return Some(p);
                    }
                    if n > capacity {
                        best = Some(p);
                        capacity = n;
                    }
                }
            }
            return best;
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
    use crate::workforce::field_reach;
    use earth_protocol::vision::{CELLS, EXPLORED};

    fn plan() -> Plots {
        Plots {
            center: [0.125, 12.25],
            tick: 0,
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

    fn continental(center: Point) -> Plots {
        Plots {
            center,
            generated: true,
            granary_radius: super::super::barracks_radius(),
            obstacles: vec![(center, 3., false)],
            ..plan()
        }
    }

    #[test]
    fn continental_store_leaves_room_for_all_eight_plots() {
        for terrain in crate::terrain::KINDS {
            let map = Terrain::new(terrain as u32, 8, 8, 42).unwrap();
            let mask = [VISIBLE; CELLS];
            for &town in &map.starts {
                let mut p = continental(town);
                let store = p.choose(&mask, Some(&map)).unwrap();
                assert!(map.barracks(store));
                assert!(distance(store, town) >= 9.25);
                p.tick = 60;
                assert_ne!(p.choose(&mask, Some(&map)), Some(store));
                p.field = true;
                p.center = store;
                p.obstacles.push((store, p.granary_radius, false));
                p.stores.push(store);
                for _ in 0..8 {
                    let field = p.choose(&mask, Some(&map)).unwrap();
                    assert!(distance(field, store) <= field_reach(true));
                    assert!(distance(field, store) > field_reach(false));
                    assert!(map.segment(store, field, false));
                    assert!(map.site(field, p.field_radius));
                    for ([x, z], radius, _) in &p.obstacles {
                        assert!(!site_overlaps(
                            x - field[0],
                            z - field[1],
                            *radius,
                            p.field_radius,
                            false
                        ));
                    }
                    p.obstacles.push((field, p.field_radius, false));
                }
                // The host removes full stores from its list.
                p.stores.clear();
                assert_eq!(p.choose(&mask, Some(&map)), None);
            }
        }
    }

    #[test]
    fn continental_store_requires_visible_land_and_the_correct_foundation() {
        let map = Terrain::new(crate::terrain::Kind::Plains as u32, 8, 8, 42).unwrap();
        let small = Terrain::new(crate::terrain::Kind::Plains as u32, 7, 8, 42).unwrap();
        let p = continental(map.starts[0]);
        assert_eq!(p.choose(&[EXPLORED; CELLS], Some(&map)), None);
        assert_eq!(
            continental(small.starts[0]).choose(&[VISIBLE; CELLS], Some(&small)),
            None
        );
        let mut mask = [EXPLORED; CELLS];
        crate::vision::reveal(&mut mask, p.center[0], p.center[1], 17, 2048);
        let store = p.choose(&mask, Some(&map)).unwrap();
        assert_eq!(mask[vision_index(store[0], store[1], 2048)], VISIBLE);
        let mut plots = continental(store);
        plots.field = true;
        plots.obstacles[0].1 = plots.granary_radius;
        plots.stores.push(store);
        for _ in 0..2 {
            let field = plots.choose(&mask, Some(&map)).unwrap();
            assert_eq!(mask[vision_index(field[0], field[1], 2048)], VISIBLE);
            plots.obstacles.push((field, plots.field_radius, false));
        }
    }

    #[test]
    fn wide_fields_leave_harvest_paths_and_fit_all_eight_on_open_land() {
        let map = Terrain::with_revision(crate::terrain::Kind::Plains as u32, 8, 8, 42, 5).unwrap();
        let mask = [VISIBLE; CELLS];
        for &town in &map.starts {
            let mut p = continental(town);
            p.obstacles[0].1 = p.granary_radius;
            p.field_radius = super::super::housing_radius();
            let store = p.choose(&mask, Some(&map)).unwrap();
            assert!(map.barracks(store));
            assert!(distance(store, town) >= 12.25);
            p.field = true;
            p.center = store;
            p.obstacles.push((store, p.granary_radius, false));
            p.stores.push(store);
            let first = p.choose(&mask, Some(&map)).unwrap();
            p.tick = 60;
            assert_ne!(p.choose(&mask, Some(&map)), Some(first));
            for _ in 0..8 {
                let field = p.choose(&mask, Some(&map)).unwrap();
                assert!((distance(field, store) - 12.5).abs() < 1e-9);
                assert!(distance(field, store) <= plot_reach(true, true));
                assert!(map.segment(store, field, false));
                assert!(map.house(field));
                for &(other, radius, _) in &p.obstacles {
                    let clearance = if radius == p.field_radius { 1.5 } else { 0.25 };
                    assert!(distance(other, field) >= p.field_radius + radius + clearance);
                }
                p.obstacles.push((field, p.field_radius, false));
            }
            assert_eq!(p.choose(&mask, Some(&map)), None);
        }
    }

    #[test]
    fn wide_fields_have_a_visible_pair_on_every_start_plateau() {
        for terrain in crate::terrain::KINDS {
            let map = Terrain::with_revision(terrain as u32, 8, 8, 42, 5).unwrap();
            let rows = map.camp_rows(true);
            let mut contacts = crate::vision::contacts::Contacts::default();
            let (entities, _) = rows.as_chunks::<3>();
            let (camps, _) = entities.as_chunks::<24>();
            for camp in &camps[..map.starts.len()] {
                let [_, x, z] = camp[0];
                let [_, bx, bz] = camp[1];
                let mut p = continental([x, z]);
                p.obstacles[0].1 = p.granary_radius;
                p.obstacles.push(([bx, bz], p.granary_radius, false));
                p.field_radius = super::super::housing_radius();
                let mut mask = [EXPLORED; CELLS];
                assert_eq!(p.choose(&mask, Some(&map)), None);
                contacts.reset(2048);
                // Only own buildings and units illuminate the initial terrain.
                for (i, &[_, x, z]) in camp[..8].iter().enumerate() {
                    contacts.add(x, z, if i == 0 { 17 } else { 12 }, Some(&mut mask));
                }
                for &[_, x, z] in &camp[8..] {
                    if contacts.sees(x, z) {
                        p.obstacles.push(([x, z], 0.8, false));
                    }
                }
                let store = p.choose(&mask, Some(&map)).unwrap();
                p.field = true;
                p.center = store;
                p.obstacles.push((store, p.granary_radius, false));
                assert_eq!(p.choose(&mask, Some(&map)), None);
                p.stores.push(store);
                for _ in 0..2 {
                    let field = p.choose(&mask, Some(&map)).unwrap();
                    assert_eq!(mask[vision_index(field[0], field[1], 2048)], VISIBLE);
                    assert!(map.house(field));
                    p.obstacles.push((field, p.field_radius, false));
                }
            }
        }
    }

    #[test]
    fn missing_terrain_never_uses_legacy_rules() {
        let mut p = plan();
        p.generated = true;
        assert_eq!(p.choose(&[VISIBLE; CELLS], None), None);
    }
}
