//! Conquest, wonders and the wonder clock on the globe. Prices, powers and the
//! clock come from the rectangular maps. Matches without the rules end only
//! once a side has lost every building and every unit.
use super::{Entity, EntityKind, Stock, System, VictoryState, arsenal::combat_object};
use crate::{
    terrain::arena_radius,
    victory::sustains_side,
    wonder_clock::{Hold, WonderState, wonder_unlocked},
    wonder_effects::{wonder_pharos_radius, wonder_population, wonder_zeus},
};
use serde::{Deserialize, Serialize};

pub const WONDERS: [EntityKind; 6] = [
    EntityKind::Babel,
    EntityKind::Ishtar,
    EntityKind::Zeus,
    EntityKind::Alexandria,
    EntityKind::Pharos,
    EntityKind::Colosseum,
];

/// Zero wonders switch this victory off. Their powers stay active.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct WonderRule {
    pub required: u32,
    pub seconds: u32,
}

impl WonderRule {
    /// The same choices as in the lobby of the rectangular maps.
    pub fn valid(self) -> bool {
        self == Self::default()
            || (1..=6).contains(&self.required) && matches!(self.seconds, 60 | 180 | 300 | 600)
    }

    fn ticks(self) -> u32 {
        self.seconds * 10
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Wonders {
    pub rule: WonderRule,
    /// Seats that share a clock and the steps they already held out.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub clocks: Vec<(u32, u32)>,
}

/// Public countdown of a side. Nobody learns where its wonders stand.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
pub struct Countdown {
    pub team: u8,
    pub left: u32,
}

impl EntityKind {
    pub fn is_wonder(self) -> bool {
        WONDERS.contains(&self)
    }

    pub(super) fn wonder_cost(self) -> Stock {
        let mut cost = Stock {
            wood: 500,
            stone: 500,
            ..Stock::default()
        };
        match self {
            Self::Ishtar | Self::Zeus | Self::Pharos => cost.iron = 500,
            _ => cost.gold = 500,
        }
        cost
    }

    /// Eight metres beyond the walls. The lighthouse reaches much further.
    pub(super) fn wonder_sight(self) -> f64 {
        arena_radius()
            + if self == Self::Pharos {
                f64::from(wonder_pharos_radius())
            } else {
                8.
            }
    }

    pub(super) fn wonder_object(self) -> u32 {
        match self {
            Self::Babel => 275,
            Self::Ishtar => 266,
            Self::Zeus => 245,
            Self::Alexandria => 658,
            Self::Pharos => 59,
            _ => 58,
        }
    }
}

pub(super) fn validate(rules: Option<&Wonders>, seats: usize, entities: &[Entity]) -> Option<()> {
    let Some(rules) = rules else {
        return (!entities.iter().any(|e| {
            e.kind.is_wonder()
                || matches!(e.order, super::EntityOrder::FoundBuilding { kind, .. } if kind.is_wonder())
        }))
        .then_some(());
    };
    (rules.rule.valid()
        && rules.clocks.len() <= seats
        && rules
            .clocks
            .iter()
            .enumerate()
            .all(|(i, &(members, held))| {
                members != 0
                    && members >> seats == 0
                    && held <= rules.rule.ticks()
                    && rules.clocks[..i].iter().all(|c| c.0 != members)
            }))
    .then_some(())
}

impl System {
    pub fn with_wonders(mut self, rule: Option<WonderRule>) -> Option<Self> {
        let Some(rule) = rule else {
            return Some(self);
        };
        if self.tick != 0 || !self.arsenal() || !rule.valid() {
            return None;
        }
        self.wonders = Some(Wonders {
            rule,
            clocks: vec![],
        });
        Some(self)
    }

    /// None in matches from before the wonders.
    pub fn wonder_rule(&self) -> Option<WonderRule> {
        Some(self.wonders.as_ref()?.rule)
    }

    /// The first age in which this seat may found a wonder, if there is one.
    pub fn wonder_age(&self, seat: u8) -> Option<u8> {
        self.wonders.as_ref()?;
        let player = self.players.get(usize::from(seat))?;
        // Starts in the Space Age do not store their first age.
        let start = player.start_epoch.unwrap_or(15);
        (start..=self.end_epoch()).find(|&age| wonder_unlocked(start.into(), age.into()))
    }

    pub fn countdowns(&self) -> Vec<Countdown> {
        let Some(wonders) = &self.wonders else {
            return vec![];
        };
        wonders
            .clocks
            .iter()
            .map(|&(members, held)| Countdown {
                team: self.players[members.trailing_zeros() as usize].team,
                left: wonders.rule.ticks() - held,
            })
            .collect()
    }

    fn owners_of(&self, kind: EntityKind) -> u32 {
        if self.wonders.is_none() {
            return 0;
        }
        self.entities
            .iter()
            .filter(|e| e.kind == kind && e.hp > 0)
            .filter_map(|e| e.owner)
            .fold(0, |mask, seat| mask | 1 << seat)
    }

    /// The library shows its owner every hostile building on every world.
    pub(super) fn has_library(&self, seat: u8) -> bool {
        self.owners_of(EntityKind::Alexandria) & (1 << seat) != 0
    }

    /// Room gained or lost through arenas.
    pub(super) fn arena_room(&self, seat: u8) -> isize {
        let holders = self.owners_of(EntityKind::Colosseum);
        if holders == 0 {
            return 0;
        }
        let team = self.players[usize::from(seat)].team;
        let mask = |rival: bool| {
            self.players
                .iter()
                .filter(|p| !p.resigned && (!rival || p.team != team))
                .fold(0, |mask, p| mask | 1 << p.seat)
        };
        wonder_population(
            self.world_limit.unwrap_or_default(),
            self.players.len() as u32,
            seat.into(),
            holders & mask(false),
            mask(true),
        ) as isize
    }

    /// One point per second for everyone, also between two worlds.
    pub(super) fn bless_people(&mut self) {
        if !self.tick.is_multiple_of(10) {
            return;
        }
        let temples = self.owners_of(EntityKind::Zeus);
        if temples == 0 {
            return;
        }
        for unit in self
            .entities
            .iter_mut()
            .chain(self.transfers.iter_mut().flat_map(|t| &mut t.passengers))
        {
            if unit.kind.is_mobile()
                && unit.hp > 0
                && unit.owner.is_some_and(|seat| temples & (1 << seat) != 0)
            {
                unit.hp = wonder_zeus(0, unit.hp as u32, unit.max_hp as u32) as i32;
            }
        }
    }

    /// Seats that are still in play. Older matches count every possession.
    pub(super) fn contenders(&self) -> u32 {
        let counts = |e: &&Entity| {
            e.hp > 0 && (self.wonders.is_none() || sustains_side(combat_object(e), false))
        };
        self.entities
            .iter()
            .filter(counts)
            .filter_map(|e| e.owner)
            .chain(self.transfers.iter().map(|t| t.owner))
            .filter(|&seat| !self.players[usize::from(seat)].resigned)
            .fold(0, |mask, seat| mask | 1 << seat)
    }

    /// Once per step, and only while conquest has not decided the match.
    pub(super) fn run_clocks(&mut self) {
        if self.victory != VictoryState::Ongoing {
            return;
        }
        let Some(wonders) = &self.wonders else { return };
        let rule = wonders.rule;
        if rule.required == 0 {
            return;
        }
        let mut state = WonderState::default();
        for (slot, &(members, elapsed)) in state.clocks.iter_mut().zip(&wonders.clocks) {
            *slot = Hold { members, elapsed };
        }
        for e in &self.entities {
            if let Some(seat) = e.owner.filter(|_| e.kind.is_wonder() && e.hp > 0) {
                state.completed[usize::from(seat)] += 1;
            }
        }
        // Teams are fixed here. One byte per seat lists its allies.
        let mut stances = [0u32; 2];
        for a in &self.players {
            for b in &self.players {
                if a.seat != b.seat && a.team == b.team {
                    stances[usize::from(a.seat / 4)] |= 1 << (a.seat % 4 * 8 + b.seat);
                }
            }
        }
        let winner = state.advance(
            self.players.len() as u32,
            self.contenders(),
            stances,
            rule.required,
            rule.seconds,
        );
        let clocks = state
            .clocks
            .iter()
            .filter(|c| c.members != 0)
            .map(|c| (c.members, c.elapsed))
            .collect();
        if let Some(wonders) = &mut self.wonders {
            wonders.clocks = clocks;
        }
        if let Some(seat) = winner {
            self.victory = VictoryState::TeamWon(self.players[seat as usize].team);
        }
    }
}
