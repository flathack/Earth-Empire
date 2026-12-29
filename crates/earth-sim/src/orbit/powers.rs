//! All 23 Art of Conquest civilization powers: epoch windows, durations,
//! cooldowns, and profile-isolated metadata. Numerical values are provisional
//! scenario values pending Gold Edition runtime measurements.

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
#[repr(u32)]
pub enum Power {
    FlamingArrows = 1,
    SpoilsOfWar = 2,
    Adaptation = 3,
    PriestTower = 4,
    Insurance = 5,
    Pathfinding = 6,
    JustInTime = 7,
    Exploration = 8,
    Camouflage = 9,
    Crusaders = 10,
    MilitiaCall = 11,
    Palisades = 12,
    Paratroopers = 13,
    CyberNinja = 14,
    Emissaries = 15,
    Metallurgy = 16,
    Fanaticism = 17,
    MissileBase = 18,
    Expansionism = 19,
    TownCloak = 20,
    DeepMining = 21,
    Conquistadors = 22,
    FreeMarket = 23,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct PowerSpec {
    pub power: Power,
    pub min_epoch: u8,
    pub max_epoch: u8,
    pub duration: u32,
    pub cooldown: u32,
}

pub const ALL: [Power; 23] = [
    Power::FlamingArrows,
    Power::SpoilsOfWar,
    Power::Adaptation,
    Power::PriestTower,
    Power::Insurance,
    Power::Pathfinding,
    Power::JustInTime,
    Power::Exploration,
    Power::Camouflage,
    Power::Crusaders,
    Power::MilitiaCall,
    Power::Palisades,
    Power::Paratroopers,
    Power::CyberNinja,
    Power::Emissaries,
    Power::Metallurgy,
    Power::Fanaticism,
    Power::MissileBase,
    Power::Expansionism,
    Power::TownCloak,
    Power::DeepMining,
    Power::Conquistadors,
    Power::FreeMarket,
];

impl Power {
    pub fn from_id(id: u32) -> Option<Self> {
        ALL.get(id.wrapping_sub(1) as usize).copied()
    }

    /// Map an AoC preset id (1..=23) to its civilization power.
    /// Base game (EE) never receives any civilization power.
    pub fn for_preset(expansion: bool, preset: u32) -> Option<Self> {
        if !expansion {
            return None;
        }
        Self::from_id(preset)
    }

    pub const fn id(self) -> u32 {
        self as u32
    }

    pub const fn spec(self) -> PowerSpec {
        let (min_epoch, max_epoch, duration, cooldown) = match self {
            Self::FlamingArrows => (3, 9, 60, 120),
            Self::SpoilsOfWar => (1, 15, 0, 80),
            Self::Adaptation => (1, 15, 100, 150),
            Self::PriestTower => (3, 15, 80, 40),
            Self::Insurance => (5, 15, 120, 180),
            Self::Pathfinding => (1, 15, 80, 100),
            Self::JustInTime => (9, 15, 0, 90),
            Self::Exploration => (1, 15, 100, 150),
            Self::Camouflage => (4, 15, 60, 60),
            Self::Crusaders => (5, 10, 30, 80),
            Self::MilitiaCall => (9, 15, 90, 140),
            Self::Palisades => (1, 6, 120, 100),
            Self::Paratroopers => (10, 15, 20, 160),
            Self::CyberNinja => (13, 15, 70, 140),
            Self::Emissaries => (2, 15, 30, 90),
            Self::Metallurgy => (4, 15, 0, 50),
            Self::Fanaticism => (1, 15, 60, 120),
            Self::MissileBase => (12, 15, 30, 240),
            Self::Expansionism => (2, 15, 40, 180),
            Self::TownCloak => (13, 15, 80, 160),
            Self::DeepMining => (2, 15, 120, 80),
            Self::Conquistadors => (7, 11, 100, 120),
            Self::FreeMarket => (8, 15, 0, 40),
        };
        PowerSpec {
            power: self,
            min_epoch,
            max_epoch,
            duration,
            cooldown,
        }
    }

    pub const fn allows_epoch(self, epoch: u8) -> bool {
        let s = self.spec();
        epoch >= s.min_epoch && epoch <= s.max_epoch
    }
}
