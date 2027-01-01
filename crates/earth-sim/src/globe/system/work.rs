//! Automatic worker orders use the same validated arcs as explicit moves.
//! A failed replacement leaves the old job, path and cargo untouched.
use super::{
    Body, CommandError, DEPOSIT_RANGE, EntityKind, EntityOrder, GATHER_RANGE, Surface, System,
    Vector, default_tangent,
};

impl System {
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
        self.route(index, target)
    }

    pub(super) fn start_gather(
        &mut self,
        index: usize,
        resource_id: u32,
        target: Vector,
    ) -> Result<(), CommandError> {
        let path = self.route_within_range(index, target, GATHER_RANGE)?;
        let worker = &mut self.entities[index];
        worker.waypoints = path;
        worker.order = EntityOrder::Gather { resource_id };
        Ok(())
    }

    pub(super) fn send_to_depot(&mut self, index: usize) -> Result<(), CommandError> {
        let worker = &self.entities[index];
        let owner = worker.owner.ok_or(CommandError::NotOwned)?;
        let body = self.body(worker.body_id).ok_or(CommandError::UnknownBody)?;
        let start = worker.pose(body).ok_or(CommandError::InvalidUnit)?;
        let mut sites: Vec<_> = self
            .entities
            .iter()
            .filter(|e| {
                e.owner == Some(owner)
                    && e.kind == EntityKind::TownCentre
                    && e.body_id == worker.body_id
                    && e.hp > 0
            })
            .filter_map(|e| Some((e.pose(body)?.distance(start)?, e.id, e.up)))
            .collect();
        sites.sort_by(|a, b| a.0.total_cmp(&b.0).then_with(|| a.1.cmp(&b.1)));
        for (_, depot_id, up) in sites {
            if let Ok(path) = self.route_within_range(index, up, DEPOSIT_RANGE) {
                let worker = &mut self.entities[index];
                worker.waypoints = path;
                worker.order = EntityOrder::ReturnResource { depot_id };
                return Ok(());
            }
        }
        Err(CommandError::InvalidTarget)
    }

    pub(super) fn stop_order(&mut self, index: usize) {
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
        margin: f64,
    ) {
        let via = self.entities[index].waypoints.last().copied();
        let goal = via.unwrap_or(target);
        let margin = if via.is_some() { 0. } else { margin };
        let Some(next) = self.walk_toward(index, body, surface, goal, margin) else {
            self.stop_order(index);
            return;
        };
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
