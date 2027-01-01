//! Global spherical spatial rules for #486:
//! - Free continuous placement of oriented buildings and great-circle roads
//!   across cube-face sector seams, poles, and the 180-degree dateline.
//! - Unified great-circle distance metric for collision, formations, vision,
//!   weapon ranges, ballistic projectiles, and AI target selection.
//! - Strict celestial-body separation: entities on another body are never
//!   visible, never collide, never lie in range, and are never targeted.
mod foundation;
use super::{
    Body, Pose, Vector, cross, dot,
    sector::Address,
    settlement::offset,
    surface::{Progress, Surface},
    unit,
};
use serde::{Deserialize, Serialize};
use std::f64::consts::TAU;

pub const VERSION: u32 = 1;

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub enum Footprint {
    Circle { radius: f64 },
    OrientedBox { half_width: f64, half_length: f64 },
}

impl Footprint {
    pub fn valid(self) -> bool {
        match self {
            Self::Circle { radius } => radius.is_finite() && radius > 0.0 && radius <= 128.0,
            Self::OrientedBox {
                half_width,
                half_length,
            } => {
                half_width.is_finite()
                    && half_length.is_finite()
                    && half_width > 0.0
                    && half_length > 0.0
                    && half_width <= 64.0
                    && half_length <= 128.0
            }
        }
    }

