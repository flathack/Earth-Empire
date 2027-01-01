//! A plot reserves its store when construction begins. A stopped builder
//! releases the reservation without changing any other plot's assignment.
use super::{
    BTreeMap, DEPOSIT_RANGE, Entity, EntityKind, EntityOrder, GATHER_RANGE, Pose, System,
    SystemSnapshot,
};
use crate::workforce::plot_reach;

impl EntityKind {
    pub(super) fn gather_range(self) -> f64 {
        if self == Self::Farm {
            0.5
        } else {
            GATHER_RANGE
        }
    }
    pub(super) fn deposit_range(self) -> f64 {
        if self == Self::Granary {
            self.footprint() + 0.4
        } else {
            DEPOSIT_RANGE
        }
    }
}

impl Entity {
    pub(super) fn store_link(&self) -> Option<u32> {
        match self.order {
            EntityOrder::FoundBuilding { granary, .. } => granary,
            _ => self.granary,
        }
    }
}

impl System {
    pub fn farming_enabled(&self) -> bool {
        self.continuous_gather
    }
    pub fn plot_count(&self, id: u32) -> usize {
        self.entities
            .iter()
            .filter(|e| e.hp > 0 && e.store_link() == Some(id))
            .count()
    }
    pub(super) fn field_store(&self, owner: u8, plot: Pose, builder: u32) -> Option<u32> {
        self.entities
            .iter()
            .find(|store| {
                store.kind == EntityKind::Granary
                    && store.owner == Some(owner)
                    && store.hp > 0
                    && store
                        .pose(plot.body())
                        .and_then(|p| plot.distance(p))
                        .is_some_and(|d| d <= plot_reach(true, true))
                    && self
                        .entities
                        .iter()
                        .filter(|e| e.id != builder && e.hp > 0 && e.store_link() == Some(store.id))
                        .count()
                        < 8
            })
            .map(|e| e.id)
    }
    pub fn active_field(&self, plot: &Entity, owner: Option<u8>) -> bool {
        plot.kind == EntityKind::Farm
            && plot.owner == owner
            && plot.hp > 0
            && plot
                .granary
                .and_then(|id| self.entity(id))
                .is_some_and(|e| {
                    e.hp > 0
                        && e.kind == EntityKind::Granary
                        && e.body_id == plot.body_id
                        && e.owner == owner
                })
    }
}

pub(super) fn validate(snapshot: &SystemSnapshot) -> Option<()> {
    let mut counts = BTreeMap::new();
    for e in &snapshot.entities {
        if (e.kind == EntityKind::Farm) != e.granary.is_some() {
            return None;
        }
        let (kind, point) = if let EntityOrder::FoundBuilding {
            kind,
            granary,
            target_up,
            ..
        } = e.order
        {
            if (kind == EntityKind::Farm) != granary.is_some() {
                return None;
            }
            (kind, target_up)
        } else {
            (e.kind, e.up)
        };
        if !matches!(kind, EntityKind::Farm | EntityKind::Granary) {
            continue;
        }
        if !snapshot.continuous_gather || snapshot.players.get(e.owner? as usize)?.epoch < 3 {
            return None;
        }
        if kind == EntityKind::Granary {
            continue;
        }
        let id = e.store_link()?;
        if id == 0 || id >= snapshot.next_entity_id {
            return None;
        }
        let count = counts.entry(id).or_insert(0);
        *count += 1;
        if *count > 8 {
            return None;
        }
        // An orphaned field stays visible after destruction of its store.
        if let Some(store) = snapshot.entities.iter().find(|s| s.id == id) {
            let body = snapshot.bodies.iter().find(|b| b.id == e.body_id)?.body()?;
            if store.kind != EntityKind::Granary
                || store.owner != e.owner
                || store
                    .pose(body)?
                    .distance(body.pose(point, super::default_tangent(point))?)?
                    > plot_reach(true, true) + 1e-8
            {
                return None;
            }
        }
    }
    Some(())
}

#[cfg(test)]
mod tests {
    use super::super::{Command, CommandError, RecordedCommand, replay, settlement::offset};
    use super::*;
    use EntityKind::*;

    fn start(epoch: u8) -> System {
        let game = System::standard(42, 2, 0, epoch)
            .unwrap()
            .with_shared_sites(true)
            .unwrap()
            .continuous_harvest();
        assert!(game.farming_enabled());
        game
    }
    fn site(game: &System, kind: EntityKind, x: f64, z: f64) -> Command {
        let worker = game
            .entities
            .iter()
            .find(|e| e.owner == Some(0) && e.kind == Villager)
            .unwrap();
        let pose = offset(game.dry_landing_pose(0, 0).unwrap(), x, z);
        Command::FoundBuilding {
            kind,
            builder_id: worker.id,
            body_id: 0,
            target_up: pose.up(),
            target_forward: pose.forward(),
        }
    }

