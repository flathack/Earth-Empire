//! Barracks use the same object catalogue and unlock predicate as rectangular
//! free play. Queued recruits retain the paid object for time and refunds.
use super::arsenal::{ARCHERY, STABLE, gear, home};
use super::workshop::SIEGE;
use super::{CommandError, Entity, EntityKind, JobKind, PlayerState, ProductionJob, Stock, System};
use crate::troops::{Price, Troop};
use serde::Serialize;

const ROSTER: [u32; 32] = [
    170, 20, 262, 24, 21, 22, 25, 677, 678, 23, 26, 28, 29, 368, 676, 673, 512, 30, 679, 152, 657,
    121, 204, 674, 31, 149, 92, 219, 19, 150, 151, 788,
];
const MAIN: [u32; 14] = [788, 151, 150, 31, 204, 30, 29, 28, 368, 26, 25, 24, 21, 20];

fn price(p: Price) -> Stock {
    let mut stock = Stock::default();
    match p {
        Price::FoodGold(food, gold) => {
            stock.food = food;
            stock.gold = gold
        }
        Price::FoodIron(food, iron) => {
            stock.food = food;
            stock.iron = iron
        }
        Price::WoodIron(wood, iron) => {
            stock.wood = wood;
            stock.iron = iron
        }
        Price::WoodGold(wood, gold) => {
            stock.wood = wood;
            stock.gold = gold
        }
    }
    stock
}

#[derive(Clone, Copy, Debug, Serialize)]
pub struct Offer {
    pub object: u32,
    pub site: EntityKind,
    pub population: usize,
    pub previous: Option<u32>,
    pub upgrade: bool,
    pub cost: Stock,
    pub ticks: u32,
}

impl PlayerState {
    /// Barracks first, then the two sites that arrived with the arsenal.
    fn roster(&self) -> impl Iterator<Item = u32> + use<> {
        let more = if self.arsenal { ARCHERY.len() } else { 0 };
        ROSTER
            .into_iter()
            .chain(ARCHERY.into_iter().take(more))
            .chain(STABLE.into_iter().take(more))
            .chain(
                SIEGE
                    .into_iter()
                    .take(if self.workshop { SIEGE.len() } else { 0 }),
            )
    }

    fn catalogue(&self, id: u32) -> Option<Troop> {
        (ROSTER.contains(&id)
            || match home(id) {
                EntityKind::Barracks => false,
                EntityKind::Workshop => self.workshop,
                _ => self.arsenal,
            })
        .then(|| gear(id, self.profile.expansion()))
        .flatten()
    }

    /// Every step of a line that an earlier age has already opened.
    pub(super) fn starting_unlocks(&self) -> Vec<u32> {
        self.roster()
            .filter(|&id| {
                self.catalogue(id)
                    .is_some_and(|u| u.upgrade.is_some() && u.from <= self.epoch.into())
            })
            .collect()
    }

    fn successor(&self, id: u32) -> Option<u32> {
        self.infantry.as_ref()?.iter().copied().find(|&next| {
            self.catalogue(next)
                .and_then(|u| u.upgrade)
                .is_some_and(|(base, ..)| base == id)
        })
    }

    pub fn equipped(&self, mut id: u32) -> u32 {
        while let Some(next) = self.successor(id) {
            id = next
        }
        id
    }

    pub fn offers(&self) -> Vec<Offer> {
        let Some(unlocked) = &self.infantry else {
            return vec![];
        };
        self.roster()
            .filter_map(|object| {
                let u = self.catalogue(object)?;
                let previous = u.upgrade.map(|x| x.0);
                let base_ready = previous.is_some_and(|id| {
                    self.catalogue(id)
                        .is_some_and(|base| base.upgrade.is_none() || unlocked.contains(&id))
                });
                let action = crate::progression::troop_option(
                    self.epoch.into(),
                    u.from,
                    u.to,
                    previous.is_none() || unlocked.contains(&object),
                    base_ready,
                    self.successor(object).is_some(),
                );
                let (cost, ticks) = match action {
                    1 => (u.price, u.ticks),
                    2 => {
                        let (_, cost, ticks) = u.upgrade?;
                        (cost, ticks)
                    }
                    _ => return None,
                };
                Some(Offer {
                    object,
                    site: home(object),
                    population: self.seats(Some(object)),
                    previous,
                    upgrade: action == 2,
                    cost: price(cost),
                    ticks,
                })
            })
            .collect()
    }

    pub(super) fn main_unit(&self) -> Option<u32> {
        let rows = self.offers();
        MAIN.into_iter()
            .find(|id| rows.iter().any(|o| !o.upgrade && o.object == *id))
            .or_else(|| {
                rows.iter()
                    .find(|o| !o.upgrade && home(o.object) == EntityKind::Barracks)
                    .map(|o| o.object)
            })
    }

    pub fn job_quote(&self, job: &ProductionJob) -> Option<(Stock, u32)> {
        if job.kind == JobKind::Research {
            return super::economy::quote(u8::try_from(job.troop?).ok()?);
        }
        let u = self.catalogue(job.troop?)?;
        if job.kind == JobKind::Upgrade {
            let (_, cost, ticks) = u.upgrade?;
            Some((price(cost), ticks))
        } else {
            Some((price(u.price), u.ticks))
        }
    }

