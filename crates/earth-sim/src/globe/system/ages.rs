//! Age progression uses the same catalogue, work clock and priority as the river match.
use super::{
    CommandError, EntityKind, EntityOrder, ProductionJob, Stock, System, SystemSnapshot,
    settlement::{Camp, offset},
};
use crate::{
    production::age_slot,
    progression::{age_food, age_mineral, age_ms, age_required},
};
use serde::{Deserialize, Serialize};

// Preserve the old job names in JSON and their numeric values in v1/v2 hashes.
#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
pub enum JobKind {
    Villager = 2,
    Soldier = 3,
    Advance = 4,
}
impl JobKind {
    pub(super) fn unit(self) -> Option<EntityKind> {
        match self {
            Self::Villager => Some(EntityKind::Villager),
            Self::Soldier => Some(EntityKind::Soldier),
            Self::Advance => None,
        }
    }
}

#[derive(Clone, Copy, Debug, Serialize)]
pub struct Advancement {
    pub target: u8,
    pub price: Stock,
    pub ticks: u32,
    pub required: u32,
    pub built: u32,
    pub remaining: Option<u32>,
}

pub(super) fn validate(snapshot: &SystemSnapshot) -> Option<()> {
    let mut queued = 0u32;
    for e in snapshot
        .entities
        .iter()
        .chain(snapshot.transfers.iter().flat_map(|t| &t.passengers))
    {
        if e.queue.len() > 8 {
            return None;
        }
        if snapshot.version < 3 {
            if e.cargo.is_some() || e.kind as u32 > EntityKind::Mineral as u32 {
                return None;
            }
        } else if e.carry > super::CARRY_CAP
            || (e.carry != 0) != e.cargo.is_some()
            || e.cargo
                .is_some_and(|(kind, _)| !kind.is_resource() || e.kind != EntityKind::Villager)
        {
            return None;
        }
        for job in &e.queue {
            if let Some(unit) = job.kind.unit() {
                if !super::training_allowed(snapshot.version, e.kind, unit)
                    || job.ticks_left > unit.build_ticks()
                {
                    return None;
                }
                continue;
            }
            let seat = e.owner?;
            let player = snapshot.players.get(usize::from(seat))?;
            if e.kind != EntityKind::TownCentre
                || snapshot.version < 3
                || player.epoch >= 15
                || queued & (1 << seat) != 0
                || !(1..=age_ms(u32::from(player.epoch) + 1) / 500).contains(&job.ticks_left)
            {
                return None;
            }
            queued |= 1 << seat;
        }
    }
    Some(())
}

impl System {
    pub(super) fn populate_ages(&mut self, home: &[Camp], moon: &[Camp], second: &[Camp]) {
        use EntityKind::*;
        for (seat, camp) in home.iter().enumerate() {
            // The common large-camp generator sets aside these foundations.
            for &(id, pose) in &camp.entities {
                let kind = match id {
                    4 => TownCentre,
                    5 => Barracks,
                    6 => Villager,
                    7 => Soldier,
                    _ => continue,
                };
                self.spawn(Some(seat as u8), kind, pose);
            }
            // Five additional patches cover a complete I–XV route with the
            // standard deathmatch stock even when both seats stay at home.
            for (x, z) in [
                (-14., -8.),
                (-16., -6.),
                (-17., -3.),
                (-16., 0.),
                (-15., 3.),
            ] {
                self.spawn(None, Berries, offset(camp.centre, x, z));
            }
        }
        for camp in home.iter().chain(moon).chain(second) {
            for &(id, pose) in &camp.entities {
                let kind = match id {
                    0 => Stone,
                    1 => Iron,
                    2 => Gold,
                    3 => Tree,
                    8 => Berries,
                    _ => continue,
                };
                self.spawn(None, kind, pose);
            }
        }
    }

    pub fn advancement(&self, seat: u8) -> Option<Advancement> {
        let p = self.players.get(usize::from(seat))?;
        let required = age_required(p.start_epoch?.into(), p.epoch.into(), 15, true);
        if required == 0 {
            return None;
        }
        let target = p.epoch + 1;
        let gold = age_mineral(target.into());
        let mut built = 0;
        let mut remaining = None;
        for e in self
            .entities
            .iter()
            .filter(|e| e.owner == Some(seat) && e.hp > 0)
        {
            if e.kind == EntityKind::Barracks {
                built += 1;
            }
            if let Some(job) = e.queue.iter().find(|job| job.kind == JobKind::Advance) {
                remaining = Some(job.ticks_left);
            }
        }
        Some(Advancement {
            target,
            price: Stock {
                food: age_food(target.into()),
                gold,
                iron: gold,
                ..Stock::default()
            },
            ticks: age_ms(target.into()) / 500,
            required,
            built,
            remaining,
        })
    }

