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
    Upgrade = 5,
    Research = 6,
    Priest = 7,
    Prophet = 8,
}
impl JobKind {
    pub(super) fn unit(self) -> Option<EntityKind> {
        match self {
            Self::Villager => Some(EntityKind::Villager),
            Self::Soldier => Some(EntityKind::Soldier),
            Self::Priest => Some(EntityKind::Priest),
            Self::Prophet => Some(EntityKind::Prophet),
            Self::Advance | Self::Upgrade | Self::Research => None,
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
    if snapshot.wonders.is_some() && !snapshot.players.first()?.arsenal {
        return None;
    }
    super::wonders::validate(
        snapshot.wonders.as_ref(),
        snapshot.players.len(),
        &snapshot.entities,
    )?;
    let mut queued = 0u32;
    let active = snapshot.players.first()?.infantry.is_some();
    if snapshot.morale_mode.is_some() && !snapshot.shared_sites
        || snapshot.continuous_gather
            && (!snapshot.limited_workplaces || !snapshot.shared_economy || snapshot.version < 2)
        || active && !snapshot.shared_sites
        || snapshot.players.iter().any(|p| {
            p.infantry.is_some() != active
                || p.arsenal != snapshot.players[0].arsenal
                || p.arsenal && !active
                || p.workshop != snapshot.players[0].workshop
                || p.workshop && !p.arsenal
                || p.medicine != snapshot.players[0].medicine
                || p.medicine && (!p.arsenal || p.economy.is_none())
                || p.university != snapshot.players[0].university
                || p.university && (!p.arsenal || p.economy.is_none())
                || p.clergy != snapshot.players[0].clergy
                || p.clergy && !(p.medicine && p.university && p.workshop)
                || !p.valid_unlocks()
                || p.economy.is_some() != snapshot.players[0].economy.is_some()
                || p.economy.as_ref().is_some_and(|done| {
                    done.iter().any(|id| {
                        super::economy::by_id(*id).is_none_or(|tech| {
                            tech.epoch > p.epoch
                                || !p.teaches(tech)
                                || tech.requires.is_some_and(|need| !done.contains(&need))
                        })
                    }) || done.windows(2).any(|pair| pair[0] >= pair[1])
                })
        })
    {
        return None;
    }
    let mut upgrades = std::collections::BTreeSet::new();
    for e in snapshot
        .entities
        .iter()
        .chain(snapshot.transfers.iter().flat_map(|t| &t.passengers))
    {
        if e.queue.len() > 8 {
            return None;
        }
        if snapshot.morale_mode.is_none()
            && (e.kind == EntityKind::House
                || matches!(
                    e.order,
                    EntityOrder::FoundBuilding {
                        kind: EntityKind::House,
                        ..
                    }
                ))
        {
            return None;
        }
        if snapshot.version < 3
            && ((!snapshot.continuous_gather && e.cargo.is_some())
                || (e.kind as u32 > EntityKind::Mineral as u32
                    && !(snapshot.shared_sites
                        && matches!(
                            e.kind,
                            EntityKind::Barracks
                                | EntityKind::House
                                | EntityKind::Granary
                                | EntityKind::Farm
                                | EntityKind::Archery
                                | EntityKind::Stable
                                | EntityKind::Hospital
                                | EntityKind::University
                                | EntityKind::Temple
                                | EntityKind::Priest
                                | EntityKind::Prophet
                                | EntityKind::Workshop
                        )
                        || snapshot.shared_sites && e.kind.is_wonder())))
        {
            return None;
        }
        if (snapshot.version >= 3 || snapshot.continuous_gather)
            && (e.carry > super::CARRY_CAP
                || (e.carry != 0) != e.cargo.is_some()
                || e.cargo.is_some_and(|(kind, _)| {
                    (!kind.is_resource() && kind != EntityKind::Farm)
                        || e.kind != EntityKind::Villager
                }))
        {
            return None;
        }
        let site = match e.order {
            EntityOrder::FoundBuilding { kind, .. } => kind,
            _ => e.kind,
        };
        if !snapshot.players[0].arsenal && matches!(site, EntityKind::Archery | EntityKind::Stable)
        {
            return None;
        }
        if !snapshot.players[0].knows(site)
            || !snapshot.players[0].workshop && site == EntityKind::Workshop
            || !super::hospital::valid_villager(e, &snapshot.players)
            || !super::university::valid_building(e, &snapshot.players)
            || !super::clergy::valid_clergy(e, &snapshot.players)
        {
            return None;
        }
        if (active && e.kind == EntityKind::Soldier) != e.troop.is_some() {
            return None;
        }
        if let Some(id) = e.troop {
            let p = snapshot.players.get(e.owner? as usize)?;
            if e.max_hp != e.weapon()?.hp as i32
                || !super::clergy::known_troop(p, id)
                    && (!p.valid_troop(id) || p.equipped(id) != id)
            {
                return None;
            }
        }
        for job in &e.queue {
            if job.kind == JobKind::Research {
                let owner = e.owner?;
                let p = snapshot.players.get(owner as usize)?;
                let id = u8::try_from(job.troop?).ok()?;
                let tech = super::economy::by_id(id)?;
                if p.economy.is_none()
                    || !p.teaches(tech)
                    || e.kind != tech.site
                    || job.ticks_left == 0
                    || job.ticks_left > tech.ticks
                    || p.economy.as_ref()?.contains(&id)
                {
                    return None;
                }
                continue;
            }
            if (active && matches!(job.kind, JobKind::Soldier | JobKind::Upgrade))
                != job.troop.is_some()
            {
                return None;
            }
            if let Some(id) = job.troop {
                let owner = e.owner?;
                let p = snapshot.players.get(owner as usize)?;
                if e.kind != super::troop_home(id) || job.ticks_left > p.job_quote(job)?.1 {
                    return None;
                }
                if job.kind == JobKind::Upgrade {
                    if !upgrades.insert((owner, id)) || !p.valid_research(id) {
                        return None;
                    }
                } else if !p.valid_troop(id) {
                    return None;
                }
                continue;
            }
            if job.kind == JobKind::Upgrade {
                return None;
            }
            if let Some(unit) = job.kind.unit() {
                if !super::training_allowed(snapshot.version, snapshot.shared_sites, e.kind, unit)
                    || job.ticks_left > unit.duration(snapshot.shared_economy)
                {
                    return None;
                }
                continue;
            }
            let seat = e.owner?;
            let player = snapshot.players.get(usize::from(seat))?;
            if e.kind != EntityKind::TownCentre
                || snapshot.version < 3
                || player.epoch >= snapshot.end_epoch.unwrap_or_else(|| player.profile.last())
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
        let required = age_required(
            p.start_epoch?.into(),
            p.epoch.into(),
            self.end_epoch().into(),
            p.profile.expansion(),
        );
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
        // Preserve the original payment even if a different barracks finished an upgrade.
        let job = &site.queue[index as usize];
        let price = if job.troop.is_some() {
            self.players[seat as usize]
                .job_quote(job)
                .ok_or(CommandError::InvalidTarget)?
                .0
        } else {
            match kind.unit() {
                Some(unit) => unit.cost(),
                None => {
                    self.advancement(seat)
                        .ok_or(CommandError::AgeUnavailable)?
                        .price
                }
            }
        };
        self.players[usize::from(seat)].stock.credit(price);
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
                troop: None,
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
            EntityKind::Berries | EntityKind::Farm => &mut stock.food,
            _ => &mut stock.iron,
        };
        *balance += std::mem::take(&mut e.carry);
        let body = e.body_id;
        if let Some(r) = self.entity(next).filter(|r| {
            (r.kind.is_resource() || self.active_field(r, Some(owner))) && r.body_id == body
        }) {
            if r.hp > 0 {
                let _ = self.start_gather(idx, next, r.up);
            } else if self.continuous_gather {
                // A coworker depleted the target earlier in this same tick.
                self.entities[idx].order = EntityOrder::Gather {
                    resource_id: next,
                    effort: None,
                };
            }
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
