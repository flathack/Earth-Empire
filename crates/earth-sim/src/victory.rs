//! Resolve victory after departures, combat, construction and repairs.
//! Team IDs are the lobby's four-bit entries. An unteamed seat is its own side.
pub mod participants;
use crate::lobby::seat;
use std::num::NonZeroU32;

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn hostile_sides(a: u32, b: u32) -> bool {
    a < 8 && b < 8 && a != b
}

/// The first ten codes are existing catalogue object IDs passed by the host
/// (farm, granary, house, university, hospital, temple, fishing boat, dock, naval yard, airfield). The additional
/// scenario kinds use private codes outside the catalogue.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn sustains_side(object: u32, blueprint: bool) -> bool {
    !blueprint
        && !matches!(
            object,
            42 | 52 | 37 | 60 | 62 | 39 | 108 | 36 | 65 | 66 | 0x10000..=0x10003
        )
}

/// The winner field identifies the lowest surviving seat, not a team number.
/// An empty battlefield and a solo sandbox have no winner.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn conquest(count: u32, teams: u32, alive: u32) -> i32 {
    if !(2..=8).contains(&count) || alive == 0 || alive >= 1 << count {
        return -1;
    }
    let first = alive.trailing_zeros();
    let side = seat(teams, first);
    if side >= count || (0..count).any(|i| alive & (1 << i) != 0 && seat(teams, i) != side) {
        return -1;
    }
    first as i32
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Wonder {
    Babel,
    Ishtar,
    Zeus,
    Alexandria,
    Pharos,
    Colosseum,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Effect {
    GroupConversion,
    StrongerFortifications,
    Regeneration,
    RevealBuildings,
    RevealWater,
    PopulationShift,
}

impl Wonder {
    pub fn effect(self) -> Effect {
        match self {
            Self::Babel => Effect::GroupConversion,
            Self::Ishtar => Effect::StrongerFortifications,
            Self::Zeus => Effect::Regeneration,
            Self::Alexandria => Effect::RevealBuildings,
            Self::Pharos => Effect::RevealWater,
            Self::Colosseum => Effect::PopulationShift,
        }
    }
}

/// Rebuild from surviving sites each tick, including foundations for the
/// construction limit. A completed copy counts even if its effect is active.
#[derive(Clone, Debug, Default)]
pub struct Wonders {
    started: [u32; 6],
    completed: u32,
    effects: u8,
}

impl Wonders {
    pub fn include(&mut self, kind: Wonder, complete: bool) {
        self.started[kind as usize] += 1;
        if complete {
            self.completed += 1;
            self.effects |= 1 << kind.effect() as u8;
        }
    }

    pub fn can_start(&self, kind: Wonder, epoch: u8, unlock: u8, limit: u32) -> bool {
        epoch >= unlock.max(3) && self.started[kind as usize] < limit
    }

    pub fn active(&self, effect: Effect) -> bool {
        self.effects & (1 << effect as u8) != 0
    }
}

/// Explicit scenario parameters only. None disables the victory condition
/// without disabling construction or effects.
#[derive(Clone, Copy, Debug)]
pub struct Hold {
    pub required: NonZeroU32,
    pub ticks: NonZeroU32,
}

#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Countdown {
    pub elapsed: [u32; 8],
}

impl Countdown {
    /// Pass the fixed team word and one inventory per seat in player order.
    /// Conquest takes precedence. Concurrent completions use seat order.
    pub fn resolve(
        &mut self,
        teams: u32,
        alive: u8,
        inventories: &[Wonders],
        hold: Option<Hold>,
    ) -> Option<usize> {
        let count = inventories.len();
        if !(2..=8).contains(&count)
            || (alive as usize) >= 1 << count
            || (0..count).any(|i| seat(teams, i as u32) as usize >= count)
        {
            return None;
        }
        let winner = conquest(count as u32, teams, alive.into());
        if winner >= 0 {
            return Some(winner as usize);
        }
        let Some(rule) = hold else {
            self.elapsed.fill(0);
            return None;
        };
        let side = |i: usize| seat(teams, i as u32) as usize;
        let mut totals = [0u32; 8];
        for (i, inventory) in inventories.iter().enumerate() {
            if alive & (1 << i) != 0 {
                totals[side(i)] += inventory.completed;
            }
        }
        for (elapsed, total) in self.elapsed.iter_mut().zip(totals) {
            *elapsed = if total >= rule.required.get() {
                elapsed.saturating_add(1)
            } else {
                0
            };
        }
        (0..count).find(|&i| alive & (1 << i) != 0 && self.elapsed[side(i)] >= rule.ticks.get())
    }
}
