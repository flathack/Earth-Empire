//! Shared economic research for new globe matches.
use super::{CommandError, EntityKind, JobKind, ProductionJob, Stock, System};
use crate::harvest::harvest_upgrade;

#[derive(Clone, Copy, Debug, PartialEq, Eq, serde::Serialize)]
pub struct Tech {
    pub id: u8,
    pub key: &'static str,
    pub de: &'static str,
    pub en: &'static str,
    pub epoch: u8,
    pub food: u32,
    pub wood: u32,
    pub gold: u32,
    pub stone: u32,
    pub iron: u32,
    pub percent: u32,
    pub ticks: u32,
    pub resource: Resource,
    pub site: EntityKind,
    pub requires: Option<u8>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, serde::Serialize)]
pub enum Resource {
    Wood,
    Stone,
    Gold,
    Iron,
    Forage,
    Farm,
    Resilience,
    Healing,
    Endurance,
    Population,
    Sight,
    Masonry,
    Ward,
    PriestHealth,
    PriestSpeed,
    Oratory,
    Persuasion,
    Contemplation,
    ProphetHealth,
    ProphetSpeed,
    Foresight,
    Sanctuary,
}

impl Resource {
    pub(super) fn prophetic(self) -> bool {
        matches!(
            self,
            Self::ProphetHealth | Self::ProphetSpeed | Self::Foresight | Self::Sanctuary
        )
    }

    pub fn key(self) -> &'static str {
        match self {
            Self::Wood => "wood",
            Self::Stone => "stone",
            Self::Gold => "gold",
            Self::Iron => "iron",
            Self::Forage => "forage",
            Self::Farm => "farm",
            Self::Resilience => "citizenCombat",
            Self::Healing => "healing",
            Self::Endurance => "citizenSpeed",
            Self::Population => "population",
            Self::Sight => "buildingSight",
            Self::Masonry => "buildingHp",
            Self::Ward => "universityWard",
            Self::PriestHealth => "priestHp",
            Self::PriestSpeed => "priestSpeed",
            Self::Oratory => "conversionRange",
            Self::Persuasion => "conversionTarget",
            Self::Contemplation => "conversionCooldown",
            Self::ProphetHealth => "prophetHp",
            Self::ProphetSpeed => "prophetSpeed",
            Self::Foresight => "prophetRange",
            Self::Sanctuary => "templeWard",
        }
    }
}

#[allow(clippy::too_many_arguments)]
const fn tech(
    id: u8,
    key: &'static str,
    de: &'static str,
    en: &'static str,
    epoch: u8,
    food: u32,
    wood: u32,
    percent: u32,
    ticks: u32,
    resource: Resource,
    site: EntityKind,
    requires: Option<u8>,
) -> Tech {
    Tech {
        id,
        key,
        de,
        en,
        epoch,
        food,
        wood,
        gold: 0,
        stone: 0,
        iron: 0,
        percent,
        ticks,
        resource,
        site,
        requires,
    }
}

