//! Automatic worker orders use the same validated arcs as explicit moves.
//! A failed replacement leaves the old job, path and cargo untouched.
use super::{
    Body, CommandError, EntityKind, EntityOrder, GATHER_RANGE, Surface, System, Vector,
    default_tangent,
};

use crate::globe::{
    Pose,
    district::logging::{building_clear, land_route},
    dot,
};
impl System {
    pub fn continuous_harvest(mut self) -> Self {
        if self.tick == 0 && self.version >= 2 && self.shared_economy && self.limited_workplaces {
            self.continuous_gather = true
        }
        self
    }

    pub(super) fn route(
        &self,
        index: usize,
        target: Vector,
        reach: f64,
    ) -> Result<(Vector, Vec<Vector>), CommandError> {
        let e = &self.entities[index];
        let body = self.body(e.body_id).ok_or(CommandError::UnknownBody)?;
        let start = e.pose(body).ok_or(CommandError::InvalidUnit)?;
        let mut dest = body
            .pose(target, default_tangent(target))
            .ok_or(CommandError::InvalidTarget)?;
        let mut obstacles = Vec::new();
        let mut margin = 0.;
        let mut redirect = false;
        if self.navigation >= Some(4) {
            margin = (reach - 0.01).max(0.);
            let team = self.players[usize::from(e.owner.ok_or(CommandError::NotOwned)?)].team;
            for site in self.entities.iter().filter(|s| {
                s.body_id == e.body_id
                    && s.hp > 0
                    && s.kind.is_building()
                    && s.kind != EntityKind::Farm
            }) {
                let centre = site.pose(body).ok_or(CommandError::InvalidTarget)?;
                let allied = |owner: Option<u8>| {
                    owner.is_some_and(|id| self.players[usize::from(id)].team == team)
                };
                if !allied(site.owner)
                    && !self.entities.iter().any(|o| {
                        o.body_id == e.body_id
                            && o.hp > 0
                            && allied(o.owner)
                            && o.pose(body)
                                .and_then(|p| p.distance(centre))
                                .is_some_and(|d| d <= o.kind.sight())
                    })
                {
                    continue;
                }
                let clearance = site.kind.footprint() + e.kind.footprint();
                let limit = libm::cos(clearance / body.radius());
                obstacles.push((site.up, limit));
                // Clicking inside a known building means walking up to its edge.
                if reach == 0. && dot(dest.up(), site.up) >= limit {
                    dest = centre;
                    margin = clearance + 0.02;
                    redirect = true;
                }
            }
        }
        let (end, path) = land_route(
            Surface::with_landscape(body, self.seed, self.landscape),
            start,
            dest,
            obstacles,
            margin,
        )
        .ok_or(CommandError::BlockedSite)?;
        Ok((if redirect { end } else { target }, path))
    }

    fn step_blocked(&self, index: usize, next: Pose) -> bool {
        let e = &self.entities[index];
        let body = next.body();
        let Some(start) = e.pose(body) else {
            return true;
        };
        let course = body.pose(start.up(), next.up()).unwrap_or(start);
        let distance = start.distance(next).unwrap_or(0.);
        // All structures within one step plus the largest footprint are
        // inside this unit's own sight. Distant hidden contacts stay private.
        let near = libm::cos(e.kind.sight() / body.radius());
        self.entities.iter().any(|s| {
            s.body_id == e.body_id
                && s.hp > 0
                && s.kind.is_building()
                && s.kind != EntityKind::Farm
                && dot(start.up(), s.up) >= near
                && !building_clear(
                    course,
                    distance,
                    s.up,
                    libm::cos((s.kind.footprint() + e.kind.footprint()) / body.radius()),
                )
        })
    }

    pub(super) fn route_within_range(
        &self,
        index: usize,
        target: Vector,
        reach: f64,
    ) -> Result<Vec<Vector>, CommandError> {
        if self.navigation < Some(2) {
            return Ok(vec![]);
        }
        let e = &self.entities[index];
        let body = self.body(e.body_id).ok_or(CommandError::UnknownBody)?;
        let point = body
            .pose(target, default_tangent(target))
            .ok_or(CommandError::InvalidTarget)?;
        if e.pose(body)
            .and_then(|p| p.distance(point))
            .is_some_and(|d| d <= reach)
        {
            return Ok(vec![]);
        }
        self.route(index, target, reach).map(|(_, path)| path)
    }

