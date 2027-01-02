//! Temple, priests and conversion on the globe. Prices, ages, ranges and clocks
//! come from the tables of the rectangular maps. Universities protect their
//! surroundings. Matches without the flag know none of this.
use super::{
    CommandError, Entity, EntityKind, EntityOrder, JobKind, PlayerState, Stock, System,
    arsenal::gear,
    economy::{Resource, Tech},
    hospital::MEDICINE,
};
use crate::{
    abilities::{ward_covers, ward_epoch, ward_iron, ward_radius, ward_ticks, ward_wood},
    civic::civic_health,
    faith::{
        faith_cost, faith_delay, faith_epoch, faith_hp, faith_linked, faith_near, faith_permit,
        faith_progress, faith_range, faith_recovery, faith_speed, faith_ticks,
    },
    wonder_effects::wonder_babel,
};
use std::sync::LazyLock;

/// Numbers below belong to economic, medical and civil research.
const FIRST: u8 = 52;
/// Computer players keep this many priests at home.
pub(super) const AI_PRIESTS: usize = 2;

const WARDS: [(&str, &str, &str); 5] = [
    ("philosophy", "Philosophie", "Philosophy"),
    ("lawSchools", "Rechtsschulen", "Law schools"),
    (
        "scientificMethod",
        "Wissenschaftliche Methode",
        "Scientific method",
    ),
    ("civilLiberty", "Bürgerfreiheit", "Civil liberty"),
    ("digitalLibrary", "Digitale Bibliothek", "Digital library"),
];

/// Row in the shared table, key and names.
const LINES: [(u32, &str, &str, &str, Resource); 9] = [
    (4, "priestHp", "Fasten", "Fasting", Resource::PriestHealth),
    (
        5,
        "priestSpeed",
        "Wanderpredigt",
        "Itinerant ministry",
        Resource::PriestSpeed,
    ),
    (
        6,
        "conversionRange",
        "Redekunst",
        "Oratory",
        Resource::Oratory,
    ),
    (7, "conversionTarget", "", "", Resource::Persuasion),
    (
        8,
        "conversionCooldown",
        "Besinnung",
        "Contemplation",
        Resource::Contemplation,
    ),
    // These four belong to the prophets and came one revision later.
    (
        0,
        "prophetHp",
        "Standhaftigkeit",
        "Fortitude",
        Resource::ProphetHealth,
    ),
    (
        1,
        "prophetSpeed",
        "Pilgerwege",
        "Pilgrim roads",
        Resource::ProphetSpeed,
    ),
    (
        2,
        "prophetRange",
        "Weitsicht",
        "Foresight",
        Resource::Foresight,
    ),
    (
        3,
        "templeWard",
        "Zuflucht",
        "Sanctuary",
        Resource::Sanctuary,
    ),
];
const PERSUASION: [(&str, &str); 2] = [
    ("Priester bekehren", "Convert priests"),
    ("Gebäude bekehren", "Convert buildings"),
];

/// Five wards of the university, sixteen steps for priests, fourteen for
/// prophets and their temples.
pub(super) static DEVOTION: LazyLock<Vec<Tech>> = LazyLock::new(|| {
    let blank = MEDICINE[0];
    let mut rows = Vec::new();
    for (index, (key, de, en)) in WARDS.into_iter().enumerate() {
        let level = index as u32 + 1;
        let id = FIRST + rows.len() as u8;
        rows.push(Tech {
            id,
            key,
            de,
            en,
            epoch: ward_epoch(level) as u8,
            food: 0,
            wood: ward_wood(level),
            gold: 0,
            iron: ward_iron(level),
            ticks: ward_ticks(),
            resource: Resource::Ward,
            site: EntityKind::University,
            requires: (index > 0).then(|| id - 1),
            ..blank
        });
    }
    for (line, key, de, en, resource) in LINES {
        for rank in 1.. {
            let epoch = faith_epoch(line, rank);
            if epoch == 0 {
                break;
            }
            let id = FIRST + rows.len() as u8;
            // Built once for the whole process.
            let name = |text: &str, gap: &str| &*format!("{text}{gap}{rank}").leak();
            let (de, en) = if resource == Resource::Persuasion {
                PERSUASION[rank as usize - 1]
            } else {
                (name(de, " "), name(en, " "))
            };
            rows.push(Tech {
                id,
                key: name(key, ""),
                de,
                en,
                epoch: epoch as u8,
                food: faith_cost(line, rank, 0),
                wood: 0,
                gold: faith_cost(line, rank, 1),
                iron: 0,
                ticks: faith_ticks(),
                resource,
                site: EntityKind::Temple,
                requires: faith_linked(line, rank).then(|| id - 1),
                ..blank
            });
        }
    }
    rows
});

