//! The manifest is derived from the current roster. A lost worker or
//! destroyed pad therefore cannot leave a stale mission in a save.
use super::{Command, EntityKind, EntityOrder, LAUNCH_COST, Pose, System};
use EntityKind::*;

impl System {
    pub(super) fn settle_remote(&mut self, seat: u8) {
        let ours = |e: &&super::Entity| e.owner == Some(seat) && e.hp > 0;
        // A foundation is not a colony yet. Wait for completion before
        // allocating a second crew, even if the first builder is still busy.
        let remote = self.entities.iter().filter(ours).filter(|e| e.body_id != 0);
        let destination = if self.second_planet_ai
            && remote
                .clone()
                .any(|e| e.body_id == 1 && e.kind == TownCentre)
        {
            2
        } else {
            1
        };
        if self
            .transfers
            .iter()
            .any(|t| t.owner == seat && (t.to_body == destination || self.second_planet_ai))
        {
            return;
        }
        let mut colony = remote.filter(|e| e.body_id == destination);
        if colony.clone().any(|e| {
            e.kind == TownCentre
                || matches!(
                    e.order,
                    EntityOrder::FoundBuilding {
                        kind: TownCentre,
                        ..
                    }
                )
        }) {
            return;
        }
        let pioneer = colony.find(|e| e.kind == Villager).map(|e| e.id);
        let Some(home) = self.body(0) else { return };
        let pad = self.launchpads(seat, home).first().copied();
        let mut camp = self.entities.iter().filter(ours).filter(|e| e.body_id == 0);
        let mut budget = self.site_quote(TownCentre).0;
        if pioneer.is_none() {
            if camp.clone().any(|e| {
                matches!(
                    e.order,
                    EntityOrder::FoundBuilding {
                        kind: Launchpad,
                        ..
                    }
                )
            }) {
                return;
            }
            budget.credit(LAUNCH_COST);
            if pad.is_none() {
                budget.credit(Launchpad.cost());
            }
        }
        let stock = self.players[seat as usize].stock;
        let workers: Vec<_> = camp
            .clone()
            .filter(|e| e.kind == Villager)
            .map(|e| e.id)
            .collect();
        let town = camp
            .find(|e| e.kind == TownCentre)
            .map(|e| (e.id, e.queue.is_empty()));
        // Replace a lost crew before assigning supply runs. Otherwise an
        // empty camp could wait for income with nobody available to gather.
        if workers.len() < 2
            && let Some((building_id, true)) = town
        {
            let _ = self.command(
                seat,
                Command::Train {
                    building_id,
                    kind: Villager,
                },
            );
        }
        if !stock.can_afford(budget) {
            let mut needs = Vec::new();
            for (short, kind) in [
                (stock.gold < budget.gold, Gold),
                (stock.iron < budget.iron, Iron),
                (stock.wood < budget.wood, Tree),
                (stock.stone < budget.stone, Stone),
            ] {
                if short {
                    needs.push(kind)
                }
            }
            let mut visible = None;
            for id in workers {
                if self.entity(id).is_some_and(|e| {
                    e.carry == 0
                        && matches!(e.order, EntityOrder::Idle | EntityOrder::Gather { .. })
                }) {
                    self.assign_harvest(seat, id, &mut visible, &needs);
                }
            }
            return;
        }
        if let Some(id) = pioneer {
            if let Some(pose) = self
                .body(destination)
                .and_then(|b| self.entity(id)?.pose(b))
            {
                self.expedition_site(seat, id, TownCentre, pose, Villager.sight());
            }
            return;
        }
        if town.is_none() || workers.len() < 2 {
            return;
        }
        let Some(builder) = workers
            .iter()
            .copied()
            .find(|&id| self.entity(id).is_some_and(|e| e.carry == 0))
        else {
            return;
        };
        let camp = self.entities.iter().filter(ours).filter(|e| e.body_id == 0);
        let Some((pad_id, ramp)) = pad else {
            let origins: Vec<_> = camp
                .filter(|e| matches!(e.kind, TownCentre | Barracks))
                .filter_map(|e| Some((e.pose(home)?, e.kind.sight())))
                .collect();
            for (pose, sight) in origins {
                if self.expedition_site(seat, builder, Launchpad, pose, sight) {
                    break;
                }
            }
            return;
        };
        // Leave at least two soldiers at home. Never interrupt a battle.
        let mut guards = camp.filter(|e| e.kind == Soldier);
        if guards.clone().count() < 3 {
            return;
        }
        let Some(escort) = guards
            .find(|e| !matches!(e.order, EntityOrder::Attack { .. }))
            .map(|e| e.id)
        else {
            return;
        };
        let passengers = [builder, escort];
        let mut ready = true;
        for id in passengers {
            let Some(unit) = self.entity(id) else { return };
            let Some(pose) = unit.pose(home) else { return };
            if Self::nearest_pad(&[(pad_id, ramp)], pose).is_none() {
                ready = false;
                if !matches!(unit.order, EntityOrder::MoveTo { .. }) {
                    let _ = self.command(
                        seat,
                        Command::Move {
                            unit_id: id,
                            body_id: 0,
                            target_up: ramp.up(),
                        },
                    );
                }
            } else if !matches!(unit.order, EntityOrder::Idle) {
                let _ = self.command(
                    seat,
                    Command::Stop {
                        unit_ids: vec![id],
                        body_id: 0,
                    },
                );
            }
        }
        if ready && let Some(site) = self.dry_landing_pose(destination, seat as usize) {
            let _ = self.command(
                seat,
                Command::LaunchTransfer {
                    passenger_ids: passengers.to_vec(),
                    from_body: 0,
                    to_body: destination,
                    landing_up: site.up(),
                    landing_forward: site.forward(),
                },
            );
        }
    }