    #[test]
    fn harvest_keeps_field_intact_and_replays_while_carrying() {
        let mut game = start(3);
        let before = game.snapshot();
        let stock = game.players[0].stock;
        let mut log = vec![];
        let ids: Vec<_> = game
            .entities
            .iter()
            .filter(|e| e.kind == Villager && e.owner == Some(0))
            .map(|e| e.id)
            .collect();
        let field = site(&game, Farm, -19., 24.);
        assert_eq!(
            game.command(0, field.clone()),
            Err(CommandError::InvalidTarget)
        );
        for command in [site(&game, Granary, -19., 12.), field] {
            let kind = if let Command::FoundBuilding { kind, .. } = command {
                kind
            } else {
                unreachable!()
            };
            log.push(RecordedCommand {
                tick: game.tick,
                player: 0,
                command: command.clone(),
            });
            game.command(0, command).unwrap();
            game = System::restore(game.snapshot()).unwrap();
            for _ in 0..300 {
                game.step();
                if game.entities.iter().any(|e| e.kind == kind) {
                    break;
                }
            }
            assert!(game.entities.iter().any(|e| e.kind == kind));
        }
        let store = game.entities.iter().find(|e| e.kind == Granary).unwrap().id;
        let plot = game.entities.iter().find(|e| e.kind == Farm).unwrap().id;
        assert_eq!(game.plot_count(store), 1);
        assert_eq!(game.players[0].stock.wood, stock.wood - 175);
        let assign = Command::Gather {
            unit_id: ids[1],
            resource_id: plot,
        };
        assert_eq!(
            game.command(0, assign.clone()),
            Err(CommandError::InvalidTarget)
        );
        let mut delivered = false;
        for _ in 0..400 {
            game.step();
            if !delivered
                && let EntityOrder::ReturnResource { depot_id } = game.entity(ids[0]).unwrap().order
            {
                assert_eq!(depot_id, store);
                assert_eq!(
                    game.command(0, assign.clone()),
                    Err(CommandError::InvalidTarget)
                );
                game = System::restore(game.snapshot()).unwrap();
                delivered = true;
            }
            if game.players[0].stock.food >= stock.food + 20 {
                break;
            }
        }
        assert!(delivered);
        assert_eq!(game.players[0].stock.food, stock.food + 20);
        assert_eq!(game.entity(plot).unwrap().hp, 100);
        assert_eq!(
            replay(before, &log, game.tick).unwrap().snapshot(),
            game.snapshot()
        );
        game.entities.retain(|e| e.id != store);
        game.step();
        assert_eq!(game.entity(ids[0]).unwrap().order, EntityOrder::Idle);
        assert_eq!(game.command(0, assign), Err(CommandError::InvalidTarget));
    }

    #[test]
    fn epoch_ownership_and_eight_plot_limit_include_pending_orders() {
        let mut early = start(2);
        for kind in [Granary, Farm] {
            assert_eq!(
                early.command(0, site(&early, kind, -19., 12.)),
                Err(CommandError::AgeUnavailable)
            )
        }
        let mut game = start(15);
        let origin = game.dry_landing_pose(0, 0).unwrap();
        let centre = offset(origin, -25., 14.);
        let store = game.spawn(Some(0), Granary, centre);
        assert!(game.field_store(1, centre, 0).is_none());
        assert!(
            game.field_store(0, centre.advance(13.51).unwrap(), 0)
                .is_none()
        );
        assert_eq!(
            game.field_store(0, centre.advance(13.49).unwrap(), 0),
            Some(store)
        );
        for k in 0..7 {
            let pose = centre
                .turn(k as f64 * std::f64::consts::FRAC_PI_4)
                .unwrap()
                .advance(12.)
                .unwrap();
            game.spawn(Some(0), Farm, pose);
            game.entities.last_mut().unwrap().granary = Some(store);
        }
        let pose = centre
            .turn(-std::f64::consts::FRAC_PI_4)
            .unwrap()
            .advance(12.)
            .unwrap();
        let worker = game
            .entities
            .iter_mut()
            .find(|e| e.owner == Some(0) && e.kind == Villager)
            .unwrap();
        worker.order = EntityOrder::FoundBuilding {
            kind: Farm,
            granary: Some(store),
            ticks_left: 60,
            target_up: pose.up(),
            target_forward: pose.forward(),
        };
        let id = worker.id;
        assert_eq!(game.plot_count(store), 8);
        assert_eq!(game.field_store(0, pose, 0), None);
        assert_eq!(game.field_store(0, pose, id), Some(store));
        assert!(System::restore(game.snapshot()).is_some());
        game.spawn(Some(0), Farm, pose);
        game.entities.last_mut().unwrap().granary = Some(store);
        assert!(System::restore(game.snapshot()).is_none());
    }
}