pub(super) fn building_cost() -> Stock {
    Stock {
        wood: 225,
        stone: 50,
        ..Stock::default()
    }
}

pub(super) fn priest_cost() -> Stock {
    Stock {
        food: 50,
        gold: 125,
        ..Stock::default()
    }
}

/// What a priest of this seat can do right now.
#[derive(Clone, Copy, Debug, PartialEq, serde::Serialize)]
pub struct Sermon {
    pub range: f64,
    pub recovery: u32,
    pub priests: bool,
    pub buildings: bool,
    /// Radius around every own university that no conversion crosses.
    pub ward: f64,
}

/// 1 = soldier, 2 = priest, 3 = building. Villagers, towns, fields and
/// wonders never change sides.
fn category(kind: EntityKind) -> u32 {
    use EntityKind::*;
    match kind {
        Soldier => 1,
        Priest => 2,
        Stable | Barracks | Archery | Workshop | House | University | Temple | Hospital => 3,
        _ => 0,
    }
}

impl PlayerState {
    pub(super) fn devotion(&self, resource: Resource) -> u32 {
        let Some(done) = self.economy.as_ref().filter(|_| self.clergy) else {
            return 0;
        };
        DEVOTION
            .iter()
            .filter(|tech| tech.resource == resource && done.contains(&tech.id))
            .count() as u32
    }

    /// Prophetic steps of earlier ages.
    pub(super) fn learn_prophecy(&mut self) {
        let epoch = self.epoch;
        if let Some(done) = self.economy.as_mut() {
            done.extend(
                DEVOTION
                    .iter()
                    .filter(|tech| tech.resource.prophetic() && tech.epoch < epoch)
                    .map(|tech| tech.id),
            );
        }
    }

    /// The two permissions do not build on each other.
    fn persuades(&self, rank: u8) -> bool {
        let Some(done) = self.economy.as_ref().filter(|_| self.clergy) else {
            return false;
        };
        DEVOTION
            .iter()
            .filter(|tech| tech.resource == Resource::Persuasion)
            .nth(usize::from(rank) - 1)
            .is_some_and(|tech| done.contains(&tech.id))
    }

    pub(super) fn priest_hp(&self) -> i32 {
        faith_hp(false, self.devotion(Resource::PriestHealth)) as i32
    }

    pub(super) fn priest_speed(&self) -> f64 {
        faith_speed(false, self.devotion(Resource::PriestSpeed))
    }

    /// None in matches from before the temple.
    pub fn sermon(&self) -> Option<Sermon> {
        self.clergy.then(|| Sermon {
            range: f64::from(faith_range(false, self.devotion(Resource::Oratory))),
            recovery: faith_recovery(false, self.devotion(Resource::Contemplation) > 0),
            priests: self.persuades(1),
            buildings: self.persuades(2),
            ward: f64::from(ward_radius(self.devotion(Resource::Ward))),
        })
    }
}

impl System {
    /// Call last of all research. The list of completed steps grows here.
    pub fn with_clergy(mut self, enabled: bool) -> Option<Self> {
        if !enabled {
            return Some(self);
        }
        if self.tick != 0 || !self.medicine() || !self.university() || !self.workshop() {
            return None;
        }
        for p in &mut self.players {
            p.clergy = true;
            let epoch = p.epoch;
            p.economy.as_mut()?.extend(
                DEVOTION
                    .iter()
                    .filter(|tech| !tech.resource.prophetic() && tech.epoch < epoch)
                    .map(|tech| tech.id),
            );
        }
        Some(self)
    }

    pub fn clergy(&self) -> bool {
        self.players.first().is_some_and(|p| p.clergy)
    }

    /// Every researched step changes the priests in the field at once.
    pub(super) fn ordain(&mut self, seat: u8, finished: Resource) {
        let max = self.players[usize::from(seat)].priest_hp();
        for unit in self
            .entities
            .iter_mut()
            .chain(self.transfers.iter_mut().flat_map(|t| &mut t.passengers))
            .filter(|e| e.owner == Some(seat) && e.kind == EntityKind::Priest && e.hp > 0)
        {
            if finished == Resource::PriestHealth {
                unit.hp = civic_health(unit.hp.into(), unit.max_hp.into(), max.into()) as i32;
                unit.max_hp = max;
            } else {
                let casting = match unit.order {
                    EntityOrder::Convert { ticks_left, .. } => ticks_left,
                    _ => 0,
                };
                unit.cooldown = (unit.cooldown + faith_recovery(false, true))
                    .saturating_sub(faith_recovery(false, false))
                    .max(casting);
            }
        }
    }

