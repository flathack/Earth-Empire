use super::{Body, CommandError, EntityOrder, Surface, System, Vector, default_tangent};

impl System {
    // All paths must be valid before replacing any existing job.
    pub(super) fn attack_units(
        &mut self,
        player: u8,
        ids: &[u32],
        target_id: u32,
    ) -> Result<(), CommandError> {
        let mut plans = Vec::with_capacity(ids.len());
        for (i, &unit_id) in ids.iter().enumerate() {
            if ids[..i].contains(&unit_id) {
                return Err(CommandError::InvalidUnit);
            }
            let Some(u_idx) = self
                .entities
                .iter()
                .position(|e| e.id == unit_id && e.hp > 0)
            else {
                return Err(CommandError::UnknownEntity);
            };
            let Some(target) = self.entities.iter().find(|e| e.id == target_id && e.hp > 0) else {
                return Err(CommandError::InvalidTarget);
            };
            if self.entities[u_idx].owner != Some(player) {
                return Err(CommandError::NotOwned);
            }
            // Clergy stays behind when a mixed group charges.
            if ids.len() > 1
                && matches!(
                    self.entities[u_idx].kind,
                    super::EntityKind::Priest | super::EntityKind::Prophet
                )
            {
                continue;
            }
            if self.entities[u_idx].troop == Some(19) || self.entities[u_idx].attack_power() <= 0 {
                return Err(CommandError::InvalidUnit);
            }
            if self.entities[u_idx].body_id != target.body_id {
                return Err(CommandError::WrongBody);
            }
            let Some(target_owner) = target.owner else {
                return Err(CommandError::InvalidTarget);
            };
            if self.players[usize::from(target_owner)].team
                == self.players[usize::from(player)].team
            {
                return Err(CommandError::InvalidTarget);
            }
            // A mixed group attacks with everyone who can do any harm.
            if self.arsenal() && !self.can_harm(&self.entities[u_idx], target) {
                continue;
            }
            let range = self.entities[u_idx].attack_range() + target.kind.footprint();
            let (order, waypoints) = self.attack_plan(u_idx, target_id, target.up, range)?;
            plans.push((u_idx, order, waypoints));
        }
        if plans.is_empty() && !ids.is_empty() {
            return Err(CommandError::InvalidTarget);
        }
        for (index, order, waypoints) in plans {
            self.release_site(index);
            self.entities[index].order = order;
            self.entities[index].waypoints = waypoints;
        }
        Ok(())
    }

    fn attack_plan(
        &self,
        index: usize,
        target_id: u32,
        up: Vector,
        range: f64,
    ) -> Result<(EntityOrder, Vec<Vector>), CommandError> {
        // Plan before replacing a pending order. An inaccessible target must
        // not interrupt a march, a delivery or a previous attack.
        let aim_up = (self.navigation >= Some(3)).then_some(up);
        let path = if aim_up.is_some() {
            self.route_within_range(index, up, range)?
        } else {
            Vec::new()
        };
        Ok((EntityOrder::Attack { target_id, aim_up }, path))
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
                        .is_some_and(|d| d <= self.sight(observer))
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
            if let Ok((order, path)) = self.attack_plan(index, enemy.id, aim, range) {
                self.entities[index].order = order;
                self.entities[index].waypoints = path;
            } else {
                self.stop_order(index);
                return;
            }
        }
        self.follow_route(
            index,
            body,
            Surface::with_landscape(body, self.seed, self.landscape),
            aim,
            range,
        );
    }
}