    // A worker returning a load still occupies a place until reassigned.
    // Reissuing the same order must not count the selected workers twice.
    fn workplace_open(&self, player: u8, ids: &[u32], site: &super::Entity) -> bool {
        if !self.limited_workplaces || site.kind == EntityKind::Tree {
            return true;
        }
        let assigned = self
            .entities
            .iter()
            .filter(|e| {
                e.hp > 0
                    && !ids.contains(&e.id)
                    && match e.order {
                        EntityOrder::Gather { resource_id, .. } => resource_id == site.id,
                        EntityOrder::ReturnResource { .. } => {
                            e.cargo.is_some_and(|(_, next)| next == site.id)
                        }
                        _ => false,
                    }
            })
            .count();
        if site.kind == EntityKind::Farm {
            return self.active_field(site, Some(player)) && ids.len() == 1 && assigned == 0;
        }
        let limit = crate::harvest::harvest_limit(
            2,
            self.players[player as usize].profile.expansion(),
            0,
            site.kind == EntityKind::Berries,
        );
        crate::harvest::mine_open(assigned as u32, ids.len() as u32, limit)
    }

    /// Restart with a fresh effort counter. Resolve reservations in the same
    /// stable order as work itself, before exhausted entities are removed.
    pub(super) fn replace_depleted(&mut self) {
        for i in 0..self.entities.len() {
            let worker = &self.entities[i];
            if worker.hp <= 0 || worker.kind != EntityKind::Villager {
                continue;
            }
            let Some(seat) = worker.owner else { continue };
            let old = match (worker.order, worker.cargo) {
                (EntityOrder::Gather { resource_id, .. }, _) => resource_id,
                (EntityOrder::ReturnResource { .. }, Some((_, next))) if next != 0 => next,
                _ => continue,
            };
            let Some(source) = self
                .entity(old)
                .filter(|e| e.hp <= 0 && e.kind.is_resource() && e.body_id == worker.body_id)
            else {
                continue;
            };
            let body = self.body(worker.body_id).unwrap();
            let origin = source.pose(body).unwrap();
            let eye = worker.pose(body).unwrap();
            let mut candidates: Vec<_> = self
                .entities
                .iter()
                .filter(|e| {
                    e.kind == source.kind
                        && e.hp > 0
                        && e.body_id == source.body_id
                        && e.owner.is_none()
                })
                .filter_map(|e| {
                    let pose = e.pose(body)?;
                    if eye.distance(pose)? > worker.kind.sight() {
                        return None;
                    }
                    // Radial coordinates preserve the rectangular ranking's
                    // distance cutoff and ID tie break, including at the poles.
                    Some([origin.distance(pose)?, 0., f64::from(e.id)])
                })
                .collect();
            let count = crate::haul::rank_sources([0., 0.], &mut candidates);
            let id = worker.id;
            let returning = matches!(worker.order, EntityOrder::ReturnResource { .. });
            let mut next = 0;
            for candidate in &candidates[..count] {
                let target = candidate[2] as u32;
                let site = self.entity(target).unwrap();
                if !self.workplace_open(seat, &[id], site) {
                    continue;
                }
                let Ok(path) = self.route_within_range(i, site.up, GATHER_RANGE) else {
                    continue;
                };
                next = target;
                if self.entities[i].carry == 0 {
                    self.entities[i].order = EntityOrder::Gather {
                        resource_id: target,
                        effort: None,
                    };
                    self.entities[i].waypoints = path;
                }
                break;
            }
            if self.entities[i].carry > 0 {
                // Preserve both the paid-in material and any existing depot
                // route, even when the new assignment is for another kind.
                if let Some((_, target)) = &mut self.entities[i].cargo {
                    *target = next
                }
                if !returning {
                    self.return_or_wait(i)
                }
            } else if next == 0 {
                self.stop_order(i)
            }
        }
    }

