//! Atlas-only proposals on an untouched map. Never constrain player orders.
use super::Terrain;
use crate::{Kind, navigation::Point, placement::site_overlaps};

impl Terrain {
    /// Return a dock, boat exit and fishery reachable from the first citizen.
    /// Search along the bearing to each shoal, then on parallel approaches
    /// on either side if a resource is in the way.
    pub fn harbor(&self, seat: usize) -> Option<[Point; 3]> {
        self.camp_harbor(seat, false)
    }

    pub(super) fn camp_harbor(&self, seat: usize, large: bool) -> Option<[Point; 3]> {
        self.starts.get(seat)?;
        let large = large && self.width == 2048.;
        if matches!(self.kind, super::Kind::Highlands | super::Kind::Plains) {
            return None;
        }
        let rows = self.camp_rows(large);
        let (rows, _) = rows.as_chunks::<3>();
        let [_, x, z] = rows[seat * 24];
        let worker = rows
            .iter()
            .skip(seat * 24)
            .take(24)
            .find(|row| row[0] == Kind::Villager as u32 as f64)?;
        let worker = [worker[1], worker[2]];
        let mut fish = Vec::new();
        let mut blocks = Vec::new();
        let mut occupied = Vec::new();
        for row in rows {
            let (id, a, b) = (row[0] as u32, row[1], row[2]);
            let radius = if id == Kind::Town as u32 {
                if large { super::barracks_radius() } else { 3. }
            } else if id == Kind::Barracks as u32 {
                if large { super::barracks_radius() } else { 2. }
            } else {
                0.8
            };
            if id == Kind::Fish as u32 {
                fish.push([a, b]);
            }
            if radius >= 2. {
                blocks.push([a, b, radius]);
            }
            occupied.push([a, b, radius]);
        }
        let distance = |[a, b]: Point| (a - x).hypot(b - z);
        fish.sort_by(|a, b| distance(*a).total_cmp(&distance(*b)));
        let mut fallback = None;
        let mut motor = None;
        let mut proposals = 0;
        for target in fish {
            let length = distance(target);
            let (u, v) = ((target[0] - x) / length, (target[1] - z) / length);
            for offset in [0., 3.5, -3.5, 6., -6., 9., -9.] {
                // Start on the fish side. Stay outside the town footprint.
                for i in 0..(2. * length) as usize {
                    let d = length - i as f64 * 0.5;
                    if d < 5. {
                        break;
                    }
                    let dock = [x + u * d - v * offset, z + v * d + u * offset];
                    let Some(exit) = self.landing(dock) else {
                        continue;
                    };
                    // The atlas prints centimetres. A displayed point can land
                    // on the wrong side of a shore or an occupied footprint.
                    // Keep the exact suggestion and all player orders unsnapped.
                    let displayed = dock.map(|v| (v * 100.).round() / 100.);
                    if self.landing(displayed).is_none()
                        || occupied.iter().any(|&[a, b, r]| {
                            [dock, displayed]
                                .iter()
                                .any(|p| site_overlaps(p[0] - a, p[1] - b, 2., r, false))
                        })
                    {
                        continue;
                    }
                    if self.path(worker, dock, false, &blocks).is_some()
                        && self.path(exit, target, true, &[]).is_some()
                    {
                        // Prefer a dock that stays useful after motorisation.
                        // Keep the first small-boat option on cramped maps.
                        let plan = [dock, exit, target];
                        fallback.get_or_insert(plan);
                        let mut piers = Vec::with_capacity(7);
                        self.pier_obstacles(dock, &mut piers);
                        if let Some(berth) = self.berth_among(dock, &piers)
                            && let Some(school) = self.school_among(target, &piers)
                            && self.motor_route(exit, berth, &piers).is_some()
                            && self.motor_route(berth, school, &piers).is_some()
                            && self.motor_route(school, berth, &piers).is_some()
                        {
                            motor.get_or_insert(plan);
                            piers.clear();
                            self.ship_obstacles(dock, &mut piers, true);
                            if self.ferry_berth(dock, &piers).is_some() {
                                return Some(plan);
                            }
                        }
                        proposals += 1;
                        if proposals == 16 {
                            return motor.or(fallback);
                        }
                    }
                }
            }
        }
        motor.or(fallback)
    }
}
