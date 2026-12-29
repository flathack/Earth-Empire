//! Continuous orbital sector geometry: two planets, an inland water lake, and
//! surrounding outer space. All positions use continuous metres (no grid snap).
use crate::navigation::Point;

pub const HALF_X: f64 = 80.0;
pub const HALF_Z: f64 = 60.0;
pub const PLANET_RADIUS: f64 = 24.0;
pub const PLANETS: [Point; 2] = [[-40.0, 0.0], [40.0, 0.0]];
pub const LAKE_CENTER: Point = [-48.0, 0.0];
pub const LAKE_RADIUS: f64 = 6.0;
pub const SPACE_DOCK_RADIUS: f64 = 2.5;
pub const BORDER_TOLERANCE: f64 = 1.25;
pub const TRANSFER_RANGE: f64 = 6.0;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Domain {
    Land,
    Water,
    Space,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Board;

pub fn finite(p: Point) -> bool {
    p[0].is_finite() && p[1].is_finite()
}

pub fn dist_sq(a: Point, b: Point) -> f64 {
    let dx = a[0] - b[0];
    let dz = a[1] - b[1];
    dx * dx + dz * dz
}

pub fn near(a: Point, b: Point, radius: f64) -> bool {
    finite(a)
        && finite(b)
        && radius.is_finite()
        && radius >= 0.0
        && dist_sq(a, b) <= radius * radius
}

fn perimeter(center: Point, radius: f64) -> [Point; 8] {
    const D: f64 = std::f64::consts::FRAC_1_SQRT_2;
    [
        [center[0] + radius, center[1]],
        [center[0] + radius * D, center[1] + radius * D],
        [center[0], center[1] + radius],
        [center[0] - radius * D, center[1] + radius * D],
        [center[0] - radius, center[1]],
        [center[0] - radius * D, center[1] - radius * D],
        [center[0], center[1] - radius],
        [center[0] + radius * D, center[1] - radius * D],
    ]
}

impl Board {
    pub fn in_bounds(p: Point) -> bool {
        finite(p) && p[0].abs() <= HALF_X && p[1].abs() <= HALF_Z
    }

    pub fn domain(p: Point) -> Option<Domain> {
        if !Self::in_bounds(p) {
            return None;
        }
        if dist_sq(p, LAKE_CENTER) <= LAKE_RADIUS * LAKE_RADIUS {
            return Some(Domain::Water);
        }
        if PLANETS
            .iter()
            .any(|&center| dist_sq(p, center) <= PLANET_RADIUS * PLANET_RADIUS)
        {
            return Some(Domain::Land);
        }
        Some(Domain::Space)
    }

    pub fn planet(p: Point) -> Option<u8> {
        if Self::domain(p) != Some(Domain::Land) {
            return None;
        }
        PLANETS
            .iter()
            .position(|&center| dist_sq(p, center) <= PLANET_RADIUS * PLANET_RADIUS)
            .map(|idx| idx as u8)
    }

    pub fn nearest_planet(p: Point) -> Point {
        if dist_sq(p, PLANETS[0]) <= dist_sq(p, PLANETS[1]) {
            PLANETS[0]
        } else {
            PLANETS[1]
        }
    }

    /// Free continuous placement on a single domain without grid snapping.
    pub fn fits_domain(center: Point, radius: f64, required: Domain) -> bool {
        if Self::domain(center) != Some(required) {
            return false;
        }
        if radius <= 0.0 {
            return true;
        }
        perimeter(center, radius)
            .into_iter()
            .all(|pt| Self::domain(pt) == Some(required))
    }

    /// A Space Dock is permitted strictly on a Land-Space planetary border,
    /// never deep inland, never in open space, and never on a Land-Water shore.
    pub fn can_place_space_dock(center: Point) -> bool {
        if !Self::in_bounds(center)
            || center[0].abs() > HALF_X - 5.0
            || center[1].abs() > HALF_Z - 5.0
        {
            return false;
        }
        let planet = Self::nearest_planet(center);
        let dx = center[0] - planet[0];
        let dz = center[1] - planet[1];
        let d = dx.hypot(dz);
        if d < 1.0 || (d - PLANET_RADIUS).abs() > BORDER_TOLERANCE {
            return false;
        }
        let (mut land, mut space) = (0usize, 0usize);
        for pt in perimeter(center, SPACE_DOCK_RADIUS) {
            match Self::domain(pt) {
                Some(Domain::Land) => land += 1,
                Some(Domain::Space) => space += 1,
                Some(Domain::Water) | None => return false,
            }
        }
        if land < 2 || space < 2 {
            return false;
        }
        let ux = dx / d;
        let uz = dz / d;
        let launch = [center[0] + ux * 4.5, center[1] + uz * 4.5];
        let anchor = [center[0] - ux * 3.5, center[1] - uz * 3.5];
        Self::domain(launch) == Some(Domain::Space) && Self::domain(anchor) == Some(Domain::Land)
    }

    /// Orbital launch point in Space immediately outside a valid Space Dock.
    pub fn space_dock_launch(center: Point) -> Option<Point> {
        if !Self::can_place_space_dock(center) {
            return None;
        }
        let planet = Self::nearest_planet(center);
        let dx = center[0] - planet[0];
        let dz = center[1] - planet[1];
        let d = dx.hypot(dz);
        Some([center[0] + (dx / d) * 4.5, center[1] + (dz / d) * 4.5])
    }

    /// Ground-space embarkation/disembarkation requires a ship in Space and a
    /// target point on Land within transfer range of the planetary border.
    pub fn space_transfer_allowed(ship: Point, land: Point) -> bool {
        Self::domain(ship) == Some(Domain::Space)
            && Self::domain(land) == Some(Domain::Land)
            && near(ship, land, TRANSFER_RANGE)
    }
}