    pub(super) fn start_gather(
        &mut self,
        index: usize,
        resource_id: u32,
        target: Vector,
    ) -> Result<(), CommandError> {
        let worker = &self.entities[index];
        if let Some(site) = self.entity(resource_id)
            && !self.workplace_open(
                worker.owner.ok_or(CommandError::NotOwned)?,
                &[worker.id],
                site,
            )
        {
            return Err(CommandError::InvalidTarget);
        }
        let reach = self
            .entity(resource_id)
            .ok_or(CommandError::InvalidTarget)?
            .kind
            .gather_range();
        let path = self.route_within_range(index, target, reach)?;
        let worker = &mut self.entities[index];
        worker.waypoints = path;
        worker.order = EntityOrder::Gather {
            resource_id,
            effort: None,
        };
        Ok(())
    }

    pub(super) fn gather_units(
        &mut self,
        player: u8,
        ids: &[u32],
        resource_id: u32,
    ) -> Result<(), CommandError> {
        // Validate every route before replacing even the first worker's job.
        let mut plans = Vec::with_capacity(ids.len());
        let target = self
            .entities
            .iter()
            .find(|e| e.id == resource_id && e.hp > 0);
        for (n, &id) in ids.iter().enumerate() {
            if ids[..n].contains(&id) {
                return Err(CommandError::InvalidUnit);
            }
            let index = self
                .entities
                .iter()
                .position(|e| e.id == id && e.hp > 0)
                .ok_or(CommandError::UnknownEntity)?;
            let worker = &self.entities[index];
            let res = target.ok_or(CommandError::InvalidTarget)?;
            if worker.owner != Some(player) {
                return Err(CommandError::NotOwned);
            }
            if worker.kind != EntityKind::Villager {
                return Err(CommandError::InvalidUnit);
            }
            if !res.kind.is_resource() && !self.active_field(res, Some(player)) {
                return Err(CommandError::InvalidTarget);
            }
            if worker.body_id != res.body_id {
                return Err(CommandError::WrongBody);
            }
            let path = self.route_within_range(index, res.up, res.kind.gather_range())?;
            let plan = if worker.carry > 0 && (self.version >= 3 || self.navigation >= Some(2)) {
                self.depot_plan(index, None)?
            } else {
                (
                    EntityOrder::Gather {
                        resource_id,
                        effort: None,
                    },
                    path,
                )
            };
            plans.push((index, plan));
        }
        if let Some(site) = target
            && !self.workplace_open(player, ids, site)
        {
            return Err(CommandError::InvalidTarget);
        }
        for (index, (order, path)) in plans {
            self.release_site(index);
            let worker = &mut self.entities[index];
            if let (EntityOrder::ReturnResource { .. }, Some((_, next))) =
                (&order, &mut worker.cargo)
            {
                *next = resource_id;
            }
            worker.order = order;
            worker.waypoints = path;
        }
        Ok(())
    }

    pub(super) fn deliver(
        &mut self,
        player: u8,
        ids: &[u32],
        body: u32,
        depot: Option<u32>,
    ) -> Result<(), CommandError> {
        if self.navigation < Some(5) || !(1..=self.formation_limit()).contains(&ids.len()) {
            return Err(CommandError::InvalidUnit);
        }
        let indices = self.mobile_indices(player, ids, body)?;
        let mut plans = Vec::new();
        for index in indices {
            let worker = &self.entities[index];
            // Empty hands may be part of a mixed selection, or the worker
            // may have completed a delivery since the client's last frame.
            if worker.kind != EntityKind::Villager || worker.carry == 0 {
                continue;
            }
            let (order, path) = self.depot_plan(index, depot)?;
            plans.push((index, order, path));
        }
        if plans.is_empty() {
            return Err(CommandError::InvalidUnit);
        }
        for (index, order, path) in plans {
            self.release_site(index);
            let worker = &mut self.entities[index];
            // Entity IDs start at one. Zero means no follow-up harvest,
            // including after save/load or rerouting around a lost depot.
            if let Some((_, next)) = &mut worker.cargo {
                *next = 0;
            }
            worker.order = order;
            worker.waypoints = path;
        }
        Ok(())
    }

