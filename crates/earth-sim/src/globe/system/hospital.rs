//! Hospital and medical research on the globe. Prices, ages, working time and
//! effects come from the tables of the rectangular maps. Matches without the
//! flag keep their weaker villagers and never see the building.
use super::{
    Command, Entity, EntityKind, PlayerState, Stock, System,
    economy::{Resource, Tech},
};
use crate::medicine::{
    EPOCHS, care_radius, medical_attack, medical_hp, medical_population, medical_pulse,
    medical_rate, medical_speed, medicine_cost, medicine_ticks,
};
use std::sync::LazyLock;

/// Shared hit points of a villager before any medical research.
const VILLAGER_HP: u32 = 65;
/// Numbers below belong to economic research.
const FIRST: u8 = 28;

const LINES: [(&str, &str, &str, Resource); 4] = [
    (
        "citizenCombat",
        "Widerstandskraft",
        "Resilience",
        Resource::Resilience,
    ),
    ("healing", "Heilkunde", "Patient care", Resource::Healing),
    ("citizenSpeed", "Ausdauer", "Endurance", Resource::Endurance),
    ("population", "Hygiene", "Sanitation", Resource::Population),
];

/// All eighteen steps in the order of the shared tables.
pub(super) static MEDICINE: LazyLock<Vec<Tech>> = LazyLock::new(|| {
    let mut rows: Vec<Tech> = Vec::new();
    for (line, (key, de, en, resource)) in LINES.into_iter().enumerate() {
        for (index, &epoch) in EPOCHS[line].iter().enumerate() {
            let rank = index as u32 + 1;
            let cost = |field| medicine_cost(line as u32, rank, field);
            let id = FIRST + rows.len() as u8;
            // Built once for the whole process.
            let name = |text: &str, gap: &str| &*format!("{text}{gap}{rank}").leak();
            rows.push(Tech {
                id,
                key: name(key, ""),
                de: name(de, " "),
                en: name(en, " "),
                epoch: epoch as u8,
                food: cost(0),
                wood: cost(1),
                gold: cost(2),
                stone: 0,
                iron: 0,
                percent: 0,
                ticks: medicine_ticks(line as u32),
                resource,
                site: EntityKind::Hospital,
                requires: (rank > 1).then(|| id - 1),
            });
        }
    }
    rows
});

pub(super) fn building_cost() -> Stock {
    Stock {
        wood: 250,
        stone: 100,
        ..Stock::default()
    }
}

/// Radius in metres and points per pulse for a seat.
#[derive(Clone, Copy, Debug, PartialEq, serde::Serialize)]
pub struct Care {
    pub radius: f64,
    pub rate: u32,
}

impl PlayerState {
    fn medical_rank(&self, resource: Resource) -> u32 {
        let Some(done) = self.economy.as_ref().filter(|_| self.medicine) else {
            return 0;
        };
        MEDICINE
            .iter()
            .filter(|tech| tech.resource == resource && done.contains(&tech.id))
            .count() as u32
    }

    /// None in matches from before the hospital.
    pub fn care(&self) -> Option<Care> {
        let rank = self.medical_rank(Resource::Healing);
        self.medicine.then(|| Care {
            radius: care_radius(rank, true),
            rate: medical_rate(rank),
        })
    }

    pub(super) fn villager_hp(&self) -> i32 {
        medical_hp(VILLAGER_HP, self.medical_rank(Resource::Resilience)) as i32
    }

    pub(super) fn villager_attack(&self) -> Option<f64> {
        self.medicine
            .then(|| f64::from(medical_attack(self.medical_rank(Resource::Resilience))))
    }

    pub(super) fn villager_speed(&self) -> Option<f64> {
        self.medicine
            .then(|| medical_speed(self.medical_rank(Resource::Endurance)))
    }

    pub(super) fn medical_room(&self) -> usize {
        medical_population(self.medical_rank(Resource::Population)) as usize
    }
}

impl System {
    /// Call after `with_economy`, whose list of completed research grows here.
    pub fn with_medicine(mut self, enabled: bool) -> Option<Self> {
        if !enabled {
            return Some(self);
        }
        if self.tick != 0 || !self.arsenal() || !self.economy_enabled() {
            return None;
        }
        for p in &mut self.players {
            p.medicine = true;
            let epoch = p.epoch;
            p.economy.as_mut()?.extend(
                MEDICINE
                    .iter()
                    .filter(|tech| tech.epoch < epoch)
                    .map(|tech| tech.id),
            );
        }
        for seat in 0..self.players.len() as u8 {
            self.strengthen(seat);
        }
        Some(self)
    }