    fn sheltered(&self, target: &Entity) -> bool {
        let Some(owner) = target.owner else {
            return true;
        };
        let level = self.players[usize::from(owner)].devotion(Resource::Ward);
        self.entities.iter().any(|e| {
            e.kind == EntityKind::University
                && e.owner == target.owner
                && e.hp > 0
                && self
                    .surface_distance(e.id, target.id)
                    .is_some_and(|d| ward_covers(level, d, 0.))
        })
    }

    /// Checked when the order is given, in every step and for each bystander
    /// under the tower of Babel.
    fn convertible(&self, priest: &Entity, target: &Entity) -> bool {
        let (Some(seat), Some(defender)) = (priest.owner, target.owner) else {
            return false;
        };
        let (own, other) = (
            &self.players[usize::from(seat)],
            &self.players[usize::from(defender)],
        );
        if target.hp <= 0 || own.team == other.team {
            return false;
        }
        let Some(sermon) = own.sermon() else {
            return false;
        };
        let free = self
            .population(seat)
            .map_or(i32::MAX, |p| p.free.min(i32::MAX as usize) as i32);
        self.surface_distance(priest.id, target.id)
            .is_some_and(|d| faith_near(d, 0., sermon.range))
            && faith_permit(
                category(target.kind),
                sermon.priests,
                sermon.buildings,
                free,
                own.seats(target.troop) as u32,
            )
            && !self.sheltered(target)
    }

    pub(super) fn order_conversion(
        &mut self,
        seat: u8,
        unit_id: u32,
        target_id: u32,
    ) -> Result<(), CommandError> {
        let index = self
            .entities
            .iter()
            .position(|e| e.id == unit_id && e.hp > 0)
            .ok_or(CommandError::UnknownEntity)?;
        let priest = &self.entities[index];
        if priest.owner != Some(seat) {
            return Err(CommandError::NotOwned);
        }
        if priest.kind != EntityKind::Priest {
            return Err(CommandError::InvalidUnit);
        }
        if priest.cooldown > 0 {
            return Err(CommandError::Recovering);
        }
        let target = self
            .entity(target_id)
            .filter(|e| e.hp > 0)
            .ok_or(CommandError::InvalidTarget)?;
        if target.body_id != priest.body_id {
            return Err(CommandError::WrongBody);
        }
        if !self.convertible(priest, target) {
            return Err(CommandError::InvalidTarget);
        }
        let ticks_left = faith_delay(false);
        let recovery = self.players[usize::from(seat)]
            .sermon()
            .map_or(0, |s| s.recovery);
        let priest = &mut self.entities[index];
        priest.waypoints.clear();
        priest.order = EntityOrder::Convert {
            target_id,
            ticks_left,
        };
        priest.cooldown = ticks_left + recovery;
        Ok(())
    }

    /// Resolve in stable entity order after movement and combat. Places are
    /// counted again for each conversion, including earlier ones this step.
    pub(super) fn preach(&mut self) {
        if !self.clergy() {
            return;
        }
        for index in 0..self.entities.len() {
            let EntityOrder::Convert {
                target_id,
                ticks_left,
            } = self.entities[index].order
            else {
                continue;
            };
            let priest = &self.entities[index];
            let allowed = self
                .entity(target_id)
                .is_some_and(|target| self.convertible(priest, target));
            match faith_progress(ticks_left, allowed) {
                left @ 1.. => {
                    self.entities[index].order = EntityOrder::Convert {
                        target_id,
                        ticks_left: left as u32,
                    };
                }
                0 => {
                    let crowd = self.babel_crowd(index, target_id);
                    self.entities[index].order = EntityOrder::Idle;
                    self.change_sides(index, target_id);
                    let mut extra = 0;
                    for id in crowd {
                        let willing = self
                            .entity(id)
                            .is_some_and(|e| self.convertible(&self.entities[index], e));
                        if willing && wonder_babel(0., 0., extra) {
                            self.change_sides(index, id);
                            extra += 1;
                        }
                    }
                }
                _ => self.entities[index].order = EntityOrder::Idle,
            }
        }
    }

    /// Soldiers next to the target, nearest first. Needs the tower of Babel.
    fn babel_crowd(&self, priest: usize, target_id: u32) -> Vec<u32> {
        let owner = self.entities[priest].owner;
        let tower = self.wonders.is_some()
            && self
                .entities
                .iter()
                .any(|e| e.kind == EntityKind::Babel && e.owner == owner && e.hp > 0);
        if !tower
            || self
                .entity(target_id)
                .is_none_or(|e| e.kind != EntityKind::Soldier)
        {
            return vec![];
        }
        let mut crowd: Vec<_> = self
            .entities
            .iter()
            .filter(|e| e.kind == EntityKind::Soldier && e.id != target_id && e.owner != owner)
            .filter_map(|e| Some((self.surface_distance(target_id, e.id)?, e.id)))
            .filter(|&(d, _)| wonder_babel(d, 0., 0))
            .collect();
        crowd.sort_by(|a, b| a.0.total_cmp(&b.0).then(a.1.cmp(&b.1)));
        crowd.into_iter().map(|(_, id)| id).collect()
    }