    pub fn bounding_radius(self) -> f64 {
        match self {
            Self::Circle { radius } => radius,
            Self::OrientedBox {
                half_width,
                half_length,
            } => libm::hypot(half_width, half_length),
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Structure {
    pub id: u32,
    pub pose: Pose,
    pub footprint: Footprint,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Road {
    pub id: u32,
    pub start: Pose,
    pub end: Pose,
    pub half_width: f64,
    pub length: f64,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum PlacementError {
    InvalidGeometry,
    WrongBody,
    Water,
    Slope,
    Occupied,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
pub enum Formation {
    Line,
    Wedge,
    Box,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Actor {
    pub id: u32,
    pub owner: u8,
    pub team: u8,
    pub pose: Pose,
    pub radius: f64,
    pub sight: f64,
    pub min_range: f64,
    pub max_range: f64,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Projectile {
    pub id: u32,
    pub owner: u8,
    pub target_id: u32,
    pub pose: Pose,
    pub target_up: Vector,
    pub speed_per_tick: f64,
    pub impact_radius: f64,
    pub damage: i32,
    pub remaining: f64,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum FlightStatus {
    InFlight,
    Hit { target_id: u32, damage: i32 },
    Expired,
}

/// Same-body great-circle surface distance in metres.
pub fn surface_distance(a: Pose, b: Pose) -> Option<f64> {
    a.distance(b)
}

/// Disc-vs-disc collision on the same celestial body.
pub fn discs_collide(a: Pose, radius_a: f64, b: Pose, radius_b: f64) -> bool {
    if !radius_a.is_finite() || !radius_b.is_finite() || radius_a < 0.0 || radius_b < 0.0 {
        return false;
    }
    a.distance(b).is_some_and(|d| d < radius_a + radius_b)
}

/// Disc-vs-structure collision in the structure's continuous local tangent frame.
/// Works identically across cube-face sector seams, poles, and the dateline.
pub fn disc_hits_structure(probe: Pose, probe_radius: f64, structure: Structure) -> bool {
    if !probe_radius.is_finite() || probe_radius < 0.0 || !structure.footprint.valid() {
        return false;
    }
    if probe.body() != structure.pose.body() {
        return false;
    }
    match structure.footprint {
        Footprint::Circle { radius } => discs_collide(probe, probe_radius, structure.pose, radius),
        Footprint::OrientedBox {
            half_width,
            half_length,
        } => {
            let max_reach = structure.footprint.bounding_radius() + probe_radius;
            let Some(dist) = structure.pose.distance(probe) else {
                return false;
            };
            if dist >= max_reach {
                return false;
            }
            let Some([lx, lz]) = Address::from(probe).local(structure.pose) else {
                return false;
            };
            let dx = (lx.abs() - half_width).max(0.0);
            let dz = (lz.abs() - half_length).max(0.0);
            libm::hypot(dx, dz) < probe_radius
        }
    }
}

/// Sample points along a structure's perimeter + centre so terrain, sector coverage,
/// and overlap checks preserve exact metric dimensions across sector boundaries.
pub fn structure_samples(pose: Pose, footprint: Footprint) -> Vec<Pose> {
    let mut pts = vec![pose];
    match footprint {
        Footprint::Circle { radius } => {
            let rings = if radius > 6.0 { 2 } else { 1 };
            for ring in 1..=rings {
                let r = radius * (f64::from(ring) / f64::from(rings));
                for i in 0..8 {
                    let a = f64::from(i) * TAU / 8.0;
                    pts.push(offset(pose, r * libm::cos(a), r * libm::sin(a)));
                }
            }
        }
        Footprint::OrientedBox {
            half_width,
            half_length,
        } => {
            let nx = (half_width.ceil() as i32).clamp(1, 8);
            let nz = (half_length.ceil() as i32).clamp(1, 16);
            for ix in -nx..=nx {
                for iz in -nz..=nz {
                    if ix == 0 && iz == 0 {
                        continue;
                    }
                    let u = half_width * (f64::from(ix) / f64::from(nx));
                    let v = half_length * (f64::from(iz) / f64::from(nz));
                    pts.push(offset(pose, u, v));
                }
            }
        }
    }
    pts
}

/// Shortest great-circle distance from `probe` to a spherical road arc.
pub fn distance_to_road(probe: Pose, road: Road) -> Option<f64> {
    if probe.body() != road.start.body() || road.start.body() != road.end.body() {
        return None;
    }
    let length = road.start.distance(road.end)?;
    let mut best = probe.distance(road.start)?.min(probe.distance(road.end)?);
    let origin = road.start.up();
    let forward = unit(cross(cross(origin, road.end.up()), origin)).unwrap_or(road.start.forward());
    // Maximize the dot product along the minor arc. If the perpendicular
    // projection is outside the segment, the closest point is an endpoint.
    let along =
        libm::atan2(dot(probe.up(), forward), dot(probe.up(), origin)) * road.start.body().radius();
    if along > 0. && along < length {
        best = best.min(probe.distance(road.start.approach(road.end, along)?)?);
    }
    Some(best)
}

// Both construction orders use this test. Only the road centreline inside
// the bounding cap can intersect the footprint.
fn road_hits_structure(road: Road, structure: Structure) -> bool {
    let Some(distance) = distance_to_road(structure.pose, road) else {
        return false;
    };
    if distance >= road.half_width + structure.footprint.bounding_radius() {
        return false;
    }
    if matches!(structure.footprint, Footprint::Circle { .. }) {
        return true;
    }
    let Some(length) = road.start.distance(road.end) else {
        return false;
    };
    // In the local azimuthal chart the transverse scale is theta/sin(theta).
    // For a possible hit inside a hemisphere this is at most pi/2. Reject
    // unsupported oversized boxes conservatively on very small bodies.
    let radius = road.start.body().radius();
    let cap = structure.footprint.bounding_radius() + road.half_width;
    let mut segments = vec![(0., length)];
    while let Some((a, b)) = segments.pop() {
        let mid = (a + b) * 0.5;
        let half = (b - a) * 0.5;
        let Some(p) = road.start.approach(road.end, mid) else {
            return true;
        };
        if p.distance(structure.pose).is_some_and(|d| d >= cap + half) {
            continue;
        }
        if disc_hits_structure(p, road.half_width, structure) {
            return true;
        }
        if cap + 2. * half <= radius * std::f64::consts::FRAC_PI_2
            && !disc_hits_structure(
                p,
                road.half_width + half * std::f64::consts::FRAC_PI_2,
                structure,
            )
        {
            continue;
        }
        // Keep unresolved contacts within a millimetre on the occupied side.
        if half <= 0.0005 {
            return true;
        }
        segments.push((a, mid));
        segments.push((mid, b));
    }
    false
}

/// Distinct cube-face sectors spanned by a structure's continuous footprint.
pub fn structure_sectors(structure: Structure) -> Vec<[u32; 3]> {
    let mut sectors = Vec::new();
    for p in structure_samples(structure.pose, structure.footprint) {
        let s = Address::from(p).sector();
        if !sectors.contains(&s) {
            sectors.push(s);
        }
    }
    sectors
}

/// Distinct cube-face sectors spanned by a spherical road.
pub fn road_sectors(road: Road) -> Vec<[u32; 3]> {
    let mut sectors = Vec::new();
    let steps = (road.length / 1.0).ceil().clamp(1.0, 2048.0) as usize;
    for i in 0..=steps {
        let t = (i as f64) / (steps as f64);
        if let Some(p) = road.start.approach(road.end, road.length * t) {
            let s = Address::from(p).sector();
            if !sectors.contains(&s) {
                sectors.push(s);
            }
        }
    }
    sectors
}

/// Shared by free placement and the active and reserved sites in System.
pub(super) fn foundations_overlap(candidate: Structure, other: Structure) -> bool {
    const GAP: f64 = 0.25;
    if candidate.pose.body() != other.pose.body() {
        return false;
    }
    match (candidate.footprint, other.footprint) {
        (Footprint::Circle { radius }, _) => {
            disc_hits_structure(candidate.pose, radius + GAP, other)
        }
        (_, Footprint::Circle { radius }) => {
            disc_hits_structure(other.pose, radius + GAP, candidate)
        }
        _ => foundation::boxes_overlap(candidate, other, GAP),
    }
}

/// Continuous free-placement validation for an oriented building or circle anywhere on `body`,
/// including across sector boundaries, cube edges, poles, and the 180-degree dateline.
pub fn validate_structure(
    body: Body,
    surface: Option<Surface>,
    pose: Pose,
    footprint: Footprint,
    existing_structures: &[Structure],
    existing_roads: &[Road],
    max_slope_ratio: f64,
) -> Result<(), PlacementError> {
    if pose.body() != body || surface.is_some_and(|s| s.body() != body) {
        return Err(PlacementError::WrongBody);
    }
    if !footprint.valid() || !max_slope_ratio.is_finite() || max_slope_ratio <= 0.0 {
        return Err(PlacementError::InvalidGeometry);
    }
    if let Some(surf) = surface {
        let samples = structure_samples(pose, footprint);
        let mut lo = f64::INFINITY;
        let mut hi = f64::NEG_INFINITY;
        for &p in &samples {
            let h = surf.height(p.up()).ok_or(PlacementError::InvalidGeometry)?;
            if h <= 0.0 {
                return Err(PlacementError::Water);
            }
            lo = lo.min(h);
            hi = hi.max(h);
        }
        let max_relief = footprint.bounding_radius() * 2.0 * max_slope_ratio;
        if hi - lo > max_relief {
            return Err(PlacementError::Slope);
        }
    }

    let candidate = Structure {
        id: 0,
        pose,
        footprint,
    };
    if existing_structures
        .iter()
        .any(|&other| foundations_overlap(candidate, other))
    {
        return Err(PlacementError::Occupied);
    }
    if existing_roads
        .iter()
        .any(|&road| road_hits_structure(road, candidate))
    {
        return Err(PlacementError::Occupied);
    }
    Ok(())
}

/// Continuous great-circle road placement across cube-face sectors, poles, and dateline.
pub fn validate_road(
    body: Body,
    surface: Option<Surface>,
    start: Pose,
    end: Pose,
    half_width: f64,
    existing_structures: &[Structure],
) -> Result<Road, PlacementError> {
    if start.body() != body || end.body() != body || surface.is_some_and(|s| s.body() != body) {
        return Err(PlacementError::WrongBody);
    }
    if !half_width.is_finite() || half_width < 0.5 || half_width > 12.0 {
        return Err(PlacementError::InvalidGeometry);
    }
    let length = start.distance(end).ok_or(PlacementError::InvalidGeometry)?;
    if length < 1.0 || length > 256.0 {
        return Err(PlacementError::InvalidGeometry);
    }

    // Align the start pose along the shortest great circle toward `end`.
    let axis = cross(start.up(), end.up());
    let course = match unit(axis) {
        Some(normal) => body
            .pose(start.up(), cross(normal, start.up()))
            .ok_or(PlacementError::InvalidGeometry)?,
        None => start,
    };

    if let Some(surf) = surface {
        if surf
            .height(course.up())
            .ok_or(PlacementError::InvalidGeometry)?
            <= 0.0
        {
            return Err(PlacementError::Water);
        }
        let Some(walk) = surf.walk_disc(course, length, half_width) else {
            return Err(PlacementError::Water);
        };
        if walk.progress != Progress::Complete {
            return Err(PlacementError::Water);
        }
    }

    let road = Road {
        id: 0,
        start: course,
        end,
        half_width,
        length,
    };
    if existing_structures
        .iter()
        .any(|&structure| road_hits_structure(road, structure))
    {
        return Err(PlacementError::Occupied);
    }
    Ok(road)
}

/// Spherical formation slots around `leader` using parallel transport so spacing
/// and facing remain coherent across North/South poles and the dateline.
pub fn formation_slots(
    leader: Pose,
    formation: Formation,
    count: usize,
    spacing: f64,
) -> Option<Vec<Pose>> {
    if count == 0 || !spacing.is_finite() || spacing <= 0.0 || spacing > 32.0 {
        return None;
    }
    let mut slots = Vec::with_capacity(count);
    let cols = match formation {
        Formation::Line => count,
        Formation::Wedge => 1,
        Formation::Box => (count as f64).sqrt().ceil() as usize,
    };
    for i in 0..count {
        let (x, z) = match formation {
            Formation::Line => {
                let mid = (count as f64 - 1.0) * 0.5;
                (((i as f64) - mid) * spacing, 0.0)
            }
            Formation::Wedge => {
                if i == 0 {
                    (0.0, 0.0)
                } else {
                    let rank = i.div_ceil(2) as f64;
                    let side = if i % 2 == 1 { -1.0 } else { 1.0 };
                    (side * rank * spacing, -rank * spacing)
                }
            }
            Formation::Box => {
                let row = i / cols;
                let col = i % cols;
                let row_count = count.saturating_sub(row * cols).min(cols);
                let mid = (row_count as f64 - 1.0) * 0.5;
                (((col as f64) - mid) * spacing, -(row as f64) * spacing)
            }
        };
        slots.push(offset(leader, x, z));
    }
    Some(slots)
}

/// Unified spherical vision check (strictly same celestial body).
pub fn can_see(observer: Actor, target: Actor) -> bool {
    if !observer.sight.is_finite() || observer.sight < 0.0 {
        return false;
    }
    surface_distance(observer.pose, target.pose)
        .is_some_and(|d| d <= observer.sight + target.radius.max(0.0))
}

/// Unified spherical weapon range check (strictly same celestial body).
pub fn in_weapon_range(attacker: Actor, target: Actor) -> bool {
    if !attacker.min_range.is_finite()
        || !attacker.max_range.is_finite()
        || attacker.min_range < 0.0
        || attacker.max_range < attacker.min_range
    {
        return false;
    }
    surface_distance(attacker.pose, target.pose).is_some_and(|d| {
        let edge = (d - target.radius.max(0.0)).max(0.0);
        edge >= attacker.min_range && edge <= attacker.max_range
    })
}

/// Unified AI target selection using the exact same spherical vision & surface
/// distance metric across poles, cube edges, and the 180-degree dateline.
/// Hostiles on another celestial body are never selected.
pub fn ai_select_target(actor: Actor, candidates: &[Actor], scan_limit: f64) -> Option<u32> {
    if !scan_limit.is_finite() || scan_limit <= 0.0 {
        return None;
    }
    candidates
        .iter()
        .filter(|c| c.id != actor.id && c.team != actor.team && can_see(actor, **c))
        .filter_map(|c| {
            let d = surface_distance(actor.pose, c.pose)?;
            (d <= scan_limit).then_some((d, c.id))
        })
        .min_by(|a, b| a.0.total_cmp(&b.0).then_with(|| a.1.cmp(&b.1)))
        .map(|(_, id)| id)
}

impl Projectile {
    pub fn launch(
        id: u32,
        attacker: Actor,
        target: Actor,
        speed_per_tick: f64,
        impact_radius: f64,
        damage: i32,
    ) -> Option<Self> {
        if attacker.team == target.team
            || !in_weapon_range(attacker, target)
            || !speed_per_tick.is_finite()
            || speed_per_tick <= 0.0
            || !impact_radius.is_finite()
            || impact_radius < 0.0
            || damage <= 0
        {
            return None;
        }
        let dist = surface_distance(attacker.pose, target.pose)?;
        Some(Self {
            id,
            owner: attacker.owner,
            target_id: target.id,
            pose: attacker.pose,
            target_up: target.pose.up(),
            speed_per_tick,
            impact_radius,
            damage,
            remaining: dist,
        })
    }

    pub fn step(&mut self, target: Option<Actor>) -> FlightStatus {
        let body = self.pose.body();
        let ref_v = if self.target_up[1].abs() < 0.9 {
            [0., 1., 0.]
        } else {
            [1., 0., 0.]
        };
        let Some(dest) = body.pose(self.target_up, ref_v) else {
            return FlightStatus::Expired;
        };
        let Some(next) = self.pose.approach(dest, self.speed_per_tick) else {
            return FlightStatus::Expired;
        };
        self.pose = next;
        self.remaining = next.distance(dest).unwrap_or(0.0);
        if self.remaining <= 1e-6 {
            if let Some(t) = target
                && t.id == self.target_id
                && surface_distance(self.pose, t.pose)
                    .is_some_and(|d| d <= self.impact_radius + t.radius.max(0.0))
            {
                return FlightStatus::Hit {
                    target_id: t.id,
                    damage: self.damage,
                };
            }
            return FlightStatus::Expired;
        }
        FlightStatus::InFlight
    }
}

/// Deterministic native/WASM parity audit for #486 across a body radius and seed.
/// Returns 8 u32 words:
/// `[0]` road sectors crossed across the North Pole (`>= 2`)
/// `[1]` oriented building sectors crossed across a cube-face seam (`>= 2`)
/// `[2]` formation slots placed across the South Pole (expected `9`)
/// `[3]` AI target ID chosen across the 180-degree dateline (expected `201`)
/// `[4]` projectile hit ticks across the dateline (expected `4`)
/// `[5]` cross-body rejection bitmask (expected `0b1111 = 15`)
/// `[6..8]` FNV-1a checksum of all continuous poses & distances (lo, hi)
pub fn run_audit(radius: f64, seed: u32) -> Option<[u32; 8]> {
    let body = Body::new(0, radius)?;
    let moon = Body::new(1, 384.0)?;
    let _surface = Surface::new(body, seed);

    // 1. Continuous road crossing the North Pole across multiple cube-face sectors.
    let north_pole = body.pose([0., 1., 0.], [1., 0., 0.])?;
    let road_start = north_pole.advance(-20.0)?;
    let road_end = north_pole.advance(20.0)?;
    let road = validate_road(body, None, road_start, road_end, 2.5, &[]).ok()?;
    let road_sector_count = road_sectors(road).len() as u32;

    // 2. Oriented building straddling a cube-face edge (+X / +Y seam) without overlapping the road.
    let edge_pose = body.pose([1., 1., 0.], [0., 0., 1.])?.turn(0.37)?;
    let footprint = Footprint::OrientedBox {
        half_width: 4.5,
        half_length: 12.0,
    };
    validate_structure(body, None, edge_pose, footprint, &[], &[road], 0.25).ok()?;
    let building = Structure {
        id: 10,
        pose: edge_pose,
        footprint,
    };
    let building_sector_count = structure_sectors(building).len() as u32;

    // Verify overlapping placement on the same body fails, while identical coordinates on Moon succeed.
    // These long foundations intersect between the old terrain samples.
    let hall = Footprint::OrientedBox {
        half_width: 1.,
        half_length: 50.,
    };
    let first = Structure {
        id: 11,
        pose: north_pole.advance(-1.5625)?,
        footprint: hall,
    };
    let crossing = north_pole
        .turn(std::f64::consts::FRAC_PI_2)?
        .advance(-1.5625)?;
    let overlap_rejected = validate_structure(body, None, crossing, hall, &[first], &[], 0.25)
        == Err(PlacementError::Occupied)
        && validate_structure(body, None, edge_pose, footprint, &[building], &[road], 0.25)
            == Err(PlacementError::Occupied);
    let moon_edge = moon.pose([1., 1., 0.], [0., 0., 1.])?.turn(0.37)?;
    let moon_isolated =
        validate_structure(moon, None, moon_edge, footprint, &[building], &[road], 0.25).is_ok();

    // 3. Wedge formation crossing the South Pole keeps spacing and heading.
    let south_pole = body.pose([0., -1., 0.], [0., 0., 1.])?;
    let slots = formation_slots(south_pole, Formation::Wedge, 9, 2.5)?;

    // 4. Dateline (x = -1, z near 0) combat, AI targeting, and great-circle projectile flight.
    let seam = body.pose([-1., 0., 0.], [0., 0., 1.])?;
    let archer = Actor {
        id: 100,
        owner: 0,
        team: 0,
        pose: seam.advance(-7.0)?,
        radius: 0.35,
        sight: 30.0,
        min_range: 1.0,
        max_range: 20.0,
    };
    let near_across_seam = Actor {
        id: 201,
        owner: 1,
        team: 1,
        pose: seam.advance(7.0)?, // 14 m across dateline!
        radius: 0.35,
        sight: 18.0,
        min_range: 0.0,
        max_range: 5.0,
    };
    let farther_same_side = Actor {
        id: 202,
        owner: 1,
        team: 1,
        pose: seam.advance(-25.0)?, // 18 m on same side
        radius: 0.35,
        sight: 18.0,
        min_range: 0.0,
        max_range: 5.0,
    };
    let moon_ghost = Actor {
        id: 203,
        owner: 1,
        team: 1,
        pose: moon.pose(archer.pose.up(), archer.pose.forward())?,
        radius: 0.35,
        sight: 100.0,
        min_range: 0.0,
        max_range: 100.0,
    };

    let chosen_target = ai_select_target(
        archer,
        &[farther_same_side, moon_ghost, near_across_seam],
        30.0,
    )?;

    let mut shot = Projectile::launch(1, archer, near_across_seam, 4.0, 0.5, 25)?;
    let mut hit_ticks = 0u32;
    let mut hit_ok = false;
    for t in 1..=10 {
        match shot.step(Some(near_across_seam)) {
            FlightStatus::InFlight => {}
            FlightStatus::Hit { target_id, damage } => {
                hit_ticks = t;
                hit_ok = target_id == 201 && damage == 25;
                break;
            }
            FlightStatus::Expired => break,
        }
    }

    let cross_body_rejected = !can_see(archer, moon_ghost)
        && !in_weapon_range(archer, moon_ghost)
        && !discs_collide(archer.pose, 10.0, moon_ghost.pose, 10.0)
        && Projectile::launch(2, archer, moon_ghost, 4.0, 0.5, 25).is_none();

    let flags = u32::from(overlap_rejected)
        | (u32::from(moon_isolated) << 1)
        | (u32::from(hit_ok) << 2)
        | (u32::from(cross_body_rejected) << 3);

    // Hash continuous geometric results to catch any native/WASM floating-point drift.
    let mut h: u64 = 0xcbf29ce484222325;
    let mut mix = |v: f64| {
        let bits = if v == 0.0 {
            0.0_f64.to_bits()
        } else {
            v.to_bits()
        };
        for b in bits.to_le_bytes() {
            h ^= u64::from(b);
            h = h.wrapping_mul(0x100000001b3);
        }
    };
    mix(road.length);
    for p in &slots {
        for c in p.up().into_iter().chain(p.forward()) {
            mix(c);
        }
    }
    for c in shot.pose.up().into_iter().chain(shot.pose.forward()) {
        mix(c);
    }

    Some([
        road_sector_count,
        building_sector_count,
        slots.len() as u32,
        chosen_target,
        hit_ticks,
        flags,
        h as u32,
        (h >> 32) as u32,
    ])
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::Cell;
    thread_local! {
        static FIELD_AUDIT: Cell<[u32; 8]> = const { Cell::new([0; 8]) };
    }

    // SAFETY: Unique kernel export. Copy 8 u32 words before the next call.
    #[unsafe(no_mangle)]
    pub extern "C" fn globe_field_audit(radius: f64, seed: u32) -> *const u32 {
        let Some(words) = run_audit(radius, seed) else {
            return std::ptr::null();
        };
        FIELD_AUDIT.with(|buf| {
            buf.set(words);
            buf.as_ptr().cast()
        })
    }
}
