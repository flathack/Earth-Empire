//! Recompute priorities from the authoritative state, including the paid
//! research queue. No separate AI clock or RNG.
use super::economy::Resource;
use super::{Command, EntityKind, EntityOrder, Pose, Stock, System};
use crate::progression::{age_food, age_mineral, age_required};

impl System {
    pub(super) fn manage_home(&mut self, seat: u8) {
        use EntityKind::*;
        let Some(next) = self.advancement(seat) else {
            return;
        };
        let Some(body) = self.body(0) else { return };
        let owned = |e: &&super::Entity| e.owner == Some(seat) && e.body_id == 0 && e.hp > 0;
        let Some(town) = self
            .entities
            .iter()
            .filter(owned)
            .find(|e| e.kind == TownCentre)
        else {
            return;
        };
        let building_id = town.id;
        let Some(centre) = town.pose(body) else {
            return;
        };
        let stock = self.players[seat as usize].stock;
        let researching = next.remaining.is_some();
        let profile = self.players[seat as usize].profile;
        let mut halls = next.required;
        if researching
            && next.target < self.end_epoch()
            && let Some(first) = self.players[seat as usize].start_epoch
        {
            halls = age_required(
                first.into(),
                next.target.into(),
                self.end_epoch().into(),
                profile.expansion(),
            );
        }
        // Barracks for the next age first, then one range and one stable.
        let wish = if next.built < halls {
            Some(Barracks)
        } else {
            self.missing_arsenal(seat)
        };
        let building = self.entities.iter().filter(owned).any(|e| {
            matches!(
                e.order,
                EntityOrder::FoundBuilding {
                    kind: Barracks | Archery | Stable | Hospital | Workshop | University | Temple,
                    ..
                }
            )
        });
        let workers: Vec<_> = self
            .entities
            .iter()
            .filter(owned)
            .filter(|e| e.kind == Villager)
            .map(|e| e.id)
            .collect();
        if !researching && next.built >= next.required && stock.can_afford(next.price) {
            let _ = self.command(seat, Command::Advance { building_id });
            return;
        }
        // Train replacements before a depleted workforce can stall the economy.
        if workers.len() < 4 && self.entity(building_id).is_some_and(|e| e.queue.is_empty()) {
            let _ = self.command(
                seat,
                Command::Train {
                    building_id,
                    kind: Villager,
                },
            );
        }
        // Improve the gathering it depends on, without touching the wood reserved
        // for the next hall. Older matches have no economic research.
        else if workers.len() >= 4
            && !researching
            && self.entity(building_id).is_some_and(|e| e.queue.is_empty())
            && let Some(tech) = self
                .research_offers(seat)
                .into_iter()
                .filter(|tech| {
                    matches!(
                        tech.resource,
                        Resource::Forage | Resource::Gold | Resource::Iron
                    ) && stock.food >= tech.food + Villager.cost().food
                        && stock.wood >= tech.wood + Barracks.cost().wood
                })
                .min_by_key(|tech| (tech.food + tech.wood, tech.id))
                .map(|tech| tech.id)
        {
            let _ = self.command(seat, Command::Research { building_id, tech });
        }
        let mut visible = None;
        let mut build = wish.filter(|kind| !building && stock.can_afford(kind.cost()));
        // Budget through the final age. Gold and iron have separate deposits. Once
        // either reserve is full, its worker can help harvest food.
        let mut budget = Stock::default();
        for age in u32::from(next.target) + u32::from(researching)..=u32::from(self.end_epoch()) {
            budget.food += age_food(age);
            budget.gold += age_mineral(age);
            budget.iron += age_mineral(age);
        }
        let player = &self.players[seat as usize];
        let unit = player.main_unit();
        budget.credit(
            player
                .offers()
                .iter()
                .find(|o| Some(o.object) == unit)
                .map_or(Soldier.cost(), |o| o.cost),
        );
        for (slot, unit_id) in workers.into_iter().enumerate() {
            let Some(worker) = self.entity(unit_id) else {
                continue;
            };
            if worker.carry != 0
                || !matches!(worker.order, EntityOrder::Idle | EntityOrder::Gather { .. })
            {
                continue;
            }
            if let Some(kind) = build.take()
                && self.expand_camp(seat, unit_id, centre, kind)
            {
                continue;
            }
            let mut needs = Vec::new();
            if stock.wood < wish.unwrap_or(Barracks).cost().wood
                && (next.built < halls || wish.is_some() && slot == 0)
            {
                needs.push(Tree)
            }

            if stock.food < budget.food {
                needs.push(Berries)
            }
            if stock.gold < budget.gold {
                needs.push(Gold)
            }
            if stock.iron < budget.iron {
                needs.push(Iron)
            }
            let preferred = match slot {
                1 => Gold,
                2 => Iron,
                _ => Berries,
            };
            if needs.first() != Some(&Tree)
                && let Some(index) = needs.iter().position(|k| *k == preferred)
            {
                needs.swap(0, index);
            }
            if needs.is_empty() {
                needs.push(Berries)
            }
            self.assign_harvest(seat, unit_id, &mut visible, &needs);
        }
    }