    pub(super) fn valid_troop(&self, id: u32) -> bool {
        self.catalogue(id).is_some_and(|u| {
            u.from <= self.epoch.into()
                && (u.upgrade.is_none()
                    || self
                        .infantry
                        .as_ref()
                        .is_some_and(|list| list.contains(&id)))
        })
    }
    pub(super) fn valid_research(&self, id: u32) -> bool {
        !self.valid_troop(id)
            && self.catalogue(id).is_some_and(|u| {
                u.from <= self.epoch.into()
                    && u.upgrade.is_some_and(|(base, ..)| self.valid_troop(base))
            })
    }

    pub(super) fn valid_unlocks(&self) -> bool {
        let Some(list) = &self.infantry else {
            return true;
        };
        list.len() <= self.roster().count()
            && list.iter().enumerate().all(|(i, &id)| {
                self.catalogue(id).is_some_and(|u| {
                    u.from <= self.epoch.into()
                        && !list[..i].contains(&id)
                        && u.upgrade.is_some_and(|(base, ..)| {
                            self.catalogue(base)
                                .is_some_and(|b| b.upgrade.is_none() || list[..i].contains(&base))
                        })
                })
            })
    }
}

impl Entity {
    pub(super) fn equip(&mut self, object: u32) {
        let max = gear(object, true).unwrap().hp as i32;
        self.hp = crate::civic::civic_health(self.hp.into(), self.max_hp.into(), max.into()) as i32;
        self.max_hp = max;
        self.troop = Some(object);
    }
    pub(super) fn weapon(&self) -> Option<Troop> {
        gear(self.troop?, true)
    }
}

impl System {
    pub fn with_infantry(mut self, enabled: bool) -> Option<Self> {
        if !enabled {
            return Some(self);
        }
        if self.tick != 0 || !self.shared_sites {
            return None;
        }
        for p in &mut self.players {
            p.infantry = Some(p.starting_unlocks());
            let first = p.main_unit()?;
            for e in self
                .entities
                .iter_mut()
                .filter(|e| e.owner == Some(p.seat) && e.kind == EntityKind::Soldier)
            {
                e.equip(first)
            }
        }
        Some(self)
    }

    pub fn upgrade_pending(&self, seat: u8, object: u32) -> bool {
        self.entities.iter().any(|e| {
            e.owner == Some(seat)
                && e.queue
                    .iter()
                    .any(|job| job.kind == JobKind::Upgrade && job.troop == Some(object))
        })
    }

    pub(super) fn order_infantry(
        &mut self,
        seat: u8,
        building: u32,
        object: u32,
        upgrade: bool,
        batch: bool,
    ) -> Result<(), CommandError> {
        let site = self
            .entities
            .iter()
            .find(|e| e.id == building && e.hp > 0)
            .ok_or(CommandError::UnknownEntity)?;
        if site.owner != Some(seat) {
            return Err(CommandError::NotOwned);
        }
        if site.kind != home(object) || upgrade && (batch || self.upgrade_pending(seat, object)) {
            return Err(CommandError::InvalidTarget);
        }
        let player = &self.players[seat as usize];
        let quote = player
            .offers()
            .into_iter()
            .find(|o| o.object == object && o.upgrade == upgrade)
            .ok_or(CommandError::AgeUnavailable)?;
        let kind = if upgrade {
            JobKind::Upgrade
        } else {
            JobKind::Soldier
        };
        self.enqueue_units(
            seat,
            building,
            ProductionJob {
                kind,
                ticks_left: quote.ticks,
                troop: Some(object),
            },
            quote.cost,
            batch,
        )
    }

    pub(super) fn enqueue_units(
        &mut self,
        seat: u8,
        building: u32,
        job: ProductionJob,
        price: Stock,
        batch: bool,
    ) -> Result<(), CommandError> {
        let free = if job.kind.unit().is_some() {
            let seats = self.players[seat as usize].seats(job.troop);
            self.population(seat).map_or(usize::MAX, |p| p.free / seats)
        } else {
            usize::MAX
        };
        let site = self
            .entities
            .iter_mut()
            .find(|e| e.id == building)
            .ok_or(CommandError::UnknownEntity)?;
        let len = site.queue.len() as u32;
        if crate::production::queue_slot(len, false) < 0 {
            return Err(CommandError::QueueFull);
        }
        let stock = &mut self.players[seat as usize].stock;
        if free == 0 {
            return Err(CommandError::PopulationFull);
        }
        let (count, remaining) = stock.training_purchase(price, len, batch, free);
        if count == 0 {
            return Err(CommandError::InsufficientResources);
        }
        *stock = remaining;
        site.queue.extend(std::iter::repeat_n(job, count));
        Ok(())
    }

    pub(super) fn complete_upgrade(&mut self, owner: u8, object: u32) {
        let player = &mut self.players[owner as usize];
        let previous = player.catalogue(object).unwrap().upgrade.unwrap().0;
        player.infantry.as_mut().unwrap().push(object);
        for unit in self.entities.iter_mut().chain(
            self.transfers
                .iter_mut()
                .flat_map(|t| t.passengers.iter_mut()),
        ) {
            if unit.owner == Some(owner) && unit.troop == Some(previous) && unit.hp > 0 {
                unit.equip(object)
            }
        }
    }
}
