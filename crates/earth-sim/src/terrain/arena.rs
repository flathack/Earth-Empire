//! Continental arena foundations use their own test. Keep the eight-point
//! sampler and its radius limit unchanged for existing maps and replays.
use super::Terrain;

const RADIUS: i32 = 12;
const MAX_RELIEF: f64 = 2.4;

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn arena_radius() -> f64 {
    f64::from(RADIUS)
}

impl Terrain {
    pub fn arena(&self, [x, z]: [f64; 2]) -> bool {
        let limit = self.width / 2. - arena_radius();
        self.width == 2048.
            && x.abs() <= limit
            && z.abs() <= limit
            && foundation(|dx, dz| self.height(x + dx, z + dz))
    }
}

fn foundation(height: impl Fn(f64, f64) -> Option<f64>) -> bool {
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
        high - low <= MAX_RELIEF
    };
    if !accept(0., 0.) {
        return false;
    }
    // Include the extreme points of both axes and fail fast at the coast.
    for [dx, dz] in super::RING {
        let scale = arena_radius() / (dx * dx + dz * dz).sqrt();
        if !accept(dx * scale, dz * scale) {
            return false;
        }
    }
    // Project the boundary cells onto the circle. Projection cannot increase
    // distance to any point inside. The centre itself is never rounded.
    for i in -RADIUS..RADIUS {
        let x = f64::from(i) + 0.5;
        let dx = x.abs() - 0.5;
        for j in -RADIUS..RADIUS {
            let z = f64::from(j) + 0.5;
            let dz = z.abs() - 0.5;
            if dx * dx + dz * dz > arena_radius().powi(2) {
                continue;
            }
            let scale = arena_radius() / (x * x + z * z).sqrt().max(arena_radius());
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
    fn coastal_centre_on_dry_land_is_not_enough() {
        let map = Terrain::new(Kind::Mediterranean as u32, 8, 2, 44).unwrap();
        let coast = (1..1024)
            .find(|&x| map.height(f64::from(x), 0.).unwrap() > 0.)
            .unwrap();
        let x = f64::from(coast + 8);
        assert!(map.site([x, 0.], 4.));
        assert!(!map.arena([x, 0.]));
        assert!(map.arena([x + 32., 0.]));
    }

    #[test]
    fn interior_hollows_slopes_and_water_between_spokes() {
        // A pool offset from the centre and a shoal near the rim can both
        // escape checks at the centre and the eight compass points.
        for (u, v) in [(5.25, 2.75), (11., 4.5)] {
            assert!(!foundation(|x, z| Some(
                ((x - u).hypot(z - v) - 0.25) * 0.07
            )));
        }
        assert!(foundation(|x, _| Some(3. + x * 0.09)));
        assert!(!foundation(|x, _| Some(3. + x * 0.10001)));
        assert!(!foundation(|x, z| Some(if (x - 4.).hypot(z + 3.) < 1. {
            6.
        } else {
            2.
        })));
    }
}