    pub(super) fn assign_harvest(
        &mut self,
        seat: u8,
        unit_id: u32,
        visible: &mut Option<Vec<u32>>,
        needs: &[EntityKind],
    ) {
        let Some(worker) = self.entity(unit_id) else {
            return;
        };
        let current = match worker.order {
            EntityOrder::Gather { resource_id, .. } => Some(resource_id),
            _ => None,
        };
        if current
            .and_then(|id| self.entity(id))
            .is_some_and(|e| Some(&e.kind) == needs.first())
        {
            return;
        }
        let mut deposits: Vec<_> = visible
            .get_or_insert_with(|| self.visible_entities(seat, 0))
            .iter()
            .filter_map(|&id| {
                let e = self.entity(id)?;
                let priority = needs.iter().position(|k| *k == e.kind)?;
                Some((priority, self.surface_distance(unit_id, id)?, id))
            })
            .collect();
        deposits.sort_by(|a, b| {
            a.0.cmp(&b.0)
                .then_with(|| a.1.total_cmp(&b.1))
                .then(a.2.cmp(&b.2))
        });
        for (_, _, resource_id) in deposits {
            if current == Some(resource_id)
                || self
                    .command(
                        seat,
                        Command::Gather {
                            unit_id,
                            resource_id,
                        },
                    )
                    .is_ok()
            {
                return;
            }
        }
    }

    fn expand_camp(&mut self, seat: u8, builder_id: u32, town: Pose, kind: EntityKind) -> bool {
        use EntityKind::*;
        let anchors: Vec<_> = self
            .entities
            .iter()
            .filter(|e| {
                e.owner == Some(seat)
                    && e.body_id == 0
                    && e.hp > 0
                    && matches!(e.kind, TownCentre | Barracks)
            })
            .filter_map(|e| Some((e.pose(town.body())?, e.kind.sight())))
            .collect();
        // Keep the entire footprint within sight of a finished building.
        // Leave the inner resource belt open and gaps between neighbouring halls.
        for (origin, sight) in anchors {
            for i in 0..16 {
                let Some(site) = origin
                    .turn(f64::from(i) * std::f64::consts::TAU / 16.)
                    .and_then(|p| p.advance(sight - kind.footprint() - 0.1))
                else {
                    continue;
                };
                if town.distance(site).is_none_or(|d| d < 17.) {
                    continue;
                }
                if self
                    .command(
                        seat,
                        Command::FoundBuilding {
                            builder_id,
                            kind,
                            body_id: 0,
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
    use EntityKind::*;

    fn count(game: &System, kind: EntityKind) -> usize {
        game.entities
            .iter()
            .filter(|e| e.owner == Some(1) && e.kind == kind)
            .count()
    }

    #[test]
    fn harvest_build_research_and_replay() {
        for (seed, start) in [(42, 1), (7, 10), (123, 14)] {
            let mut game = System::standard(seed, 2, 2, start).unwrap();
            let initial = game.snapshot();
            let mut ages = vec![start];
            let mut resumed = None;
            for _ in 0..60000 {
                game.step();
                if let Some(copy) = &mut resumed {
                    System::step(copy);
                } else if game
                    .advancement(1)
                    .is_some_and(|age| age.remaining.is_some())
                {
                    resumed = Some(System::from_json(&game.to_json().unwrap()).unwrap());
                }
                let ai = &game.players[1];
                if ages.last() != Some(&ai.epoch) {
                    ages.push(ai.epoch)
                }
                if ai.space_flight {
                    break;
                }
            }
            eprintln!(
                "seed {seed}, start {start}: {} ticks, {:?}, {:?}",
                game.tick, ages, game.players[1].stock
            );
            assert_eq!(ages, (start..=15).collect::<Vec<_>>());
            assert_eq!(
                count(&game, Barracks),
                age_required(start.into(), 14, 15, true) as usize
            );
            assert!(count(&game, Soldier) >= 4);
            assert_eq!(game.players[0], initial.players[0]);
            assert_eq!(resumed.unwrap().snapshot(), game.snapshot());
            assert_eq!(
                replay(initial, &[], game.tick).unwrap().snapshot(),
                game.snapshot()
            );
        }
    }

    #[test]
    fn hidden_deposits_and_other_worlds_are_not_targeted() {
        let mut game = System::standard(42, 2, 2, 1).unwrap();
        let visible = game.visible_entities(1, 0);
        game.entities
            .retain(|e| !visible.contains(&e.id) || !e.kind.is_resource());
        assert!(
            game.entities
                .iter()
                .any(|e| e.kind == Gold && e.body_id == 0)
        );
        assert!(
            game.entities
                .iter()
                .any(|e| e.kind == Gold && e.body_id == 1)
        );
        for _ in 0..100 {
            game.step();
            assert!(
                game.entities
                    .iter()
                    .filter(|e| e.owner == Some(1) && e.kind == Villager)
                    .all(|e| matches!(
                        e.order,
                        EntityOrder::Idle | EntityOrder::FoundBuilding { .. }
                    ))
            );
        }
    }

    #[test]
    fn wood_shortage_and_worker_losses_do_not_stall_construction() {
        let mut game = System::standard(7, 2, 2, 14).unwrap();
        game.players[1].stock.wood = 0;
        let lost = game
            .entities
            .iter()
            .find(|e| e.owner == Some(1) && e.kind == Villager)
            .unwrap()
            .id;
        game.entities.retain(|e| e.id != lost);
        for _ in 0..2500 {
            game.step();
            if game.players[1].space_flight {
                break;
            }
        }
        assert_eq!(count(&game, Villager), 4);
        assert_eq!(count(&game, Barracks), 2);
        assert!(game.players[1].space_flight);
    }

    #[test]
    fn old_ai_only_defends() {
        let mut initial = System::standard(42, 2, 2, 14).unwrap().snapshot();
        initial.version = 4;
        let game = replay(initial, &[], 800).unwrap();
        assert_eq!(count(&game, Barracks), 1);
        assert_eq!(count(&game, Soldier), 4);
        assert_eq!(game.players[1].epoch, 14);
        assert_eq!(game.players[1].stock.food, 15000 - 2 * Soldier.cost().food);
    }
}
