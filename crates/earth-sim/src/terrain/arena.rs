//! Continental arena, house and barracks foundations use their own test. Keep the eight-point
//! sampler and its radius limit unchanged for existing maps and replays.
use super::Terrain;

const ARENA: i32 = 12;
const HOUSE: i32 = 4;
const BARRACKS: i32 = 6;

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn arena_radius() -> f64 {
    f64::from(ARENA)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn housing_radius() -> f64 {
    f64::from(HOUSE)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn barracks_radius() -> f64 {
    f64::from(BARRACKS)
}

/// Match revisions enable larger foundations by combat object ID.
/// Zero means the legacy footprint, including every scenario without housing.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn housing_tag(object: u32, revision: u32) -> u32 {
    let (since, tag) = match object {
        37 => (1, 1),           // house
        34 => (2, 2),           // barracks
        39 | 62 | 60 => (3, 2), // temple, hospital, university
        52 => (4, 2),           // granary
        43 | 35 | 41 => (5, 2), // settlement and upgrades
        42 => (6, 1),           // field
        54 => (7, 2),           // archery
        64 | 63 => (8, 2),      // stable, siege workshop
        _ => return 0,
    };
    if revision >= since { tag } else { 0 }
}

// Entity tags are independent of the match revision. A house in a match
// with large barracks keeps its four metre contact radius.
pub(crate) fn housing_edge(tag: u32) -> u32 {
    match tag {
        1 => HOUSE as u32,
        2 => BARRACKS as u32,
        _ => 0,
    }
}

impl Terrain {
    pub fn barracks(&self, point: [f64; 2]) -> bool {
        self.continental_site(point, BARRACKS)
    }

    pub fn arena(&self, point: [f64; 2]) -> bool {
        self.continental_site(point, ARENA)
    }

    pub fn house(&self, point: [f64; 2]) -> bool {
        self.continental_site(point, HOUSE)
    }

    fn continental_site(&self, [x, z]: [f64; 2], metres: i32) -> bool {
        let limit = self.width / 2. - f64::from(metres);
        self.width >= 2048.
            && x.abs() <= limit
            && z.abs() <= limit
            && foundation(metres, |dx, dz| self.height(x + dx, z + dz))
    }
}

fn foundation(metres: i32, height: impl Fn(f64, f64) -> Option<f64>) -> bool {
    let radius = f64::from(metres);
    // Max relief of ten percent of diameter, preserving the arena's 2.4 m.
    let max_relief = radius / 5.;
    let (mut low, mut high) = (f64::INFINITY, f64::NEG_INFINITY);
    let mut accept = |x, z| {
        let Some(h) = height(x, z) else { return false };
        // At width 2048 the steepest raw coastline changes by < 0.12 m/m
        // (smoothstep noise slope <= 3 per axis, finest frequency 17/1024).
        // Start plateaus are dry. A 10 cm guard covers the 0.708 m distance
        // to the nearest sample, including slivers between perimeter probes.
        if !h.is_finite() || h <= 0.1 {
            return false;
        }
        low = low.min(h);
        high = high.max(h);
        high - low <= max_relief
    };
    if !accept(0., 0.) {
        return false;
    }
    // Include the extreme points of both axes and fail fast at the coast.
    for [dx, dz] in super::RING {
        let scale = radius / (dx * dx + dz * dz).sqrt();
        if !accept(dx * scale, dz * scale) {
            return false;
        }
    }
    // Project the boundary cells onto the circle. Projection cannot increase
    // distance to any point inside. The centre itself is never rounded.
    for i in -metres..metres {
        let x = f64::from(i) + 0.5;
        let dx = x.abs() - 0.5;
        for j in -metres..metres {
            let z = f64::from(j) + 0.5;
            let dz = z.abs() - 0.5;
            if dx * dx + dz * dz > radius.powi(2) {
                continue;
            }
            let scale = radius / (x * x + z * z).sqrt().max(radius);
            if !accept(x * scale, z * scale) {
                return false;
            }
        }
    }
    true
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::terrain::Kind;

    #[test]
    fn unrestricted_coordinates_but_only_on_continental_maps() {
        let plain = Terrain::new(Kind::Plains as u32, 8, 2, 42).unwrap();
        assert!(plain.arena([13.6347, -21.382]));
        assert!(plain.arena([-1012., 1012.]));
        assert!(!plain.arena([-1012.00001, 0.]));
        assert!(!plain.arena([0., 1012.00001]));
        assert!(!plain.arena([f64::NAN, 0.]));
        assert!(!plain.site([0., 0.], arena_radius()));
        let small = Terrain::new(Kind::Plains as u32, 7, 2, 42).unwrap();
        assert!(!small.arena([0., 0.]));
    }

    #[test]
    fn house_checks_unrounded_border_coast_and_interior_relief() {
        let plain = Terrain::new(Kind::Plains as u32, 8, 8, 42).unwrap();
        assert_eq!(housing_radius(), 4.);
        for object in [63, 64] {
            assert_eq!(housing_tag(object, 7), 0);
            assert_eq!(housing_edge(housing_tag(object, 8)), 6);
        }
        assert_eq!(housing_tag(54, 7), 2);
        assert_eq!(housing_tag(42, 8), 1);
        assert_eq!(housing_tag(36, 8), 0);
        assert!(plain.house([13.6347, -21.382]));
        assert!(plain.house([-1020., 1020.]));
        assert!(!plain.house([-1020.00001, 0.]));
        assert!(!plain.house([f64::NAN, 0.]));
        assert!(
            !Terrain::new(Kind::Plains as u32, 7, 2, 42)
                .unwrap()
                .house([0., 0.])
        );
        assert!(!foundation(HOUSE, |x, z| Some(
            if (x - 1.5).hypot(z + 0.5) < 0.1 {
                0.1
            } else {
                0.4
            }
        )));
        assert!(foundation(HOUSE, |x, _| Some(3. + x * 0.09)));
        assert!(!foundation(HOUSE, |x, _| Some(3. + x * 0.10001)));
    }

    #[test]
    fn barracks_foundation_and_walking_clearance_follow_the_six_metre_edge() {
        use crate::{ballistics::weapon_reach, navigation::clear, placement::site_overlaps};
        let plain = Terrain::new(Kind::Plains as u32, 8, 8, 42).unwrap();
        let r = barracks_radius();
        assert_eq!(r, 6.);
        assert!(plain.barracks([13.6347, -21.382]));
        assert!(plain.barracks([-1018., 1018.]));
        assert!(!plain.barracks([-1018.00001, 0.]));
        assert!(
            !Terrain::new(Kind::Plains as u32, 7, 2, 42)
                .unwrap()
                .barracks([0., 0.])
        );
        assert!(foundation(BARRACKS, |x, _| Some(3. + x * 0.09)));
        assert!(!foundation(BARRACKS, |x, _| Some(3. + x * 0.10001)));
        assert!(site_overlaps(10.249, 0., r, housing_radius(), false));
        assert!(!site_overlaps(10.25, 0., r, housing_radius(), false));
        assert_eq!(weapon_reach(3., r), 9.);
        let block = [[0., 0., r]];
        let start = [-10., 5.];
        let goal = [10., 5.];
        assert!(!clear(start, goal, &block, false));
        let path = plain.path(start, goal, false, &block).unwrap();
        assert!(!path.is_empty());
        let mut prev = start;
        for next in path.into_iter().rev().chain([goal]) {
            assert!(clear(prev, next, &block, false));
            prev = next;
        }
    }

    #[test]
    fn residential_spacing_walkers_and_combat_share_the_same_edge() {
        use crate::{ballistics::weapon_reach, navigation::clear, placement::site_overlaps};
        let r = housing_radius();
        assert!(site_overlaps(8.249, 0., r, r, false));
        assert!(!site_overlaps(8.25, 0., r, r, false));
        assert_eq!(weapon_reach(3., r), 7.);
        let block = [[0., 0., r]];
        let start = [-8., 2.];
        let goal = [8., 2.];
        assert!(!clear(start, goal, &block, false));
        let plain = Terrain::new(Kind::Plains as u32, 8, 8, 42).unwrap();
        let path = plain.path(start, goal, false, &block).unwrap();
        assert!(!path.is_empty());
        let mut prev = start;
        for next in path.into_iter().rev().chain([goal]) {
            assert!(clear(prev, next, &block, false));
            prev = next;
        }
    }

    #[test]
    fn coastal_centre_on_dry_land_is_not_enough() {
        let map = Terrain::new(Kind::Mediterranean as u32, 8, 2, 44).unwrap();
        let coast = (1..1024)
            .find(|&x| map.height(f64::from(x), 0.).unwrap() > 0.)
            .unwrap();
        let x = f64::from(coast + 8);
        assert!(map.site([x, 0.], 4.));
        assert!(!map.house([x - 6., 0.]));
        assert!(map.house([x + 32., 0.]));
        assert!(!map.barracks([x - 6., 0.]));
        assert!(map.barracks([x + 32., 0.]));
        assert!(!map.arena([x, 0.]));
        assert!(map.arena([x + 32., 0.]));
    }

    #[test]
    fn interior_hollows_slopes_and_water_between_spokes() {
        // A pool offset from the centre and a shoal near the rim can both
        // escape checks at the centre and the eight compass points.
        for (u, v) in [(5.25, 2.75), (11., 4.5)] {
            assert!(!foundation(ARENA, |x, z| Some(
                ((x - u).hypot(z - v) - 0.25) * 0.07
            )));
        }
        assert!(foundation(ARENA, |x, _| Some(3. + x * 0.09)));
        assert!(!foundation(ARENA, |x, _| Some(3. + x * 0.10001)));
        assert!(!foundation(ARENA, |x, z| Some(
            if (x - 4.).hypot(z + 3.) < 1. { 6. } else { 2. }
        )));
    }
}