    pub(super) fn fortify_colonies(&mut self, seat: u8) {
        for body_id in [1, 2] {
            let ours =
                |e: &&super::Entity| e.owner == Some(seat) && e.body_id == body_id && e.hp > 0;
            let mut camp = self.entities.iter().filter(ours);
            if !camp.clone().any(|e| e.kind == TownCentre)
                || camp.clone().any(|e| {
                    e.kind == Barracks
                        || matches!(e.order, EntityOrder::FoundBuilding { kind: Barracks, .. })
                })
            {
                continue;
            }
            let Some(worker) = camp.find(|e| e.kind == Villager && e.order == EntityOrder::Idle)
            else {
                continue;
            };
            let Some(pose) = self.body(body_id).and_then(|b| {
                self.entities
                    .iter()
                    .filter(ours)
                    .find(|e| e.kind == TownCentre)?
                    .pose(b)
            }) else {
                continue;
            };
            if self.players[seat as usize]
                .stock
                .can_afford(self.site_quote(Barracks).0)
            {
                self.expedition_site(seat, worker.id, Barracks, pose, TownCentre.sight());
            } else {
                // In a low-stock Space Age start, supply the remote garrison
                // without interrupting the next launch or consuming its crew.
                let helpers: Vec<_> = self
                    .entities
                    .iter()
                    .filter(|e| {
                        e.owner == Some(seat)
                            && e.kind == Villager
                            && e.body_id == 0
                            && e.order == EntityOrder::Idle
                            && e.carry == 0
                    })
                    .map(|e| e.id)
                    .collect();
                let mut visible = None;
                for id in helpers {
                    self.assign_harvest(seat, id, &mut visible, &[Tree]);
                }
                return;
            }
        }
    }

    fn expedition_site(
        &mut self,
        seat: u8,
        builder_id: u32,
        kind: EntityKind,
        origin: Pose,
        sight: f64,
    ) -> bool {
        for distance in [sight - kind.footprint() - 0.1, kind.footprint() + 1.6] {
            for i in 0..16 {
                let Some(site) = origin
                    .turn(f64::from(i) * std::f64::consts::TAU / 16.)
                    .and_then(|p| p.advance(distance))
                else {
                    continue;
                };
                if self
                    .command(
                        seat,
                        Command::FoundBuilding {
                            builder_id,
                            kind,
                            body_id: origin.body().id(),
                            target_up: site.up(),
                            target_forward: site.forward(),
                        },
                    )
                    .is_ok()
                {
                    return true;
                }
            }
        }
        false
    }
}

#[cfg(test)]
mod tests {
    use super::super::replay;
    use super::*;
    fn count(g: &System, body: u32, kind: EntityKind) -> usize {
        g.entities
            .iter()
            .filter(|e| e.owner == Some(1) && e.body_id == body && e.kind == kind)
            .count()
    }
    #[test]
    fn old_games_keep_their_defensive_ai() {
        for start in [14, 15] {
            let mut initial = System::standard(42, 2, 2, start).unwrap().snapshot();
            initial.expedition_ai = false;
            initial.second_planet_ai = false;
            let json = serde_json::to_string(&initial).unwrap();
            assert!(!json.contains("expedition_ai"));
            let game = replay(serde_json::from_str(&json).unwrap(), &[], 1200).unwrap();
            assert!(game.players[1].space_flight);
            assert_eq!(count(&game, 0, Launchpad), 0);
            assert_eq!(count(&game, 1, TownCentre), 0);
        }
    }

