use super::{Body, CommandError, EntityOrder, Surface, System, Vector, default_tangent};

impl System {
    pub(super) fn begin_attack(
        &mut self,
        index: usize,
        target_id: u32,
        up: Vector,
        range: f64,
    ) -> Result<(), CommandError> {
        // Plan before replacing a pending order. An inaccessible target must
        // not interrupt a march, a delivery or a previous attack.
        let aim_up = (self.navigation == Some(3)).then_some(up);
        let path = if aim_up.is_some() {
            self.route_within_range(index, up, range)?
        } else {
            Vec::new()
        };
        let e = &mut self.entities[index];
        e.waypoints = path;
        e.order = EntityOrder::Attack { target_id, aim_up };
        Ok(())
    }

    pub(super) fn pursue(
        &mut self,
        index: usize,
        target: usize,
        body: Body,
        mut aim: Vector,
        range: f64,
        distance: f64,
    ) {
        let e = &self.entities[index];
        let enemy = &self.entities[target];
        let (Some(here), Some(goal), Some(planned)) = (
            e.pose(body),
            enemy.pose(body),
            body.pose(aim, default_tangent(aim)),
        ) else {
            self.stop_order(index);
            return;
        };
        // Most engagements remain within the attacker's own sight.
        if distance > e.kind.sight() {
            let team = e.owner.map(|id| self.players[usize::from(id)].team);
            let visible = self.entities.iter().any(|observer| {
                observer.body_id == e.body_id
                    && observer.hp > 0
                    && observer
                        .owner
                        .is_some_and(|id| Some(self.players[usize::from(id)].team) == team)
                    && observer
                        .pose(body)
                        .and_then(|p| p.distance(goal))
                        .is_some_and(|d| d <= observer.kind.sight())
            });
            if !visible {
                self.entities[index].order = EntityOrder::MoveTo { target_up: aim };
                return;
            }
        }
        // Keep the validated arcs while the target moves a few steps.
        // Replan sooner as we close in, so a moving target cannot stall a chase.
        if goal.distance(planned).is_some_and(|d| d >= 6.)
            || here.distance(planned).is_some_and(|d| d <= range)
        {
            aim = enemy.up;
            if self.begin_attack(index, enemy.id, aim, range).is_err() {
                self.stop_order(index);
                return;
            }
        }
        self.follow_route(index, body, Surface::new(body, self.seed), aim, range * 0.5);
    }
}