    pub fn medicine(&self) -> bool {
        self.players.first().is_some_and(|p| p.medicine)
    }

    /// Keep the share of life that every villager has left, also in flight.
    pub(super) fn strengthen(&mut self, seat: u8) {
        let max = self.players[usize::from(seat)].villager_hp();
        for unit in self
            .entities
            .iter_mut()
            .chain(self.transfers.iter_mut().flat_map(|t| &mut t.passengers))
        {
            if unit.owner != Some(seat) || unit.kind != EntityKind::Villager || unit.hp <= 0 {
                continue;
            }
            unit.hp =
                crate::civic::civic_health(unit.hp.into(), unit.max_hp.into(), max.into()) as i32;
            unit.max_hp = max;
        }
    }

    /// One pulse of the shared clock. Several hospitals do not add up and
    /// passengers between two bodies are out of reach.
    pub(super) fn heal_wounded(&mut self) {
        if !self.medicine() || !medical_pulse(self.tick as f64) {
            return;
        }
        let wards: Vec<_> = self
            .entities
            .iter()
            .filter(|e| e.kind == EntityKind::Hospital && e.hp > 0)
            .filter_map(|e| {
                let owner = e.owner?;
                let pose = e.pose(self.body(e.body_id)?)?;
                Some((owner, pose, self.players[usize::from(owner)].care()?))
            })
            .collect();
        if wards.is_empty() {
            return;
        }
        let mut treated = Vec::new();
        for (index, unit) in self.entities.iter().enumerate() {
            if !unit.kind.is_mobile() || unit.hp <= 0 || unit.hp >= unit.max_hp {
                continue;
            }
            let Some(pose) = self.body(unit.body_id).and_then(|b| unit.pose(b)) else {
                continue;
            };
            if let Some((_, _, care)) = wards.iter().find(|(owner, ward, care)| {
                unit.owner == Some(*owner) && ward.distance(pose).is_some_and(|d| d <= care.radius)
            }) {
                treated.push((index, care.rate as i32));
            }
        }
        for (index, rate) in treated {
            let unit = &mut self.entities[index];
            unit.hp = (unit.hp + rate).min(unit.max_hp);
        }
    }

    /// Computer players buy the cheapest step while the next age stays affordable.
    pub(super) fn study(&mut self, seat: u8) {
        for (known, site) in [
            (self.medicine(), EntityKind::Hospital),
            (self.university(), EntityKind::University),
            (self.clergy(), EntityKind::Temple),
        ] {
            if known {
                self.study_at(seat, site);
            }
        }
    }

    fn study_at(&mut self, seat: u8, site: EntityKind) {
        let Some(building_id) = self
            .entities
            .iter()
            .find(|e| e.owner == Some(seat) && e.kind == site && e.hp > 0 && e.queue.is_empty())
            .map(|e| e.id)
        else {
            return;
        };
        let mut spare = self.players[usize::from(seat)].stock;
        if let Some(age) = self.advancement(seat)
            && age.remaining.is_none()
            && !spare.deduct(age.price)
        {
            return;
        }
        // Wood for the next hall has priority as well.
        if !spare.deduct(Stock {
            wood: EntityKind::Barracks.cost().wood,
            ..Stock::default()
        }) {
            return;
        }
        if let Some(tech) = self
            .research_offers(seat)
            .into_iter()
            .filter(|tech| tech.site == site && spare.can_afford(tech.cost()))
            .min_by_key(|tech| (tech.cost().sum(), tech.id))
            .map(|tech| tech.id)
        {
            let _ = self.command(seat, Command::Research { building_id, tech });
        }
    }
}

/// Saved villagers must match the research of their owner.
pub(super) fn valid_villager(e: &Entity, players: &[PlayerState]) -> bool {
    e.kind != EntityKind::Villager
        || e.owner
            .and_then(|seat| players.get(usize::from(seat)))
            .is_none_or(|p| !p.medicine || e.max_hp == p.villager_hp() && e.hp <= e.max_hp)
}