    pub(super) fn cancel_job(
        &mut self,
        seat: u8,
        building: u32,
        index: u32,
        length: u32,
        kind: JobKind,
    ) -> Result<(), CommandError> {
        let i = self
            .entities
            .iter()
            .position(|e| e.id == building && e.hp > 0)
            .ok_or(CommandError::UnknownEntity)?;
        let site = &self.entities[i];
        if site.owner != Some(seat) {
            return Err(CommandError::NotOwned);
        }
        let matches = site
            .queue
            .get(index as usize)
            .is_some_and(|job| job.kind == kind);
        if crate::production::cancel_slot(site.queue.len() as u32, length, index, matches) < 0 {
            return Err(CommandError::InvalidTarget);
        }
        // Unit prices are fixed. An age is unique per seat and cannot change
        // until its job has left the queue.
        let price = match kind.unit() {
            Some(unit) => unit.cost(),
            None => {
                self.advancement(seat)
                    .ok_or(CommandError::AgeUnavailable)?
                    .price
            }
        };
        let stock = &mut self.players[usize::from(seat)].stock;
        stock.food = stock.food.saturating_add(price.food);
        stock.wood = stock.wood.saturating_add(price.wood);
        stock.stone = stock.stone.saturating_add(price.stone);
        stock.gold = stock.gold.saturating_add(price.gold);
        stock.iron = stock.iron.saturating_add(price.iron);
        self.entities[i].queue.remove(index as usize);
        Ok(())
    }

    pub(super) fn advance_epoch(&mut self, seat: u8, building: u32) -> Result<(), CommandError> {
        let next = self.advancement(seat).ok_or(CommandError::AgeUnavailable)?;
        let town = self
            .entities
            .iter_mut()
            .find(|e| e.id == building && e.hp > 0)
            .ok_or(CommandError::UnknownEntity)?;
        if town.owner != Some(seat) {
            return Err(CommandError::NotOwned);
        }
        if town.kind != EntityKind::TownCentre {
            return Err(CommandError::InvalidTarget);
        }
        let slot = age_slot(
            town.queue.len() as u32,
            true,
            next.remaining.is_some(),
            next.built,
            next.required,
        );
        if slot < 0 {
            return Err(if slot == -1 {
                CommandError::QueueFull
            } else {
                CommandError::AgeUnavailable
            });
        }
        if !self.players[usize::from(seat)].stock.deduct(next.price) {
            return Err(CommandError::InsufficientResources);
        }
        town.queue.insert(
            slot as usize,
            ProductionJob {
                kind: JobKind::Advance,
                ticks_left: next.ticks,
            },
        );
        Ok(())
    }

    pub(super) fn deposit_cargo(&mut self, idx: usize) {
        let e = &mut self.entities[idx];
        e.order = EntityOrder::Idle;
        let (Some(owner), Some((kind, next))) = (e.owner, e.cargo.take()) else {
            return;
        };
        let stock = &mut self.players[usize::from(owner)].stock;
        let balance = match kind {
            EntityKind::Tree => &mut stock.wood,
            EntityKind::Gold => &mut stock.gold,
            EntityKind::Stone => &mut stock.stone,
            EntityKind::Berries => &mut stock.food,
            _ => &mut stock.iron,
        };
        *balance += std::mem::take(&mut e.carry);
        let body = e.body_id;
        if self
            .entity(next)
            .is_some_and(|r| r.kind.is_resource() && r.body_id == body && r.hp > 0)
        {
            self.entities[idx].order = EntityOrder::Gather { resource_id: next };
        }
    }
}

/// Shared native/WASM fixture. Start from the regular camp, collect food,
/// finish a second barracks, save during research and unlock space flight.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn globe_age_audit(seed: u32) -> u64 {
    audit(seed).unwrap_or_default()
}

fn audit(seed: u32) -> Option<u64> {
    use super::Command;
    let mut game = System::standard(seed, 2, 0, 14)?;
    let town = game
        .entities
        .iter()
        .find(|e| e.owner == Some(0) && e.kind == EntityKind::TownCentre)?;
    let building_id = town.id;
    let target = offset(town.pose(game.body(0)?)?, 0., -23.);
    let mut workers = game
        .entities
        .iter()
        .filter(|e| e.owner == Some(0) && e.kind == EntityKind::Villager);
    let builder_id = workers.next()?.id;
    let unit_id = workers.next()?.id;
    let resource_id = game
        .entities
        .iter()
        .find(|e| e.kind == EntityKind::Berries)?
        .id;
    game.command(
        0,
        Command::FoundBuilding {
            builder_id,
            kind: EntityKind::Barracks,
            body_id: 0,
            target_up: target.up(),
            target_forward: target.forward(),
        },
    )
    .ok()?;
    game.command(
        0,
        Command::Gather {
            unit_id,
            resource_id,
        },
    )
    .ok()?;
    for _ in 0..200 {
        game.step();
    }
    if game.players[0].stock.food <= 15000 {
        return None;
    }
    game.command(0, Command::Advance { building_id }).ok()?;
    let duration = game.advancement(0)?.ticks;
    for _ in 0..duration / 2 {
        game.step();
    }
    let mut restored = System::from_json(&game.to_json().ok()?)?;
    for _ in duration / 2..duration {
        restored.step();
    }
    restored.players[0]
        .space_flight
        .then(|| restored.sim_hash())
}