pub const TECHS: [Tech; 27] = [
    tech(
        1,
        "hafts",
        "Werkzeugschäfte",
        "Hafts",
        2,
        75,
        50,
        15,
        80,
        Resource::Stone,
        EntityKind::TownCentre,
        None,
    ),
    tech(
        2,
        "windlass",
        "Seilwinde",
        "Windlass",
        7,
        100,
        50,
        12,
        80,
        Resource::Stone,
        EntityKind::TownCentre,
        Some(1),
    ),
    tech(
        3,
        "drills",
        "Bohrhämmer",
        "Hammer drills",
        10,
        125,
        75,
        10,
        80,
        Resource::Stone,
        EntityKind::TownCentre,
        Some(2),
    ),
    tech(
        4,
        "research",
        "Handaxt",
        "Hand axe",
        3,
        100,
        100,
        15,
        80,
        Resource::Wood,
        EntityKind::TownCentre,
        None,
    ),
    tech(
        5,
        "saw",
        "Säge",
        "Saw",
        5,
        125,
        125,
        12,
        80,
        Resource::Wood,
        EntityKind::TownCentre,
        Some(4),
    ),
    tech(
        6,
        "forestry",
        "Forstwirtschaft",
        "Forestry",
        8,
        150,
        150,
        10,
        80,
        Resource::Wood,
        EntityKind::TownCentre,
        Some(5),
    ),
    tech(
        7,
        "logging",
        "Mechanisierte Holzernte",
        "Mechanized logging",
        11,
        175,
        175,
        7,
        80,
        Resource::Wood,
        EntityKind::TownCentre,
        Some(6),
    ),
    tech(
        8,
        "irrigation",
        "Bewässerung",
        "Irrigation",
        3,
        75,
        75,
        15,
        60,
        Resource::Farm,
        EntityKind::Granary,
        None,
    ),
    tech(
        9,
        "plow",
        "Räderpflug",
        "Wheeled plow",
        6,
        100,
        100,
        12,
        60,
        Resource::Farm,
        EntityKind::Granary,
        Some(8),
    ),
    tech(
        10,
        "enclosure",
        "Einhegung",
        "Enclosure",
        9,
        150,
        100,
        9,
        60,
        Resource::Farm,
        EntityKind::Granary,
        Some(9),
    ),
    tech(
        11,
        "pesticides",
        "Pflanzenschutz",
        "Pesticides",
        12,
        175,
        125,
        6,
        60,
        Resource::Farm,
        EntityKind::Granary,
        Some(10),
    ),
    tech(
        12,
        "hydroponics",
        "Hydrokultur",
        "Hydroponics",
        14,
        200,
        175,
        5,
        60,
        Resource::Farm,
        EntityKind::Granary,
        Some(11),
    ),
    tech(
        13,
        "metal",
        "Metallverarbeitung",
        "Metalworking",
        4,
        150,
        100,
        15,
        80,
        Resource::Gold,
        EntityKind::TownCentre,
        None,
    ),
    tech(
        14,
        "amalgam",
        "Amalgamation",
        "Amalgamation",
        6,
        175,
        125,
        12,
        80,
        Resource::Gold,
        EntityKind::TownCentre,
        Some(13),
    ),
    tech(
        15,
        "steam",
        "Dampfmaschine",
        "Steam engine",
        9,
        200,
        150,
        9,
        80,
        Resource::Gold,
        EntityKind::TownCentre,
        Some(14),
    ),
    tech(
        16,
        "hydraulics",
        "Hydraulischer Abbau",
        "Hydraulic mining",
        12,
        225,
        175,
        6,
        80,
        Resource::Gold,
        EntityKind::TownCentre,
        Some(15),
    ),
    tech(
        17,
        "atoms",
        "Atommanipulation",
        "Atom manipulation",
        14,
        250,
        200,
        5,
        80,
        Resource::Gold,
        EntityKind::TownCentre,
        Some(16),
    ),
    tech(
        18,
        "chisel",
        "Gehärteter Meißel",
        "Hardened chisel",
        4,
        150,
        100,
        15,
        80,
        Resource::Iron,
        EntityKind::TownCentre,
        None,
    ),
    tech(
        19,
        "shafts",
        "Schachtbau",
        "Shaft mining",
        6,
        175,
        125,
        12,
        80,
        Resource::Iron,
        EntityKind::TownCentre,
        Some(18),
    ),
    tech(
        20,
        "blasting",
        "Sprengtechnik",
        "Mining explosives",
        9,
        200,
        150,
        9,
        80,
        Resource::Iron,
        EntityKind::TownCentre,
        Some(19),
    ),
    tech(
        21,
        "furnace",
        "Sauerstoffofen",
        "Oxygen furnace",
        12,
        225,
        175,
        6,
        80,
        Resource::Iron,
        EntityKind::TownCentre,
        Some(20),
    ),
    tech(
        22,
        "core",
        "Kernbergbau",
        "Core mining",
        14,
        250,
        200,
        6,
        80,
        Resource::Iron,
        EntityKind::TownCentre,
        Some(21),
    ),
    tech(
        23,
        "flintTools",
        "Feuersteinmesser",
        "Flint knives",
        3,
        75,
        0,
        15,
        50,
        Resource::Forage,
        EntityKind::TownCentre,
        None,
    ),
    tech(
        24,
        "falconry",
        "Falknerei",
        "Falconry",
        5,
        100,
        0,
        12,
        50,
        Resource::Forage,
        EntityKind::TownCentre,
        Some(23),
    ),
    tech(
        25,
        "landCare",
        "Landschaftspflege",
        "Land stewardship",
        8,
        125,
        0,
        9,
        50,
        Resource::Forage,
        EntityKind::TownCentre,
        Some(24),
    ),
    tech(
        26,
        "habitatLaw",
        "Naturschutzrecht",
        "Conservation law",
        11,
        150,
        0,
        6,
        50,
        Resource::Forage,
        EntityKind::TownCentre,
        Some(25),
    ),
    tech(
        27,
        "selfSupply",
        "Selbstversorgung",
        "Self-sufficiency",
        13,
        175,
        0,
        5,
        50,
        Resource::Forage,
        EntityKind::TownCentre,
        Some(26),
    ),
];

impl Tech {
    pub fn cost(&self) -> Stock {
        Stock {
            food: self.food,
            wood: self.wood,
            gold: self.gold,
            stone: self.stone,
            iron: self.iron,
        }
    }
}

fn all() -> impl Iterator<Item = &'static Tech> {
    TECHS
        .iter()
        .chain(super::hospital::MEDICINE.iter())
        .chain(super::university::CIVIL.iter())
        .chain(super::clergy::DEVOTION.iter())
}

pub fn catalogue() -> Vec<Tech> {
    all().copied().collect()
}

pub fn by_id(id: u8) -> Option<&'static Tech> {
    all().find(|tech| tech.id == id)
}