    #[test]
    fn reroutes_around_blocked_sites_and_replaces_lost_pioneers() {
        let mut game = System::standard(42, 2, 2, 15).unwrap();
        let town = game
            .entities
            .iter()
            .find(|e| e.owner == Some(1) && e.kind == TownCentre)
            .unwrap()
            .pose(game.body(0).unwrap())
            .unwrap();
        let first = town
            .advance(TownCentre.sight() - Launchpad.footprint() - 0.1)
            .unwrap();
        game.spawn(None, Tree, first);
        let mut lost = false;
        let mut boarding = false;
        for _ in 0..1200 {
            game.step();
            if !lost && count(&game, 0, Launchpad) == 1 && game.transfers.is_empty() {
                let ramp = game.launchpads(1, game.body(0).unwrap())[0].1;
                assert!(ramp.distance(first).unwrap() > Launchpad.footprint());
                if game
                    .entities
                    .iter()
                    .any(|e| e.owner == Some(1) && matches!(e.order, EntityOrder::MoveTo { .. }))
                {
                    boarding = true;
                }
            }
            // The first foundation has already been paid for when its builder dies.
            if !lost
                && game.entities.iter().any(|e| {
                    e.owner == Some(1)
                        && e.body_id == 1
                        && matches!(
                            e.order,
                            EntityOrder::FoundBuilding {
                                kind: TownCentre,
                                ..
                            }
                        )
                })
            {
                game.entities
                    .retain(|e| !(e.owner == Some(1) && e.body_id == 1 && e.kind == Villager));
                lost = true;
            }
            if count(&game, 1, TownCentre) > 0 {
                break;
            }
        }
        assert!(boarding && lost);
        assert_eq!(count(&game, 1, TownCentre), 1);
        assert_eq!(count(&game, 1, Soldier), 2);
        assert_eq!(count(&game, 0, Launchpad), 1);
        assert_eq!(
            game.players[1].stock.wood,
            1200 - Launchpad.cost().wood - 2 * LAUNCH_COST.wood - 2 * TownCentre.cost().wood
        );
    }

    #[test]
    fn old_moon_only_games_do_not_launch_a_second_expedition() {
        let mut initial = System::standard(42, 2, 2, 15).unwrap().snapshot();
        initial.second_planet_ai = false;
        let json = serde_json::to_string(&initial).unwrap();
        assert!(!json.contains("second_planet_ai"));
        let game = replay(serde_json::from_str(&json).unwrap(), &[], 2000).unwrap();
        assert_eq!(count(&game, 1, TownCentre), 1);
        assert_eq!(count(&game, 2, TownCentre), 0);
        assert_eq!(game.next_transfer_id, 2);
    }

    #[test]
    fn second_planet_after_moon_with_paid_crew_and_resume() {
        for (seed, start, radius) in [(42, 15, 2048), (7, 14, 4096), (123, 1, 12000)] {
            let mut g = System::with_radius(seed, 2, 2, start, radius).unwrap();
            let initial = g.snapshot();
            let mut resumed = None;
            for _ in 0..30000 {
                g.step();
                assert!(g.transfers.len() <= 1);
                if let Some(other) = &mut resumed {
                    System::step(other)
                } else if let Some(flight) = g.transfers.iter().find(|f| f.to_body == 2) {
                    assert_eq!(count(&g, 1, TownCentre), 1);
                    assert_eq!(count(&g, 1, Villager), 1);
                    assert!(count(&g, 0, Soldier) >= 2);
                    assert!(count(&g, 0, Villager) >= 1);
                    assert_eq!(
                        flight.passengers.iter().map(|e| e.kind).collect::<Vec<_>>(),
                        [Villager, Soldier]
                    );
                    resumed = Some(System::from_json(&g.to_json().unwrap()).unwrap());
                }
                if count(&g, 2, TownCentre) > 0 {
                    break;
                }
            }
            eprintln!(
                "{seed}/{start}/{radius}: {} ticks, {:?}",
                g.tick, g.players[1].stock
            );
            assert_eq!(count(&g, 2, TownCentre), 1);
            assert_eq!(count(&g, 2, Soldier), 1);
            assert_eq!(count(&g, 0, Launchpad), 1);
            assert_eq!(g.next_transfer_id, 3);
            if start == 15 {
                assert_eq!(
                    g.players[1].stock.wood,
                    1200 - Launchpad.cost().wood - 2 * (LAUNCH_COST.wood + TownCentre.cost().wood)
                );
            }
            assert_eq!(resumed.unwrap().snapshot(), g.snapshot());
            assert_eq!(
                replay(initial, &[], g.tick).unwrap().snapshot(),
                g.snapshot()
            );
        }
    }

    #[test]
    fn expedition() {
        for (seed, start) in [(42, 15), (7, 14), (123, 1)] {
            let mut g = System::standard(seed, 2, 2, start).unwrap();
            let initial = g.snapshot();
            let mut copy = None;
            for _ in 0..25000 {
                g.step();
                if let Some(other) = &mut copy {
                    System::step(other)
                } else if let Some(t) = g.transfers.first() {
                    assert_eq!(t.owner, 1);
                    assert_eq!(t.to_body, 1);
                    assert_eq!(
                        t.passengers.iter().map(|e| e.kind).collect::<Vec<_>>(),
                        [Villager, Soldier]
                    );
                    assert!(count(&g, 0, Soldier) >= 2);
                    copy = Some(System::from_json(&g.to_json().unwrap()).unwrap());
                }
                if count(&g, 1, TownCentre) > 0 {
                    break;
                }
            }
            eprintln!(
                "{seed}/{start}: {} ticks, {:?}, {} pads",
                g.tick,
                g.players[1].stock,
                count(&g, 0, Launchpad)
            );
            assert_eq!(count(&g, 1, TownCentre), 1);
            assert_eq!(count(&g, 1, Soldier), 1);
            assert_eq!(copy.unwrap().snapshot(), g.snapshot());
            assert_eq!(
                replay(initial, &[], g.tick).unwrap().snapshot(),
                g.snapshot()
            );
        }
    }
}