    fn change_sides(&mut self, priest: usize, target_id: u32) {
        let Some(seat) = self.entities[priest].owner else {
            return;
        };
        let Some(index) = self.entities.iter().position(|e| e.id == target_id) else {
            return;
        };
        self.stop_order(index);
        let player = &self.players[usize::from(seat)];
        let target = &mut self.entities[index];
        target.owner = Some(seat);
        // Paid orders and the rally point of the former owner stay private.
        target.queue.clear();
        let max = match target.kind {
            EntityKind::Priest => player.priest_hp(),
            kind if kind.is_building() => player.building_hp(kind),
            _ => target.max_hp,
        };
        if max != target.max_hp {
            target.hp = civic_health(target.hp.into(), target.max_hp.into(), max.into()) as i32;
            target.max_hp = max;
        }
        // Nobody keeps shooting at a new friend.
        let team = player.team;
        for i in 0..self.entities.len() {
            let e = &self.entities[i];
            let friend = e
                .owner
                .is_some_and(|o| self.players[usize::from(o)].team == team);
            if friend
                && matches!(e.order, EntityOrder::Attack { target_id: id, .. } if id == target_id)
            {
                self.stop_order(i);
            }
        }
    }

    /// Computer players keep priests near the temple and win over intruders.
    pub(super) fn guide_priests(&mut self, seat: u8) {
        if !self.clergy() {
            return;
        }
        let mine = |e: &&Entity| e.owner == Some(seat) && e.hp > 0;
        let priests: Vec<_> = self
            .entities
            .iter()
            .filter(mine)
            .filter(|e| e.kind == EntityKind::Priest)
            .map(|e| {
                (
                    e.id,
                    e.body_id,
                    e.cooldown == 0 && e.order == EntityOrder::Idle,
                )
            })
            .collect();
        let temple = self
            .entities
            .iter()
            .filter(mine)
            .find(|e| e.kind == EntityKind::Temple && e.queue.is_empty())
            .map(|e| e.id);
        if let Some(building_id) = temple
            && priests.len() < AI_PRIESTS
        {
            let mut spare = self.players[usize::from(seat)].stock;
            let age = self
                .advancement(seat)
                .filter(|age| age.remaining.is_none())
                .map_or(Stock::default(), |age| age.price);
            if spare.deduct(age) && spare.can_afford(priest_cost()) {
                let _ = self.command(
                    seat,
                    super::Command::Train {
                        building_id,
                        kind: EntityKind::Priest,
                    },
                );
            }
        }
        for (unit_id, body_id, ready) in priests {
            if !ready {
                continue;
            }
            let Some(priest) = self.entity(unit_id) else {
                continue;
            };
            let target = self
                .visible_entities(seat, body_id)
                .into_iter()
                .filter_map(|id| {
                    let e = self.entity(id).filter(|e| self.convertible(priest, e))?;
                    Some((category(e.kind), self.surface_distance(unit_id, id)?, id))
                })
                .min_by(|a, b| a.0.cmp(&b.0).then(a.1.total_cmp(&b.1)).then(a.2.cmp(&b.2)));
            if let Some((_, _, target_id)) = target {
                let _ = self.order_conversion(seat, unit_id, target_id);
            }
        }
    }
}

/// Saved priests must match the research of their owner. Converted soldiers
/// may carry weapons that the new owner has never studied.
pub(super) fn valid_clergy(e: &Entity, players: &[PlayerState]) -> bool {
    let Some(player) = e.owner.and_then(|seat| players.get(usize::from(seat))) else {
        return e.kind != EntityKind::Priest;
    };
    let clock = match e.order {
        EntityOrder::Convert { ticks_left, .. } => {
            e.kind == EntityKind::Priest
                && (1..=faith_delay(false)).contains(&ticks_left)
                && ticks_left <= e.cooldown
        }
        _ => true,
    };
    let trainee = e.queue.iter().any(|job| job.kind == JobKind::Priest);
    clock
        && (!trainee || e.kind == EntityKind::Temple)
        && (e.kind != EntityKind::Priest
            || player.clergy
                && e.max_hp == player.priest_hp()
                && e.hp <= e.max_hp
                && e.cooldown <= faith_delay(false) + faith_recovery(false, false))
}

/// A unit that the catalogue knows, whoever trained it.
pub(super) fn known_troop(player: &PlayerState, object: u32) -> bool {
    player.clergy && gear(object, player.profile.expansion()).is_some()
}