pub fn starting(epoch: u8) -> Vec<u8> {
    TECHS
        .iter()
        .filter(|tech| tech.epoch < epoch)
        .map(|tech| tech.id)
        .collect()
}

pub fn quote(id: u8) -> Option<(Stock, u32)> {
    let tech = by_id(id)?;
    Some((tech.cost(), tech.ticks))
}

pub fn gather_cost(done: Option<&[u8]>, kind: EntityKind, revised: bool) -> u32 {
    let mut cost = crate::harvest::gather_interval(revised);
    let Some(done) = done else {
        return cost;
    };
    let resource = match kind {
        EntityKind::Tree => Resource::Wood,
        EntityKind::Stone => Resource::Stone,
        EntityKind::Gold => Resource::Gold,
        EntityKind::Iron => Resource::Iron,
        EntityKind::Berries => Resource::Forage,
        EntityKind::Farm => Resource::Farm,
        _ => return cost,
    };
    for id in done {
        if let Some(tech) = by_id(*id)
            && tech.resource == resource
        {
            cost = harvest_upgrade(cost, tech.percent);
        }
    }
    cost
}

impl super::PlayerState {
    pub fn economy_open(&self, id: u8) -> bool {
        let Some(done) = self.economy.as_ref() else {
            return false;
        };
        by_id(id).is_some_and(|tech| {
            tech.epoch <= self.epoch
                && self.teaches(tech)
                && !done.contains(&id)
                && tech.requires.is_none_or(|need| done.contains(&need))
        })
    }
}

impl System {
    pub fn with_economy(mut self, enabled: bool) -> Option<Self> {
        if self.tick != 0 {
            return None;
        }
        if enabled {
            for player in &mut self.players {
                player.economy = Some(starting(player.epoch));
            }
        }
        Some(self)
    }

    pub fn economy_enabled(&self) -> bool {
        self.players.first().is_some_and(|p| p.economy.is_some())
    }

    pub fn research_offers(&self, seat: u8) -> Vec<&'static Tech> {
        let Some(player) = self.players.get(usize::from(seat)) else {
            return Vec::new();
        };
        all()
            .filter(|tech| player.economy_open(tech.id) && !self.research_pending(seat, tech.id))
            .collect()
    }

    /// One site at a time works on a technology, even with several granaries.
    fn research_pending(&self, seat: u8, tech: u8) -> bool {
        self.entities.iter().any(|e| {
            e.owner == Some(seat)
                && e.queue
                    .iter()
                    .any(|job| job.kind == JobKind::Research && job.troop == Some(u32::from(tech)))
        })
    }

    pub(super) fn order_research(
        &mut self,
        seat: u8,
        building: u32,
        tech: u8,
    ) -> Result<(), CommandError> {
        let site = self
            .entities
            .iter()
            .find(|e| e.id == building && e.hp > 0)
            .ok_or(CommandError::UnknownEntity)?;
        if site.owner != Some(seat) {
            return Err(CommandError::NotOwned);
        }
        let offer = by_id(tech).ok_or(CommandError::AgeUnavailable)?;
        if site.kind != offer.site || !self.players[seat as usize].economy_open(tech) {
            return Err(CommandError::AgeUnavailable);
        }
        if self.research_pending(seat, tech) {
            return Err(CommandError::InvalidTarget);
        }
        if site.queue.iter().any(|job| job.kind == JobKind::Research) {
            return Err(CommandError::QueueFull);
        }
        let (price, ticks) = quote(tech).ok_or(CommandError::AgeUnavailable)?;
        self.enqueue_units(
            seat,
            building,
            ProductionJob {
                kind: JobKind::Research,
                ticks_left: ticks,
                troop: Some(u32::from(tech)),
            },
            price,
            false,
        )
    }

    pub(super) fn complete_research(&mut self, owner: u8, tech: u8) {
        if let Some(done) = self.players[owner as usize].economy.as_mut()
            && !done.contains(&tech)
        {
            done.push(tech);
            done.sort_unstable();
            match by_id(tech).map(|t| t.resource) {
                Some(Resource::Resilience) => self.strengthen(owner),
                Some(Resource::Masonry) => self.reinforce(owner),
                Some(Resource::ProphetHealth) => self.bless_prophets(owner),
                Some(step @ (Resource::PriestHealth | Resource::Contemplation)) => {
                    self.ordain(owner, step)
                }
                _ => {}
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn forage_rows_match_the_shared_harvest_tables() {
        for (index, id) in (23..=27).enumerate() {
            let tech = by_id(id).unwrap();
            assert_eq!(
                u32::from(tech.epoch),
                crate::harvest::forage_epoch(index as u32)
            );
            assert_eq!(tech.food, crate::harvest::forage_food(index as u32));
            assert_eq!(tech.percent, crate::harvest::forage_percent(index as u32));
            assert_eq!(tech.ticks, crate::harvest::forage_ticks());
        }
    }
}