    pub(super) fn send_to_depot(&mut self, index: usize) -> Result<(), CommandError> {
        let (order, path) = self.depot_plan(index, None)?;
        self.entities[index].order = order;
        self.entities[index].waypoints = path;
        Ok(())
    }

    fn depot_plan(
        &self,
        index: usize,
        depot: Option<u32>,
    ) -> Result<(EntityOrder, Vec<Vector>), CommandError> {
        let worker = &self.entities[index];
        let owner = worker.owner.ok_or(CommandError::NotOwned)?;
        let body = self.body(worker.body_id).ok_or(CommandError::UnknownBody)?;
        let start = worker.pose(body).ok_or(CommandError::InvalidUnit)?;
        let store = worker.cargo.and_then(|(kind, id)| {
            if kind == EntityKind::Farm {
                self.entity(id)?.granary
            } else {
                None
            }
        });
        let mut sites: Vec<_> = self
            .entities
            .iter()
            .filter(|e| {
                e.owner == Some(owner)
                    && depot.is_none_or(|id| e.id == id)
                    && (e.kind == EntityKind::TownCentre
                        || (e.kind == EntityKind::Granary && Some(e.id) == store))
                    && e.body_id == worker.body_id
                    && e.hp > 0
            })
            .filter_map(|e| {
                Some((
                    e.pose(body)?.distance(start)?,
                    e.id,
                    e.up,
                    e.kind.deposit_range(),
                ))
            })
            .collect();
        sites.sort_by(|a, b| {
            (Some(a.1) != store)
                .cmp(&(Some(b.1) != store))
                .then_with(|| a.0.total_cmp(&b.0))
                .then_with(|| a.1.cmp(&b.1))
        });
        for (_, depot_id, up, reach) in sites {
            if let Ok(path) = self.route_within_range(index, up, reach) {
                return Ok((EntityOrder::ReturnResource { depot_id }, path));
            }
        }
        Err(CommandError::InvalidTarget)
    }

    pub(super) fn stop_order(&mut self, index: usize) {
        self.release_site(index);
        self.entities[index].waypoints.clear();
        self.entities[index].order = EntityOrder::Idle;
    }

    pub(super) fn return_or_wait(&mut self, index: usize) {
        if self.send_to_depot(index).is_err() {
            self.stop_order(index);
        }
    }

    pub(super) fn follow_route(
        &mut self,
        index: usize,
        body: Body,
        surface: Surface,
        target: Vector,
        reach: f64,
    ) {
        let via = self.entities[index].waypoints.last().copied();
        let goal = via.unwrap_or(target);
        let margin = if via.is_some() {
            0.
        } else if reach == 0. {
            0.05
        } else if self.navigation >= Some(4) {
            reach - 0.01
        } else if let EntityOrder::FoundBuilding { kind, .. } = self.entities[index].order {
            kind.footprint() + 1.
        } else {
            reach * 0.5
        };
        let Some(next) = self.walk_toward(index, body, surface, goal, margin) else {
            self.stop_order(index);
            return;
        };
        if self.navigation >= Some(4) && self.step_blocked(index, next) {
            if reach == 0. {
                if self.march(index, target).is_err() {
                    self.stop_order(index);
                }
            } else if let Ok(path) = self.route_within_range(index, target, reach) {
                self.entities[index].waypoints = path;
            } else {
                self.stop_order(index);
            }
            return;
        }
        let entity = &mut self.entities[index];
        entity.up = next.up();
        entity.forward = next.forward();
        if let Some(point) = body.pose(goal, default_tangent(goal))
            && let Some(d) = next.distance(point)
        {
            if via.is_some() && d < 1e-7 {
                entity.waypoints.pop();
            } else if via.is_none()
                && d <= 0.1
                && matches!(entity.order, EntityOrder::MoveTo { .. })
            {
                entity.order = EntityOrder::Idle;
            }
        }
    }
}
