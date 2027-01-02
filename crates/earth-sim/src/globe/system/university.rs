//! University on the globe: lamps widen the view of every building, masonry
//! raises its hit points. Steps, prices and ages follow the rectangular maps.
//! Matches without the flag never see the building.
use super::{
    Entity, EntityKind, PlayerState, Stock, System,
    economy::{Resource, Tech},
};
use std::sync::LazyLock;

/// Numbers below belong to economic and medical research.
const FIRST: u8 = 46;

type Row = (&'static str, &'static str, &'static str, u8, u32, u32);
const LAMPS: [Row; 3] = [
    ("oilLamp", "Öllampe", "Oil Lamp", 3, 100, 50),
    ("lantern", "Blendlaterne", "Bull’s-eye Lantern", 6, 100, 75),
    ("gasLamp", "Gaslampe", "Gas Lamp", 9, 150, 100),
];
const MASONRY: [Row; 3] = [
    ("pulley", "Flaschenzug", "Pulley", 4, 300, 200),
    ("concrete", "Beton", "Concrete", 8, 325, 225),
    (
        "buildingCodes",
        "Bauvorschriften",
        "Building Codes",
        12,
        350,
        250,
    ),
];

/// Lamps cost wood and iron, masonry wood and stone.
pub(super) static CIVIL: LazyLock<Vec<Tech>> = LazyLock::new(|| {
    let mut rows = Vec::new();
    for (lamp, line) in [(true, LAMPS), (false, MASONRY)] {
        for (index, (key, de, en, epoch, wood, metal)) in line.into_iter().enumerate() {
            let id = FIRST + rows.len() as u8;
            rows.push(Tech {
                id,
                key,
                de,
                en,
                epoch,
                food: 0,
                wood,
                gold: 0,
                stone: if lamp { 0 } else { metal },
                iron: if lamp { metal } else { 0 },
                percent: if lamp { 0 } else { 50 },
                ticks: if lamp { 50 } else { 80 },
                resource: if lamp {
                    Resource::Sight
                } else {
                    Resource::Masonry
                },
                site: EntityKind::University,
                requires: (index > 0).then(|| id - 1),
            });
        }
    }
    rows
});

pub(super) fn building_cost() -> Stock {
    Stock {
        wood: 175,
        stone: 50,
        ..Stock::default()
    }
}

impl PlayerState {
    fn civil_rank(&self, resource: Resource) -> u32 {
        let Some(done) = self.economy.as_ref().filter(|_| self.university) else {
            return 0;
        };
        CIVIL
            .iter()
            .filter(|tech| tech.resource == resource && done.contains(&tech.id))
            .count() as u32
    }

    /// Hit points of a finished building. Wonders ignore the research.
    pub fn building_hp(&self, kind: EntityKind) -> i32 {
        let base = kind.max_hp();
        if kind.is_building() && !kind.is_wonder() {
            base + base * self.civil_rank(Resource::Masonry) as i32 / 2
        } else {
            base
        }
    }

    /// Whether this match knows the building behind a technology.
    pub(super) fn knows(&self, site: EntityKind) -> bool {
        match site {
            EntityKind::Hospital => self.medicine,
            EntityKind::University => self.university,
            EntityKind::Temple | EntityKind::Priest => self.clergy,
            EntityKind::Prophet => self.prophets,
            _ => true,
        }
    }

    /// Wards arrived together with the priests they keep out.
    pub fn teaches(&self, tech: &Tech) -> bool {
        self.knows(tech.site)
            && (self.clergy || tech.resource != Resource::Ward)
            && (self.prophets || !tech.resource.prophetic())
    }
}

impl System {
    /// Call after `with_economy`, whose list of completed research grows here.
    pub fn with_university(mut self, enabled: bool) -> Option<Self> {
        if !enabled {
            return Some(self);
        }
        if self.tick != 0 || !self.arsenal() || !self.economy_enabled() {
            return None;
        }
        for p in &mut self.players {
            p.university = true;
            let epoch = p.epoch;
            p.economy.as_mut()?.extend(
                CIVIL
                    .iter()
                    .filter(|tech| tech.epoch < epoch)
                    .map(|tech| tech.id),
            );
        }
        for seat in 0..self.players.len() as u8 {
            self.reinforce(seat);
        }
        Some(self)
    }

    pub fn university(&self) -> bool {
        self.players.first().is_some_and(|p| p.university)
    }

    /// Metres this unit or building can see.
    pub fn sight(&self, e: &Entity) -> f64 {
        let base = e.kind.sight();
        match e.owner {
            Some(seat) if e.kind.is_building() && !e.kind.is_wonder() => {
                base + f64::from(self.players[usize::from(seat)].civil_rank(Resource::Sight))
            }
            _ => base,
        }
    }

    /// Damaged walls keep the share of their strength, rounded up.
    pub(super) fn reinforce(&mut self, seat: u8) {
        let player = &self.players[usize::from(seat)];
        for e in &mut self.entities {
            if e.owner != Some(seat) || !e.kind.is_building() || e.hp <= 0 {
                continue;
            }
            let max = player.building_hp(e.kind);
            if max != e.max_hp {
                e.hp = crate::civic::civic_health(e.hp.into(), e.max_hp.into(), max.into()) as i32;
                e.max_hp = max;
            }
        }
    }
}

/// Saved buildings must match the research of their owner.
pub(super) fn valid_building(e: &Entity, players: &[PlayerState]) -> bool {
    !e.kind.is_building()
        || e.owner
            .and_then(|seat| players.get(usize::from(seat)))
            .is_none_or(|p| !p.university || e.max_hp == p.building_hp(e.kind) && e.hp <= e.max_hp)
}
