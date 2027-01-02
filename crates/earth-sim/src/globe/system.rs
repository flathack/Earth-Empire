//! Deterministic multi-body spherical simulation for Release 1 (#489).
//! Runs multiple walkable planets and moons simultaneously with independent
//! terrain, local surface vision/combat/movement, free continuous building
//! placement, saveable inter-body transfers, multi-body AI, cross-body
//! victory evaluation, and lossless JSON snapshot/replay parity.
use super::{
    Body, Pose, Vector, cross,
    field::{Footprint, Formation, Structure, discs_collide, foundations_overlap},
    sector::Address,
    settlement::{self, camps_on},
    surface::Surface,
    unit,
};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};

mod ages;
mod arrivals;
mod arsenal;
mod clergy;
pub use arsenal::{home as troop_home, site_ages};
pub use clergy::Sermon;
mod economy;
mod economy_ai;
pub use economy::{Tech, catalogue as economy_catalogue, gather_cost};
pub use hospital::Care;
mod expedition_ai;
mod farming;
mod formations;
mod hospital;
mod workshop;
use crate::construction::crop_stat;
mod infantry;
pub use infantry::Offer;
mod morale;
use crate::construction::house_stat;
pub use morale::MoraleMode;
mod prophets;
pub use prophets::{Affliction, Calamity, Prophecy, Spell};
mod pursuit;
mod scenario;
mod university;
mod wonders;
pub use wonders::{Countdown, WONDERS, WonderRule, Wonders};
mod woods;
mod work;
pub use ages::{Advancement, JobKind, globe_age_audit};

pub const VERSION: u32 = 6;

/// The original globe saves all used the expansion progression.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub enum EpochProfile {
    #[serde(rename = "EE")]
    Base,
    #[default]
    #[serde(rename = "AoC")]
    Expansion,
}

impl EpochProfile {
    pub fn last(self) -> u8 {
        match self {
            Self::Base => 14,
            Self::Expansion => 15,
        }
    }
    fn expansion(&self) -> bool {
        *self == Self::Expansion
    }
}
const VILLAGER_SPEED: f64 = 0.36;
const SOLDIER_SPEED: f64 = 0.45;
pub const BOARDING_RANGE: f64 = 12.0;
const GATHER_RANGE: f64 = 2.4;
const DEPOSIT_RANGE: f64 = 4.5;
const CARRY_CAP: u32 = crate::harvest::CAPACITY;
pub const LAUNCH_COST: Stock = Stock {
    wood: 50,
    iron: 50,
    food: 0,
    stone: 0,
    gold: 0,
};
pub const MAX_PASSENGERS: usize = 8;

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
pub enum BodyKind {
    Planet,
    Moon,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub struct BodySpec {
    pub id: u32,
    pub kind: BodyKind,
    pub radius: f64,
}

impl BodySpec {
    pub fn body(self) -> Option<Body> {
        Body::new(self.id, self.radius)
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
pub enum EntityKind {
    TownCentre,
    Launchpad,
    Villager,
    Soldier,
    Tree,
    Mineral,
    Barracks,
    Berries,
    Gold,
    Stone,
    Iron,
    House,
    Granary,
    Farm,
    Archery,
    Stable,
    Hospital,
    Workshop,
    Babel,
    Ishtar,
    Zeus,
    Alexandria,
    Pharos,
    Colosseum,
    University,
    Temple,
    Priest,
    Prophet,
}

impl EntityKind {
    pub fn is_mobile(self) -> bool {
        matches!(
            self,
            Self::Villager | Self::Soldier | Self::Priest | Self::Prophet
        )
    }

    pub fn is_building(self) -> bool {
        matches!(
            self,
            Self::TownCentre
                | Self::Launchpad
                | Self::Barracks
                | Self::House
                | Self::Granary
                | Self::Farm
                | Self::Archery
                | Self::Stable
                | Self::Hospital
                | Self::University
                | Self::Temple
                | Self::Workshop
        ) || self.is_wonder()
    }

    pub fn is_resource(self) -> bool {
        matches!(
            self,
            Self::Tree | Self::Mineral | Self::Berries | Self::Iron | Self::Gold | Self::Stone
        )
    }

    pub fn footprint(self) -> f64 {
        match self {
            Self::House | Self::Farm => crate::terrain::housing_radius(),
            Self::Granary | Self::Hospital | Self::University | Self::Temple => {
                crate::terrain::barracks_radius()
            }
            Self::TownCentre => 4.0,
            Self::Barracks | Self::Archery | Self::Stable | Self::Workshop => {
                crate::terrain::barracks_radius()
            }
            Self::Launchpad => 4.5,
            Self::Babel
            | Self::Ishtar
            | Self::Zeus
            | Self::Alexandria
            | Self::Pharos
            | Self::Colosseum => crate::terrain::arena_radius(),
            Self::Villager | Self::Soldier | Self::Priest | Self::Prophet => 0.35,
            Self::Tree | Self::Mineral | Self::Berries | Self::Iron | Self::Gold | Self::Stone => {
                1.0
            }
        }
    }

    pub fn sight(self) -> f64 {
        match self {
            Self::House
            | Self::Granary
            | Self::Farm
            | Self::Hospital
            | Self::University
            | Self::Temple => 10.,
            Self::TownCentre => 24.0,
            Self::Barracks | Self::Archery | Self::Stable | Self::Workshop | Self::Launchpad => {
                22.0
            }
            Self::Babel
            | Self::Ishtar
            | Self::Zeus
            | Self::Alexandria
            | Self::Pharos
            | Self::Colosseum => self.wonder_sight(),
            Self::Villager | Self::Priest => 14.0,
            // Far enough to see what the longest range can reach.
            Self::Prophet => 22.0,
            Self::Soldier => 18.0,
            Self::Tree | Self::Mineral | Self::Berries | Self::Iron | Self::Gold | Self::Stone => {
                0.0
            }
        }
    }

    pub fn max_hp(self) -> i32 {
        match self {
            Self::Granary | Self::Farm => crop_stat(self == Self::Granary, 2) as i32,
            Self::House => house_stat(3) as i32,
            Self::Hospital | Self::University | Self::Temple => 1000,
            Self::Priest => crate::faith::faith_hp(false, 0) as i32,
            Self::Prophet => crate::faith::faith_hp(true, 0) as i32,
            Self::Babel
            | Self::Ishtar
            | Self::Zeus
            | Self::Alexandria
            | Self::Pharos
            | Self::Colosseum => 3500,
            Self::Workshop => crate::siege::siege_hp(workshop::WORKSHOP) as i32,
            Self::TownCentre => 900,
            Self::Launchpad => 600,
            Self::Villager => 65,
            Self::Soldier => 110,
            Self::Tree => 500,
            Self::Barracks | Self::Mineral => 1500,
            Self::Archery | Self::Stable => crate::stable::stable_field(64, 5) as i32,
            Self::Berries => 2500,
            Self::Stone | Self::Gold | Self::Iron => 300_000,
        }
    }

    pub fn build_ticks(self) -> u32 {
        self.duration(true)
    }

    fn duration(self, shared: bool) -> u32 {
        match self {
            Self::Granary | Self::Farm => crop_stat(self == Self::Granary, 1),
            Self::House => house_stat(2),
            Self::Hospital => 220,
            Self::University => 110,
            Self::Temple => 200,
            Self::Priest => 90,
            Self::Prophet => 100,
            Self::Babel
            | Self::Ishtar
            | Self::Zeus
            | Self::Alexandria
            | Self::Pharos
            | Self::Colosseum => 1800,
            Self::Workshop => crate::siege::siege_ticks(workshop::WORKSHOP, false),
            Self::TownCentre => 20,
            Self::Barracks => 90,
            Self::Archery | Self::Stable => crate::stable::stable_field(64, 4) as u32,
            Self::Launchpad => 16,
            Self::Villager | Self::Soldier if shared => {
                crate::production::basic_training_ticks(self == Self::Villager)
            }
            Self::Villager => 10,
            Self::Soldier => 12,
            Self::Tree | Self::Mineral | Self::Berries | Self::Iron | Self::Gold | Self::Stone => 0,
        }
    }

    pub fn cost(self) -> Stock {
        match self {
            Self::Granary | Self::Farm => Stock {
                wood: crop_stat(self == Self::Granary, 0),
                ..Stock::default()
            },
            Self::Hospital => hospital::building_cost(),
            Self::University => university::building_cost(),
            Self::Temple => clergy::building_cost(),
            Self::Priest => clergy::priest_cost(),
            Self::Prophet => prophets::prophet_cost(),
            Self::Babel
            | Self::Ishtar
            | Self::Zeus
            | Self::Alexandria
            | Self::Pharos
            | Self::Colosseum => self.wonder_cost(),
            Self::Workshop => Stock {
                wood: crate::siege::siege_cost(workshop::WORKSHOP, false),
                ..Stock::default()
            },
            Self::House => Stock {
                wood: house_stat(0),
                stone: house_stat(1),
                ..Stock::default()
            },
            Self::TownCentre => Stock {
                food: 0,
                wood: 200,
                stone: 100,
                gold: 0,
                iron: 0,
            },
            Self::Barracks | Self::Archery | Self::Stable => Stock {
                wood: 225,
                ..Stock::default()
            },
            Self::Launchpad => Stock {
                food: 0,
                wood: 150,
                stone: 0,
                gold: 100,
                iron: 150,
            },
            Self::Villager => Stock {
                food: 50,
                wood: 0,
                stone: 0,
                gold: 0,
                iron: 0,
            },
            Self::Soldier => Stock {
                food: 30,
                wood: 0,
                stone: 0,
                gold: 0,
                iron: 30,
            },
            Self::Tree | Self::Mineral | Self::Berries | Self::Iron | Self::Gold | Self::Stone => {
                Stock::default()
            }
        }
    }
}

#[derive(Clone, Copy, Debug, Default, Eq, PartialEq, Serialize, Deserialize)]
pub struct Stock {
    pub food: u32,
    pub wood: u32,
    pub stone: u32,
    pub gold: u32,
    pub iron: u32,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Setup {
    pub deathmatch: bool,
    /// Earlier River Watch starts reused the smaller Deathmatch orchards.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub extra_groves: bool,
    pub speed: f64,
}

impl Setup {
    pub fn valid(self, solo: bool) -> bool {
        self.speed == 1. || solo && matches!(self.speed, 0.5 | 2.)
    }
}

#[derive(Clone, Copy, Debug, Serialize)]
pub struct Population {
    pub active: usize,
    pub reserved: usize,
    pub capacity: usize,
    pub free: usize,
}

impl Stock {
    pub(crate) fn sum(self) -> u32 {
        self.food + self.wood + self.stone + self.gold + self.iron
    }

    fn credit(&mut self, amount: Self) {
        self.food = self.food.saturating_add(amount.food);
        self.wood = self.wood.saturating_add(amount.wood);
        self.gold = self.gold.saturating_add(amount.gold);
        self.iron = self.iron.saturating_add(amount.iron);
        self.stone = self.stone.saturating_add(amount.stone);
    }

    pub fn can_afford(self, cost: Self) -> bool {
        self.food >= cost.food
            && self.wood >= cost.wood
            && self.stone >= cost.stone
            && self.gold >= cost.gold
            && self.iron >= cost.iron
    }

    /// Quote and settle against a copy, so HUD and command use the same
    /// affordable prefix without mutating resources on a failed order.
    pub fn training_purchase(
        mut self,
        price: Self,
        length: u32,
        batch: bool,
        free: usize,
    ) -> (usize, Self) {
        let slots = crate::production::production_batch(length);
        let limit = if batch { slots } else { slots.min(1) };
        let count = (0..free.min(limit as usize))
            .take_while(|_| self.deduct(price))
            .count();
        (count, self)
    }

    pub fn deduct(&mut self, cost: Self) -> bool {
        if !self.can_afford(cost) {
            return false;
        }
        self.food -= cost.food;
        self.wood -= cost.wood;
        self.stone -= cost.stone;
        self.gold -= cost.gold;
        self.iron -= cost.iron;
        true
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
pub struct ProductionJob {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub troop: Option<u32>,
    pub kind: JobKind,
    pub ticks_left: u32,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub enum EntityOrder {
    Idle,
    Rally {
        target_up: Vector,
    },
    MoveTo {
        target_up: Vector,
    },
    Gather {
        resource_id: u32,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        effort: Option<u32>,
    },
    ReturnResource {
        depot_id: u32,
    },
    Attack {
        target_id: u32,
        /// Last planned endpoint. Older matches follow the target directly.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        aim_up: Option<Vector>,
    },
    Convert {
        target_id: u32,
        ticks_left: u32,
    },
    Invoke {
        spell: Spell,
        target_id: Option<u32>,
        target_up: Vector,
        ticks_left: u32,
    },
    FoundBuilding {
        #[serde(default, skip_serializing_if = "Option::is_none")]
        granary: Option<u32>,
        kind: EntityKind,
        target_up: Vector,
        target_forward: Vector,
        ticks_left: u32,
    },
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Entity {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub granary: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub troop: Option<u32>,
    pub id: u32,
    pub owner: Option<u8>,
    pub kind: EntityKind,
    pub body_id: u32,
    pub up: Vector,
    pub forward: Vector,
    pub hp: i32,
    pub max_hp: i32,
    pub cooldown: u32,
    pub carry: u32,
    pub carry_wood: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cargo: Option<(EntityKind, u32)>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub waypoints: Vec<Vector>,
    pub queue: Vec<ProductionJob>,
    pub order: EntityOrder,
    /// Energy of a prophet.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub power: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub affliction: Option<Affliction>,
    /// Steps that a building keeps burning.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub burning: Option<u32>,
}

impl Entity {
    pub fn pose(&self, body: Body) -> Option<Pose> {
        if body.id() != self.body_id {
            return None;
        }
        body.pose(self.up, self.forward)
    }

    pub fn attack_power(&self) -> i32 {
        match self.kind {
            EntityKind::Soldier => self.weapon().map_or(24, |u| u.attack as i32),
            EntityKind::Villager => 6,
            _ => 0,
        }
    }

    pub fn attack_range(&self) -> f64 {
        match self.kind {
            EntityKind::Soldier => self
                .weapon()
                .map_or(6., |u| crate::ballistics::weapon_reach(u.range, 0.)),
            EntityKind::Villager => 1.8,
            _ => 0.0,
        }
    }

    pub fn speed(&self) -> f64 {
        match self.kind {
            EntityKind::Villager => VILLAGER_SPEED,
            EntityKind::Soldier => SOLDIER_SPEED,
            EntityKind::Priest => crate::faith::faith_speed(false, 0),
            EntityKind::Prophet => crate::faith::faith_speed(true, 0),
            _ => 0.0,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct PlayerState {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub infantry: Option<Vec<u32>>,
    /// Archery range, stable and the shared damage table. Equal for everyone.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub arsenal: bool,
    /// Hospital, medical research and the shared villager strength.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub medicine: bool,
    /// Siege workshop, its machines and bursting shells.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub workshop: bool,
    /// University with research for the sight and strength of buildings.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub university: bool,
    /// Temple, priests, conversion and the wards of the university.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub clergy: bool,
    /// Prophets, calamities and the wards of the temple.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub prophets: bool,
    pub seat: u8,
    pub team: u8,
    pub ai: bool,
    /// None keeps pre-cheat saves and their hashes unchanged.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub fast_build: Option<bool>,
    pub epoch: u8,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub start_epoch: Option<u8>,
    #[serde(default, skip_serializing_if = "EpochProfile::expansion")]
    pub profile: EpochProfile,
    pub space_flight: bool,
    pub viewed_body: u32,
    pub stock: Stock,
    pub resigned: bool,
    /// Completed economic research. Absent in older globe matches.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub economy: Option<Vec<u8>>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Transfer {
    pub id: u32,
    pub owner: u8,
    pub from_body: u32,
    pub to_body: u32,
    pub landing_up: Vector,
    pub landing_forward: Vector,
    pub total_ticks: u32,
    pub ticks_left: u32,
    pub passengers: Vec<Entity>,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
pub enum VictoryState {
    Ongoing,
    TeamWon(u8),
    Draw,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub enum Cheat {
    Resources,
    FastBuild,
}

#[unsafe(no_mangle)]
pub extern "C" fn cheat_stock(value: u32) -> u32 {
    value.saturating_add(5000).min(1_000_000).max(value)
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub enum Command {
    Cheat(Cheat),
    SetCamera {
        body_id: u32,
    },
    Deliver {
        unit_ids: Vec<u32>,
        body_id: u32,
        depot_id: Option<u32>,
    },
    Stop {
        unit_ids: Vec<u32>,
        body_id: u32,
    },
    MoveGroup {
        unit_ids: Vec<u32>,
        body_id: u32,
        target_up: Vector,
        target_forward: Vector,
        formation: Formation,
    },
    Move {
        unit_id: u32,
        body_id: u32,
        target_up: Vector,
    },
    Gather {
        unit_id: u32,
        resource_id: u32,
    },
    GatherGroup {
        unit_ids: Vec<u32>,
        resource_id: u32,
    },
    AttackGroup {
        unit_ids: Vec<u32>,
        target_id: u32,
    },
    Attack {
        unit_id: u32,
        target_id: u32,
    },
    Convert {
        unit_id: u32,
        target_id: u32,
    },
    Invoke {
        unit_id: u32,
        spell: Spell,
        target_id: Option<u32>,
        target_up: Option<Vector>,
    },
    CancelBuilding {
        builder_id: u32,
        kind: EntityKind,
        seen_tick: u64,
    },
    FoundBuilding {
        builder_id: u32,
        kind: EntityKind,
        body_id: u32,
        target_up: Vector,
        target_forward: Vector,
    },
    Advance {
        building_id: u32,
    },
    Train {
        building_id: u32,
        kind: EntityKind,
    },
    SetRally {
        building_id: u32,
        body_id: u32,
        target_up: Option<Vector>,
    },
    Infantry {
        building_id: u32,
        object: u32,
        upgrade: bool,
        batch: bool,
    },
    Research {
        building_id: u32,
        tech: u8,
    },
    TrainFive {
        building_id: u32,
        kind: EntityKind,
    },
    CancelJob {
        building_id: u32,
        index: u32,
        length: u32,
        kind: JobKind,
        seen_tick: u64,
    },
    LaunchTransfer {
        passenger_ids: Vec<u32>,
        from_body: u32,
        to_body: u32,
        landing_up: Vector,
        landing_forward: Vector,
    },
    Resign,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct RecordedCommand {
    pub tick: u64,
    pub player: u8,
    pub command: Command,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct SystemSnapshot {
    pub version: u32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub navigation: Option<u8>,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub expedition_ai: bool,
    /// Absent in older saves whose crews only travelled to the moon.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub second_planet_ai: bool,
    /// Absent in older matches with accelerated training and harvest.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub shared_economy: bool,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub shared_sites: bool,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub limited_workplaces: bool,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub continuous_gather: bool,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub brisk_walk: bool,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub revised_tempo: bool,
    /// People on foot of matches since #643 take longer steps.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub quick_walk: bool,
    /// Absent in legacy rooms, zero means the default per-seat allowance.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub world_limit: Option<u32>,
    /// None preserves the profile maximum and the hash of older replays.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub end_epoch: Option<u8>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub morale_mode: Option<MoraleMode>,
    /// Wonders and the conquest rule of the rectangular maps.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub wonders: Option<Wonders>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub setup: Option<Setup>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub scenario: Vec<[i32; 3]>,
    /// Absent in older matches without mountains and woods.
    #[serde(default, skip_serializing_if = "bare")]
    pub landscape: u8,
    pub seed: u32,
    pub tick: u64,
    pub next_entity_id: u32,
    pub next_transfer_id: u32,
    pub bodies: Vec<BodySpec>,
    pub players: Vec<PlayerState>,
    pub entities: Vec<Entity>,
    pub transfers: Vec<Transfer>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub calamities: Vec<Calamity>,
    pub victory: VictoryState,
}

#[derive(Clone, Debug, PartialEq)]
pub struct System {
    version: u32,
    navigation: Option<u8>,
    expedition_ai: bool,
    second_planet_ai: bool,
    shared_economy: bool,
    shared_sites: bool,
    limited_workplaces: bool,
    continuous_gather: bool,
    brisk_walk: bool,
    revised_tempo: bool,
    quick_walk: bool,
    world_limit: Option<u32>,
    end_epoch: Option<u8>,
    morale_mode: Option<MoraleMode>,
    wonders: Option<Wonders>,
    setup: Option<Setup>,
    scenario: Vec<[i32; 3]>,
    landscape: u8,
    seed: u32,
    tick: u64,
    next_entity_id: u32,
    next_transfer_id: u32,
    bodies: Vec<BodySpec>,
    players: Vec<PlayerState>,
    entities: Vec<Entity>,
    transfers: Vec<Transfer>,
    calamities: Vec<Calamity>,
    // Presentation only. Verified replay rebuilds this even for pre-animation saves.
    launch_sites: BTreeMap<u32, BTreeSet<u32>>,
    victory: VictoryState,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum CommandError {
    MatchEnded,
    InvalidPlayer,
    UnknownBody,
    WrongBody,
    UnknownEntity,
    NotOwned,
    InvalidUnit,
    InvalidTarget,
    NotDryLand,
    BlockedSite,
    InsufficientResources,
    SpaceFlightRequired,
    LaunchpadRequired,
    OutOfBoardingRange,
    InvalidPassengers,
    QueueFull,
    PopulationFull,
    AgeUnavailable,
    Recovering,
}

fn bare(landscape: &u8) -> bool {
    *landscape == 0
}

pub fn transit_ticks(from_body: u32, to_body: u32) -> u32 {
    match (from_body.min(to_body), from_body.max(to_body)) {
        (0, 1) => 25,
        (1, 2) => 45,
        (0, 2) => 60,
        (a, b) if a != b => 30 + 15 * (b - a),
        _ => 0,
    }
}

fn default_tangent(up: Vector) -> Vector {
    let reference = if up[1].abs() < 0.9 {
        [0., 1., 0.]
    } else {
        [1., 0., 0.]
    };
    let right = unit(cross(reference, up)).unwrap_or([1., 0., 0.]);
    unit(cross(up, right)).unwrap_or([0., 0., 1.])
}

fn training_allowed(version: u32, shared_sites: bool, site: EntityKind, unit: EntityKind) -> bool {
    if shared_sites {
        return matches!(
            (site, unit),
            (EntityKind::TownCentre, EntityKind::Villager)
                | (EntityKind::Temple, EntityKind::Priest | EntityKind::Prophet)
                | (
                    EntityKind::Barracks
                        | EntityKind::Archery
                        | EntityKind::Stable
                        | EntityKind::Workshop,
                    EntityKind::Soldier
                )
        );
    }
    (site == EntityKind::TownCentre && matches!(unit, EntityKind::Villager | EntityKind::Soldier))
        || (version >= 4 && site == EntityKind::Barracks && unit == EntityKind::Soldier)
}

impl System {
    /// Standard three-body late-epoch system: Home Planet (2048 m), Moon (384 m),
    /// and Second Planet (2048 m). Players start on Body 0 with real dry camps
    /// generated by `settlement::camps`, while Body 1 and Body 2 begin uninhabited
    /// with dry exploration/colonization sites and local resources.
    pub fn standard(seed: u32, seats: u8, ai_mask: u8, epoch: u8) -> Option<Self> {
        Self::with_radius(seed, seats, ai_mask, epoch, 2048)
    }

    pub const fn playable_radius(radius: u32) -> bool {
        matches!(radius, 2048 | 4096 | 12000)
    }

    /// Both planets share the selected radius. The moon keeps its own scale.
    pub fn with_radius(seed: u32, seats: u8, ai_mask: u8, epoch: u8, radius: u32) -> Option<Self> {
        Self::with_profile(seed, seats, ai_mask, epoch, radius, EpochProfile::Expansion)
    }

    pub fn with_profile(
        seed: u32,
        seats: u8,
        ai_mask: u8,
        epoch: u8,
        radius: u32,
        profile: EpochProfile,
    ) -> Option<Self> {
        Self::with_layout(seed, seats, ai_mask, epoch, radius, profile, Vec::new())
    }

    pub fn with_layout(
        seed: u32,
        seats: u8,
        ai_mask: u8,
        epoch: u8,
        radius: u32,
        profile: EpochProfile,
        scenario: Vec<[i32; 3]>,
    ) -> Option<Self> {
        Self::with_landscape(seed, seats, ai_mask, epoch, radius, profile, scenario, 0)
    }

    /// Landscape 1 adds mountains and woods around the towns. Custom layouts
    /// keep the open ground their author has planned with.
    #[allow(clippy::too_many_arguments)]
    pub fn with_landscape(
        seed: u32,
        seats: u8,
        ai_mask: u8,
        epoch: u8,
        radius: u32,
        profile: EpochProfile,
        scenario: Vec<[i32; 3]>,
        landscape: u8,
    ) -> Option<Self> {
        if landscape > 1 || landscape == 1 && !scenario.is_empty() {
            return None;
        }
        if !Self::playable_radius(radius) {
            return None;
        }
        if !(2..=8).contains(&seats) || !(1..=profile.last()).contains(&epoch) {
            return None;
        }
        let bodies = vec![
            BodySpec {
                id: 0,
                kind: BodyKind::Planet,
                radius: f64::from(radius),
            },
            BodySpec {
                id: 1,
                kind: BodyKind::Moon,
                radius: 384.0,
            },
            BodySpec {
                id: 2,
                kind: BodyKind::Planet,
                radius: f64::from(radius),
            },
        ];
        let home_camps = if scenario.is_empty() {
            camps_on(bodies[0].body()?, seed, u32::from(seats), landscape)?
        } else {
            if seats != 2 || ai_mask != 2 || !(3..15).contains(&epoch) {
                return None;
            }
            scenario::starts(bodies[0].body()?, seed, &scenario)?
        };
        let moon_camps = camps_on(bodies[1].body()?, seed, u32::from(seats), landscape)?;
        let second_camps = camps_on(bodies[2].body()?, seed, u32::from(seats), landscape)?;

        let space_flight = epoch >= 15;
        let players = (0..seats)
            .map(|seat| PlayerState {
                infantry: None,
                arsenal: false,
                medicine: false,
                university: false,
                clergy: false,
                prophets: false,
                workshop: false,
                seat,
                team: seat,
                fast_build: None,
                ai: (ai_mask & (1 << seat)) != 0,
                epoch,
                profile,
                start_epoch: (epoch < 15).then_some(epoch),
                space_flight,
                viewed_body: 0,
                stock: if epoch < 15 {
                    Stock {
                        food: 15000,
                        wood: 15000,
                        stone: 5000,
                        gold: 10000,
                        iron: 10000,
                    }
                } else {
                    Stock {
                        food: 1500,
                        wood: 1200,
                        stone: 800,
                        gold: 1000,
                        iron: 1200,
                    }
                },
                resigned: false,
                economy: None,
            })
            .collect();

        let mut system = Self {
            navigation: Some(5),
            shared_economy: true,
            shared_sites: false,
            limited_workplaces: true,
            continuous_gather: false,
            brisk_walk: false,
            revised_tempo: false,
            quick_walk: false,
            world_limit: None,
            end_epoch: None,
            morale_mode: None,
            wonders: None,
            setup: None,
            scenario,
            landscape,
            expedition_ai: ai_mask != 0,
            second_planet_ai: ai_mask != 0 && profile.expansion(),
            version: if profile == EpochProfile::Base {
                VERSION
            } else if epoch == 15 {
                2
            } else if ai_mask != 0 {
                5
            } else {
                4
            },
            seed,
            tick: 0,
            next_entity_id: 1,
            next_transfer_id: 1,
            bodies,
            players,
            entities: Vec::new(),
            transfers: Vec::new(),
            calamities: Vec::new(),
            launch_sites: BTreeMap::new(),
            victory: VictoryState::Ongoing,
        };

        if epoch < 15 {
            system.populate_ages(&home_camps, &moon_camps, &second_camps);
            system.append_objects()?;
            system.plant_woods(&[&home_camps, &second_camps]);
            return Some(system);
        }
        for (seat, camp) in home_camps.iter().enumerate() {
            let owner = Some(seat as u8);
            for &(kind_id, pose) in &camp.entities {
                match kind_id {
                    4 => {
                        system.spawn(owner, EntityKind::TownCentre, pose);
                    }
                    6 => {
                        system.spawn(owner, EntityKind::Villager, pose);
                    }
                    7 => {
                        system.spawn(owner, EntityKind::Soldier, pose);
                    }
                    3 => {
                        system.spawn(None, EntityKind::Tree, pose);
                    }
                    0..=2 => {
                        system.spawn(None, EntityKind::Mineral, pose);
                    }
                    _ => {}
                }
            }
        }
        // Seed natural local resources on Moon and Second Planet without player units.
        for remote in [&moon_camps, &second_camps] {
            for camp in remote {
                for &(kind_id, pose) in &camp.entities {
                    match kind_id {
                        3 => {
                            system.spawn(None, EntityKind::Tree, pose);
                        }
                        0..=2 => {
                            system.spawn(None, EntityKind::Mineral, pose);
                        }
                        _ => {}
                    }
                }
            }
        }
        system.plant_woods(&[&home_camps, &second_camps]);
        Some(system)
    }

    pub fn snapshot(&self) -> SystemSnapshot {
        SystemSnapshot {
            version: self.version,
            navigation: self.navigation,
            shared_economy: self.shared_economy,
            shared_sites: self.shared_sites,
            limited_workplaces: self.limited_workplaces,
            continuous_gather: self.continuous_gather,
            brisk_walk: self.brisk_walk,
            revised_tempo: self.revised_tempo,
            quick_walk: self.quick_walk,
            world_limit: self.world_limit,
            end_epoch: self.end_epoch,
            morale_mode: self.morale_mode,
            wonders: self.wonders.clone(),
            setup: self.setup,
            scenario: self.scenario.clone(),
            landscape: self.landscape,
            expedition_ai: self.expedition_ai,
            second_planet_ai: self.second_planet_ai,
            seed: self.seed,
            tick: self.tick,
            next_entity_id: self.next_entity_id,
            next_transfer_id: self.next_transfer_id,
            bodies: self.bodies.clone(),
            players: self.players.clone(),
            entities: self.entities.clone(),
            transfers: self.transfers.clone(),
            calamities: self.calamities.clone(),
            victory: self.victory,
        }
    }

    pub fn end_epoch(&self) -> u8 {
        self.end_epoch
            .unwrap_or_else(|| self.players[0].profile.last())
    }

    pub fn with_end_epoch(mut self, last: u8) -> Option<Self> {
        let maximum = self.players[0].profile.last();
        if self.tick != 0
            || !(self.players[0].epoch..=maximum).contains(&last)
            || self
                .entities
                .iter()
                .any(|e| e.queue.iter().any(|j| j.kind == JobKind::Advance))
        {
            return None;
        }
        self.end_epoch = (last < maximum).then_some(last);
        Some(self)
    }

    pub fn with_world_limit(mut self, world: u32) -> Option<Self> {
        if self.tick != 0 || (world != 0 && !crate::settings::valid_world_limit(world)) {
            return None;
        }
        self.world_limit = Some(world);
        Some(self)
    }

    pub fn population(&self, seat: u8) -> Option<Population> {
        let capacity =
            crate::production::population_limit(self.world_limit?, self.players.len() as u32)
                as usize;
        let capacity = (capacity + self.players.get(seat as usize)?.medical_room())
            .saturating_add_signed(self.arena_room(seat));
        let mut active = 0;
        let mut reserved = 0;
        for entity in self
            .entities
            .iter()
            .chain(self.transfers.iter().flat_map(|t| &t.passengers))
        {
            if entity.owner != Some(seat) || entity.hp == 0 {
                continue;
            }
            let player = &self.players[seat as usize];
            if entity.kind.is_mobile() {
                active += player.seats(entity.troop);
            }
            reserved += entity
                .queue
                .iter()
                .filter(|j| j.kind.unit().is_some())
                .map(|j| player.seats(j.troop))
                .sum::<usize>();
        }
        Some(Population {
            active,
            reserved,
            capacity,
            free: capacity.saturating_sub(active + reserved),
        })
    }

    /// Longer steps on foot. Work, harvest and training keep their ticks.
    pub fn with_quick_walk(mut self, enabled: bool) -> Self {
        if self.tick == 0 {
            self.quick_walk = enabled;
        }
        self
    }

    pub fn with_reference_tempo(mut self, enabled: bool) -> Self {
        if self.tick == 0 {
            self.revised_tempo = enabled;
        }
        self
    }

    pub fn with_brisk_walk(mut self, enabled: bool) -> Self {
        if self.tick == 0 {
            self.brisk_walk = enabled;
        }
        self
    }

    /// Older rooms have no barracks when starting in XV. Append the
    /// reserved camp buildings without renumbering units in saved games.
    pub fn with_shared_sites(mut self, enabled: bool) -> Option<Self> {
        if self.tick != 0 || self.shared_sites {
            return None;
        }
        self.shared_sites = enabled;
        if enabled && self.version == 2 {
            for (seat, camp) in camps_on(
                self.body(0)?,
                self.seed,
                self.players.len() as u32,
                self.landscape,
            )?
            .iter()
            .enumerate()
            {
                let (_, pose) = camp.entities.iter().find(|(kind, _)| *kind == 5)?;
                self.spawn(Some(seat as u8), EntityKind::Barracks, *pose);
            }
        }
        Some(self)
    }

    pub fn can_build_barracks(&self) -> bool {
        self.shared_sites || self.version >= 3
    }

    pub fn site_quote(&self, kind: EntityKind) -> (Stock, u32) {
        if self.shared_sites && matches!(kind, EntityKind::TownCentre | EntityKind::Barracks) {
            (
                Stock {
                    wood: crate::construction::civic_build_wood(kind == EntityKind::Barracks),
                    ..Stock::default()
                },
                crate::construction::civic_build_ticks(),
            )
        } else {
            (kind.cost(), kind.build_ticks())
        }
    }

    pub fn site_remaining(&self, kind: EntityKind, ticks_left: u32) -> u32 {
        if matches!(
            kind,
            EntityKind::House
                | EntityKind::Granary
                | EntityKind::Farm
                | EntityKind::Archery
                | EntityKind::Stable
                | EntityKind::Hospital
                | EntityKind::University
                | EntityKind::Temple
                | EntityKind::Workshop
        ) || kind.is_wonder()
        {
            return crate::construction::single_work_left(
                f64::from(kind.max_hp()),
                kind.build_ticks(),
                ticks_left,
            );
        }
        if self.shared_sites && matches!(kind, EntityKind::TownCentre | EntityKind::Barracks) {
            crate::construction::civic_work_left(kind == EntityKind::Barracks, ticks_left)
        } else {
            ticks_left
        }
    }

    pub fn with_setup(mut self, setup: Option<Setup>) -> Option<Self> {
        if let Some(options) = setup {
            if self.tick != 0 || !options.valid(self.players[1].ai) {
                return None;
            }
            let amount = |i| crate::settings::starting_stock(options.deathmatch, i);
            for player in &mut self.players {
                player.stock = Stock {
                    food: amount(0),
                    wood: amount(1),
                    stone: amount(2),
                    gold: amount(3),
                    iron: amount(4),
                };
            }
            if options.extra_groves {
                // Both clusters are inside the guaranteed dry camp and visible
                // from the town. Leave the approaches to the main deposits clear.
                let home = self.body(0)?;
                let sites = if self.scenario.is_empty() {
                    camps_on(home, self.seed, self.players.len() as u32, self.landscape)?
                } else {
                    scenario::starts(home, self.seed, &self.scenario)?
                };
                for camp in sites {
                    for (kind, positions) in [
                        (
                            EntityKind::Berries,
                            [
                                (-24., -5.),
                                (-22., -7.),
                                (-19., -8.),
                                (-22., -10.),
                                (-18., -11.),
                                (-20., -13.),
                            ],
                        ),
                        (
                            EntityKind::Tree,
                            [
                                (-13., 10.),
                                (-11., 12.),
                                (-14., 13.),
                                (-9., 14.),
                                (-12., 15.),
                                (-15., 16.),
                            ],
                        ),
                    ] {
                        for (x, z) in positions {
                            self.spawn(None, kind, settlement::offset(camp.centre, x, z));
                        }
                    }
                }
            }
            self.setup = setup;
        }
        Some(self)
    }

    pub fn speed_factor(&self) -> f64 {
        self.setup.map_or(1., |s| s.speed)
    }

    pub fn training_ticks(&self, unit: EntityKind) -> u32 {
        unit.duration(self.shared_economy)
    }

    pub fn can_train(&self, site: EntityKind, unit: EntityKind) -> bool {
        training_allowed(self.version, self.shared_sites, site, unit)
    }

    pub fn restore(snapshot: SystemSnapshot) -> Option<Self> {
        if !snapshot.scenario.is_empty() {
            if snapshot.players.len() != 2
                || !snapshot.players[1].ai
                || !matches!(snapshot.players[0].start_epoch, Some(3..=14))
            {
                return None;
            }
            scenario::starts(
                snapshot.bodies.first()?.body()?,
                snapshot.seed,
                &snapshot.scenario,
            )?;
        }
        if snapshot
            .world_limit
            .is_some_and(|n| n != 0 && !crate::settings::valid_world_limit(n))
        {
            return None;
        }
        if snapshot.landscape > 1
            || !matches!(snapshot.navigation, None | Some(1..=5))
            || !(1..=VERSION).contains(&snapshot.version)
            || snapshot.second_planet_ai && !snapshot.expedition_ai
            || snapshot.bodies.is_empty()
            || !(2..=8).contains(&snapshot.players.len())
            || snapshot
                .setup
                .is_some_and(|s| !snapshot.shared_economy || !s.valid(snapshot.players[1].ai))
            || matches!(snapshot.next_entity_id, 0 | u32::MAX)
            || matches!(snapshot.next_transfer_id, 0 | u32::MAX)
        {
            return None;
        }
        if let Some(last) = snapshot.end_epoch
            && snapshot
                .players
                .iter()
                .any(|p| last < p.epoch || last >= p.profile.last())
        {
            return None;
        }
        ages::validate(&snapshot)?;
        farming::validate(&snapshot)?;
        prophets::validate(&snapshot)?;
        let mut bodies = BTreeSet::new();
        let mut ids = BTreeSet::new();
        let mut transfers = BTreeSet::new();
        for spec in &snapshot.bodies {
            if !bodies.insert(spec.id) {
                return None;
            }
            spec.body()?;
        }
        for (idx, p) in snapshot.players.iter().enumerate() {
            if (snapshot.version == 6) != (p.profile == EpochProfile::Base) {
                return None;
            }
            if snapshot.version >= 3 {
                let first = p.start_epoch?;
                if !(1..15).contains(&first)
                    || !(first..=p.profile.last()).contains(&p.epoch)
                    || p.space_flight != (p.epoch == 15)
                    || p.start_epoch != snapshot.players[0].start_epoch
                {
                    return None;
                }
            } else if p.start_epoch.is_some() {
                return None;
            }
            if usize::from(p.seat) != idx {
                return None;
            }
            if !snapshot.bodies.iter().any(|b| b.id == p.viewed_body) {
                return None;
            }
        }
        // Passengers leave the surface but keep their original entity ID.
        for e in snapshot
            .entities
            .iter()
            .chain(snapshot.transfers.iter().flat_map(|t| &t.passengers))
        {
            if e.id == 0 || e.id >= snapshot.next_entity_id || !ids.insert(e.id) {
                return None;
            }
            let body = snapshot.bodies.iter().find(|b| b.id == e.body_id)?.body()?;
            e.pose(body)?;
            if let EntityOrder::Gather {
                effort: Some(effort),
                ..
            } = e.order
                && (!snapshot.shared_economy
                    || effort == 0
                    || effort >= crate::harvest::gather_interval(snapshot.revised_tempo))
            {
                return None;
            }
            if let EntityOrder::Attack { aim_up, .. } = e.order {
                if aim_up.is_some() != (snapshot.navigation >= Some(3)) || !e.kind.is_mobile() {
                    return None;
                }
                if let Some(up) = aim_up
                    && unit(up)?.iter().zip(up).any(|(a, b)| (a - b).abs() > 1e-10)
                {
                    return None;
                }
            }
            if !e.waypoints.is_empty() {
                if snapshot.navigation.is_none()
                    || !e.kind.is_mobile()
                    || e.waypoints.len() > 4096
                    || !(matches!(e.order, EntityOrder::MoveTo { .. })
                        || matches!(
                            e.order,
                            EntityOrder::Attack {
                                aim_up: Some(_),
                                ..
                            }
                        )
                        || snapshot.navigation >= Some(2)
                            && e.kind == EntityKind::Villager
                            && matches!(
                                e.order,
                                EntityOrder::Gather { .. }
                                    | EntityOrder::ReturnResource { .. }
                                    | EntityOrder::FoundBuilding { .. }
                            ))
                {
                    return None;
                }
                for &up in &e.waypoints {
                    if unit(up)?.iter().zip(up).any(|(a, b)| (a - b).abs() > 1e-10) {
                        return None;
                    }
                }
            }
            if let EntityOrder::Rally { target_up } = e.order {
                e.owner?;
                let normalized = unit(target_up)?;
                if e.kind != EntityKind::TownCentre
                    && !training_allowed(
                        snapshot.version,
                        snapshot.shared_sites,
                        e.kind,
                        EntityKind::Soldier,
                    )
                    && e.kind != EntityKind::Temple
                    || normalized
                        .iter()
                        .zip(target_up)
                        .any(|(a, b)| (a - b).abs() > 1e-10)
                    || Surface::with_landscape(body, snapshot.seed, snapshot.landscape)
                        .height(target_up)?
                        <= 0.0
                {
                    return None;
                }
            }
            if let Some(owner) = e.owner
                && usize::from(owner) >= snapshot.players.len()
            {
                return None;
            }
        }
        for tr in &snapshot.transfers {
            let to = snapshot
                .bodies
                .iter()
                .find(|b| b.id == tr.to_body)?
                .body()?;
            if tr.id == 0
                || tr.id >= snapshot.next_transfer_id
                || !transfers.insert(tr.id)
                || tr.passengers.iter().any(|e| {
                    e.owner != Some(tr.owner) || e.body_id != tr.from_body || !e.kind.is_mobile()
                })
                || !bodies.contains(&tr.from_body)
                || tr.from_body == tr.to_body
                || tr.passengers.is_empty()
                || tr.passengers.len() > MAX_PASSENGERS
                || usize::from(tr.owner) >= snapshot.players.len()
            {
                return None;
            }
            to.pose(tr.landing_up, tr.landing_forward)?;
        }
        Some(Self {
            version: snapshot.version,
            navigation: snapshot.navigation,
            shared_economy: snapshot.shared_economy,
            shared_sites: snapshot.shared_sites,
            limited_workplaces: snapshot.limited_workplaces,
            continuous_gather: snapshot.continuous_gather,
            brisk_walk: snapshot.brisk_walk,
            revised_tempo: snapshot.revised_tempo,
            quick_walk: snapshot.quick_walk,
            world_limit: snapshot.world_limit,
            end_epoch: snapshot.end_epoch,
            morale_mode: snapshot.morale_mode,
            wonders: snapshot.wonders,
            setup: snapshot.setup,
            scenario: snapshot.scenario,
            landscape: snapshot.landscape,
            expedition_ai: snapshot.expedition_ai,
            second_planet_ai: snapshot.second_planet_ai,
            seed: snapshot.seed,
            tick: snapshot.tick,
            next_entity_id: snapshot.next_entity_id,
            next_transfer_id: snapshot.next_transfer_id,
            bodies: snapshot.bodies,
            players: snapshot.players,
            entities: snapshot.entities,
            transfers: snapshot.transfers,
            calamities: snapshot.calamities,
            launch_sites: BTreeMap::new(),
            victory: snapshot.victory,
        })
    }

    pub fn to_json(&self) -> Result<String, serde_json::Error> {
        serde_json::to_string(&self.snapshot())
    }

    pub fn from_json(raw: &str) -> Option<Self> {
        let snap: SystemSnapshot = serde_json::from_str(raw).ok()?;
        Self::restore(snap)
    }

    pub fn seed(&self) -> u32 {
        self.seed
    }

    pub fn tick(&self) -> u64 {
        self.tick
    }

    pub fn bodies(&self) -> &[BodySpec] {
        &self.bodies
    }

    pub fn players(&self) -> &[PlayerState] {
        &self.players
    }

    pub fn entities(&self) -> &[Entity] {
        &self.entities
    }

    pub fn transfers(&self) -> &[Transfer] {
        &self.transfers
    }

    pub fn launch_sites(&self, transfer: u32) -> Option<&BTreeSet<u32>> {
        self.launch_sites.get(&transfer)
    }

    pub fn victory(&self) -> VictoryState {
        self.victory
    }

    pub fn body(&self, body_id: u32) -> Option<Body> {
        self.bodies.iter().find(|b| b.id == body_id)?.body()
    }

    /// 0 for old matches and scenarios, 1 with mountains and woods.
    pub fn landscape(&self) -> u8 {
        self.landscape
    }

    pub fn surface(&self, body_id: u32) -> Option<Surface> {
        Some(Surface::with_landscape(
            self.body(body_id)?,
            self.seed,
            self.landscape,
        ))
    }

    pub fn entity(&self, id: u32) -> Option<&Entity> {
        self.entities.iter().find(|e| e.id == id)
    }

    fn launchpads(&self, player: u8, origin: Body) -> Vec<(u32, Pose)> {
        self.entities
            .iter()
            .filter(|e| {
                e.owner == Some(player)
                    && e.kind == EntityKind::Launchpad
                    && e.body_id == origin.id()
                    && e.hp > 0
            })
            .filter_map(|e| Some((e.id, e.pose(origin)?)))
            .collect()
    }

    // Same tie break for the passenger manifest and the authoritative order.
    fn nearest_pad(launchpads: &[(u32, Pose)], upose: Pose) -> Option<u32> {
        launchpads
            .iter()
            .filter_map(|&(id, pad)| Some((pad.distance(upose)?, id)))
            .filter(|(distance, _)| *distance <= BOARDING_RANGE)
            .min_by(|a, b| a.0.total_cmp(&b.0).then(a.1.cmp(&b.1)))
            .map(|(_, site)| site)
    }

    pub fn boarding_sites(&self, player: u8) -> BTreeMap<u32, u32> {
        let Some(p) = self.players.get(usize::from(player)) else {
            return BTreeMap::new();
        };
        let Some(body) = self
            .body(p.viewed_body)
            .filter(|_| p.space_flight && p.epoch >= 15 && !p.resigned)
        else {
            return BTreeMap::new();
        };
        let pads = self.launchpads(player, body);
        if pads.is_empty() {
            return BTreeMap::new();
        }
        self.entities
            .iter()
            .filter(|e| {
                e.owner == Some(player) && e.hp > 0 && e.body_id == body.id() && e.kind.is_mobile()
            })
            .filter_map(|e| Some((e.id, Self::nearest_pad(&pads, e.pose(body)?)?)))
            .collect()
    }

    /// Great-circle surface distance between two entities. Returns `None` if
    /// they are on different celestial bodies, even at identical local vectors.
    pub fn surface_distance(&self, a: u32, b: u32) -> Option<f64> {
        let ea = self.entity(a)?;
        let eb = self.entity(b)?;
        if ea.body_id != eb.body_id {
            return None;
        }
        let body = self.body(ea.body_id)?;
        ea.pose(body)?.distance(eb.pose(body)?)
    }

    fn observers(&self, team: u8, body: Body) -> Vec<(Pose, f64)> {
        self.entities
            .iter()
            .filter(|e| {
                e.body_id == body.id()
                    && e.hp > 0
                    && e.owner
                        .and_then(|o| self.players.get(usize::from(o)))
                        .is_some_and(|p| p.team == team)
            })
            .filter_map(|e| Some((e.pose(body)?, self.sight(e))))
            .collect()
    }

    /// Entities visible to `player` on `body_id`. Strictly isolated by body:
    /// observers on other celestial bodies never reveal `body_id`.
    pub fn visible_entities(&self, player: u8, body_id: u32) -> Vec<u32> {
        let Some(team) = self.players.get(usize::from(player)).map(|p| p.team) else {
            return Vec::new();
        };
        let Some(body) = self.body(body_id) else {
            return Vec::new();
        };
        let observers = self.observers(team, body);
        let library = self.has_library(player);
        if observers.is_empty() && !library {
            return Vec::new();
        }
        self.entities
            .iter()
            .filter(|e| {
                if e.body_id != body_id || e.hp <= 0 {
                    return false;
                }
                if e.owner
                    .and_then(|o| self.players.get(usize::from(o)))
                    .is_some_and(|p| p.team == team)
                {
                    return true;
                }
                if library && e.owner.is_some() && e.kind.is_building() {
                    return true;
                }
                let Some(pose) = e.pose(body) else {
                    return false;
                };
                observers
                    .iter()
                    .any(|&(obs, sight)| obs.distance(pose).is_some_and(|d| d <= sight))
            })
            .map(|e| e.id)
            .collect()
    }

    pub fn address_of(&self, entity_id: u32) -> Option<Address> {
        let entity = self.entity(entity_id)?;
        let body = self.body(entity.body_id)?;
        Some(Address::from(entity.pose(body)?))
    }

    /// Deterministic dry landing point on `body_id` suitable for exploration
    /// and colonization tests (uses `settlement::camps`).
    pub fn dry_landing_pose(&self, body_id: u32, seat_index: usize) -> Option<Pose> {
        let body = self.body(body_id)?;
        let sites = camps_on(
            body,
            self.seed,
            u32::from(self.players.len() as u8),
            self.landscape,
        )?;
        sites.get(seat_index).map(|c| c.centre)
    }

    fn spawn(&mut self, owner: Option<u8>, kind: EntityKind, pose: Pose) -> u32 {
        let id = self.next_entity_id;
        self.next_entity_id += 1;
        let max_hp =
            owner
                .map(|seat| &self.players[usize::from(seat)])
                .map_or(kind.max_hp(), |p| {
                    if p.medicine && kind == EntityKind::Villager {
                        p.villager_hp()
                    } else if kind == EntityKind::Priest {
                        p.priest_hp()
                    } else if kind == EntityKind::Prophet {
                        p.prophet_hp()
                    } else {
                        p.building_hp(kind)
                    }
                });
        self.entities.push(Entity {
            granary: None,
            troop: None,
            id,
            owner,
            kind,
            body_id: pose.body().id(),
            up: pose.up(),
            forward: pose.forward(),
            hp: max_hp,
            max_hp,
            cooldown: 0,
            carry: 0,
            carry_wood: true,
            cargo: None,
            waypoints: Vec::new(),
            queue: Vec::new(),
            order: EntityOrder::Idle,
            power: prophets::first_power(kind),
            affliction: None,
            burning: None,
        });
        id
    }

    fn is_dry_site(&self, body_id: u32, up: Vector, radius: f64) -> bool {
        let Some(body) = self.body(body_id) else {
            return false;
        };
        let Some(surface) = self.surface(body_id) else {
            return false;
        };
        let Some(pose) = body.pose(up, default_tangent(up)) else {
            return false;
        };
        let Some(height) = surface.height(pose.up()) else {
            return false;
        };
        if height <= 0.0 {
            return false;
        }
        // Verify perimeter dry clearance around the continuous site without grid snap.
        for step in 0..8 {
            let angle = f64::from(step) * std::f64::consts::FRAC_PI_4;
            let Some(turned) = pose.turn(angle) else {
                return false;
            };
            let Some(sample) = turned.advance(radius) else {
                return false;
            };
            if surface.height(sample.up()).is_none_or(|h| h <= 0.0) {
                return false;
            }
        }
        true
    }

    fn site_clear_on_body(&self, body_id: u32, up: Vector, radius: f64) -> bool {
        let Some(body) = self.body(body_id) else {
            return false;
        };
        let Some(probe) = body.pose(up, default_tangent(up)) else {
            return false;
        };
        let candidate = Structure {
            id: 0,
            pose: probe,
            footprint: Footprint::Circle { radius },
        };
        !self.entities.iter().any(|e| {
            if e.body_id != body_id || e.hp <= 0 {
                return false;
            }
            // A pending order reserves the future foundation, not the
            // builder's feet. Reassigning the worker releases it naturally.
            let (site, kind) = match e.order {
                EntityOrder::FoundBuilding {
                    kind,
                    target_up,
                    target_forward,
                    ..
                } => (body.pose(target_up, target_forward), kind),
                _ if e.kind.is_building() || e.kind.is_resource() => (e.pose(body), e.kind),
                _ => return false,
            };
            site.is_some_and(|pose| {
                if kind.is_resource() {
                    return discs_collide(probe, radius, pose, kind.footprint());
                }
                foundations_overlap(
                    candidate,
                    Structure {
                        id: e.id,
                        pose,
                        footprint: Footprint::Circle {
                            radius: kind.footprint(),
                        },
                    },
                )
            })
        })
    }

    /// Revision 5 uses the same per-material rounding as rectangular maps.
    /// Older replays consumed the entire price on reassignment.
    pub fn construction_refund(&self, worker: &Entity) -> Option<Stock> {
        let EntityOrder::FoundBuilding {
            kind, ticks_left, ..
        } = worker.order
        else {
            return None;
        };
        if self.navigation < Some(5) || worker.kind != EntityKind::Villager || !kind.is_building() {
            return None;
        }
        let (price, total) = self.site_quote(kind);
        let ticks_left = self.site_remaining(kind, ticks_left);
        let refund = |cost: u32| {
            crate::construction::building_refund(
                cost.into(),
                ticks_left.min(total).into(),
                total.into(),
            ) as u32
        };
        Some(Stock {
            food: refund(price.food),
            wood: refund(price.wood),
            gold: refund(price.gold),
            iron: refund(price.iron),
            stone: refund(price.stone),
        })
    }

    // Only call after every route and the complete group have been validated.
    fn release_site(&mut self, index: usize) {
        let e = &self.entities[index];
        if let (Some(owner), Some(amount)) = (e.owner, self.construction_refund(e)) {
            self.players[usize::from(owner)].stock.credit(amount);
        }
    }

    fn march(&mut self, index: usize, target_up: Vector) -> Result<(), CommandError> {
        let (target_up, waypoints) = if self.navigation.is_some() {
            self.route(index, target_up, 0.)?
        } else {
            (target_up, Vec::new())
        };
        self.release_site(index);
        let e = &mut self.entities[index];
        e.waypoints = waypoints;
        e.order = EntityOrder::MoveTo { target_up };
        Ok(())
    }

    pub fn command(&mut self, player: u8, cmd: Command) -> Result<(), CommandError> {
        if self.victory != VictoryState::Ongoing {
            return Err(CommandError::MatchEnded);
        }
        let Some(p) = self.players.get(usize::from(player)) else {
            return Err(CommandError::InvalidPlayer);
        };
        if p.resigned {
            return Err(CommandError::InvalidPlayer);
        }

        match cmd {
            Command::Cheat(action) => {
                if player != 0 || p.ai || self.players.len() != 2 || !self.players[1].ai {
                    return Err(CommandError::InvalidPlayer);
                }
                let p = &mut self.players[0];
                let fast = p.fast_build.get_or_insert(false);
                match action {
                    Cheat::FastBuild => *fast = !*fast,
                    Cheat::Resources => {
                        let s = &mut p.stock;
                        for value in [
                            &mut s.food,
                            &mut s.wood,
                            &mut s.stone,
                            &mut s.gold,
                            &mut s.iron,
                        ] {
                            *value = cheat_stock(*value);
                        }
                    }
                }
                Ok(())
            }
            Command::SetCamera { body_id } => {
                if !self.bodies.iter().any(|b| b.id == body_id) {
                    return Err(CommandError::UnknownBody);
                }
                self.players[usize::from(player)].viewed_body = body_id;
                Ok(())
            }
            Command::Resign => {
                self.players[usize::from(player)].resigned = true;
                self.entities.retain(|e| e.owner != Some(player));
                self.transfers.retain(|t| {
                    if t.owner == player {
                        self.launch_sites.remove(&t.id);
                        return false;
                    }
                    true
                });
                self.update_victory();
                Ok(())
            }
            Command::SetRally {
                building_id,
                body_id,
                target_up,
            } => {
                let idx = self
                    .entities
                    .iter()
                    .position(|e| e.id == building_id && e.hp > 0)
                    .ok_or(CommandError::UnknownEntity)?;
                let site = &self.entities[idx];
                if site.owner != Some(player) {
                    return Err(CommandError::NotOwned);
                }
                if site.body_id != body_id {
                    return Err(CommandError::WrongBody);
                }
                if site.kind != EntityKind::TownCentre
                    && site.kind != EntityKind::Temple
                    && !self.can_train(site.kind, EntityKind::Soldier)
                {
                    return Err(CommandError::InvalidTarget);
                }
                let order = if let Some(target) = target_up {
                    let target_up = unit(target).ok_or(CommandError::InvalidTarget)?;
                    if !self.is_dry_site(body_id, target_up, EntityKind::Soldier.footprint()) {
                        return Err(CommandError::NotDryLand);
                    }
                    EntityOrder::Rally { target_up }
                } else {
                    EntityOrder::Idle
                };
                self.entities[idx].order = order;
                Ok(())
            }
            Command::Deliver {
                unit_ids,
                body_id,
                depot_id,
            } => self.deliver(player, &unit_ids, body_id, depot_id),
            Command::Stop { unit_ids, body_id } => self.stop_units(player, &unit_ids, body_id),
            Command::MoveGroup {
                unit_ids,
                body_id,
                target_up,
                target_forward,
                formation,
            } => {
                let body = self.body(body_id).ok_or(CommandError::UnknownBody)?;
                let dest = body
                    .pose(target_up, target_forward)
                    .ok_or(CommandError::InvalidTarget)?;
                self.group_march(player, &unit_ids, dest, formation)
            }
            Command::Move {
                unit_id,
                body_id,
                target_up,
            } => {
                let target_up = unit(target_up).ok_or(CommandError::InvalidTarget)?;
                let Some(idx) = self
                    .entities
                    .iter()
                    .position(|e| e.id == unit_id && e.hp > 0)
                else {
                    return Err(CommandError::UnknownEntity);
                };
                if self.entities[idx].owner != Some(player) {
                    return Err(CommandError::NotOwned);
                }
                if !self.entities[idx].kind.is_mobile() {
                    return Err(CommandError::InvalidUnit);
                }
                if self.entities[idx].body_id != body_id {
                    return Err(CommandError::WrongBody);
                }
                if !self.is_dry_site(body_id, target_up, self.entities[idx].kind.footprint()) {
                    return Err(CommandError::NotDryLand);
                }
                self.march(idx, target_up)
            }
            Command::Gather {
                unit_id,
                resource_id,
            } => self.gather_units(player, &[unit_id], resource_id),
            Command::GatherGroup {
                unit_ids,
                resource_id,
            } => {
                if !(2..=self.formation_limit()).contains(&unit_ids.len()) {
                    return Err(CommandError::InvalidUnit);
                }
                self.gather_units(player, &unit_ids, resource_id)
            }
            Command::Attack { unit_id, target_id } => {
                self.attack_units(player, &[unit_id], target_id)
            }
            Command::Invoke {
                unit_id,
                spell,
                target_id,
                target_up,
            } => self.order_invocation(player, unit_id, spell, target_id, target_up),
            Command::Convert { unit_id, target_id } => {
                self.order_conversion(player, unit_id, target_id)
            }
            Command::AttackGroup {
                unit_ids,
                target_id,
            } => {
                if !(2..=self.formation_limit()).contains(&unit_ids.len()) {
                    return Err(CommandError::InvalidUnit);
                }
                self.attack_units(player, &unit_ids, target_id)
            }
            Command::CancelBuilding {
                builder_id,
                kind,
                seen_tick,
            } => {
                let index = self
                    .entities
                    .iter()
                    .position(|e| e.id == builder_id && e.hp > 0)
                    .ok_or(CommandError::UnknownEntity)?;
                let e = &self.entities[index];
                if e.owner != Some(player) {
                    return Err(CommandError::NotOwned);
                }
                if seen_tick > self.tick
                    || self.construction_refund(e).is_none()
                    || !matches!(e.order,EntityOrder::FoundBuilding{kind:current,..} if current==kind)
                {
                    return Err(CommandError::InvalidTarget);
                }
                self.stop_order(index);
                Ok(())
            }
            Command::FoundBuilding {
                builder_id,
                kind,
                body_id,
                target_up,
                target_forward,
            } => {
                if !kind.is_building()
                    || (kind == EntityKind::House && self.morale_mode.is_none())
                    || (kind == EntityKind::Barracks && !self.can_build_barracks())
                    || (matches!(kind, EntityKind::Archery | EntityKind::Stable) && !self.arsenal())
                    || !self.players[usize::from(player)].knows(kind)
                    || (kind == EntityKind::Workshop && !self.workshop())
                    || (kind.is_wonder() && self.wonders.is_none())
                {
                    return Err(CommandError::InvalidTarget);
                }
                let body = self.body(body_id).ok_or(CommandError::UnknownBody)?;
                let site_pose = body
                    .pose(target_up, target_forward)
                    .ok_or(CommandError::InvalidTarget)?;
                let Some(u_idx) = self
                    .entities
                    .iter()
                    .position(|e| e.id == builder_id && e.hp > 0)
                else {
                    return Err(CommandError::UnknownEntity);
                };
                if self.entities[u_idx].owner != Some(player) {
                    return Err(CommandError::NotOwned);
                }
                if self.entities[u_idx].kind != EntityKind::Villager {
                    return Err(CommandError::InvalidUnit);
                }
                if self.entities[u_idx].body_id != body_id {
                    return Err(CommandError::WrongBody);
                }
                if kind == EntityKind::Launchpad && !self.players[usize::from(player)].space_flight
                {
                    return Err(CommandError::SpaceFlightRequired);
                }
                if matches!(kind, EntityKind::Farm | EntityKind::Granary)
                    && (!self.continuous_gather || self.players[player as usize].epoch < 3)
                {
                    return Err(CommandError::AgeUnavailable);
                }
                if matches!(
                    kind,
                    EntityKind::Archery
                        | EntityKind::Stable
                        | EntityKind::Hospital
                        | EntityKind::University
                        | EntityKind::Workshop
                ) {
                    let (from, to) = site_ages(kind);
                    if !(from..=to).contains(&self.players[player as usize].epoch) {
                        return Err(CommandError::AgeUnavailable);
                    }
                }
                if kind.is_wonder()
                    && self
                        .wonder_age(player)
                        .is_none_or(|age| self.players[player as usize].epoch < age)
                {
                    return Err(CommandError::AgeUnavailable);
                }
                let granary = if kind == EntityKind::Farm {
                    Some(
                        self.field_store(player, site_pose, builder_id)
                            .ok_or(CommandError::InvalidTarget)?,
                    )
                } else {
                    None
                };
                if !self.is_dry_site(body_id, site_pose.up(), kind.footprint()) {
                    return Err(CommandError::NotDryLand);
                }
                if !self.site_clear_on_body(body_id, site_pose.up(), kind.footprint()) {
                    return Err(CommandError::BlockedSite);
                }
                let path =
                    self.route_within_range(u_idx, site_pose.up(), kind.footprint() + 1.5)?;
                let mut stock = self.players[usize::from(player)].stock;
                if let Some(amount) = self.construction_refund(&self.entities[u_idx]) {
                    stock.credit(amount);
                }
                let (price, ticks_left) = self.site_quote(kind);
                if !stock.deduct(price) {
                    return Err(CommandError::InsufficientResources);
                }
                self.players[usize::from(player)].stock = stock;
                self.entities[u_idx].waypoints = path;
                self.entities[u_idx].order = EntityOrder::FoundBuilding {
                    granary,
                    kind,
                    target_up: site_pose.up(),
                    target_forward: site_pose.forward(),
                    ticks_left,
                };
                Ok(())
            }
            Command::Advance { building_id } => self.advance_epoch(player, building_id),
            Command::CancelJob {
                building_id,
                index,
                length,
                kind,
                seen_tick,
            } => {
                if seen_tick > self.tick {
                    return Err(CommandError::InvalidTarget);
                }
                self.cancel_job(player, building_id, index, length, kind)
            }
            Command::Train { building_id, kind } | Command::TrainFive { building_id, kind } => {
                let batch = matches!(cmd, Command::TrainFive { .. });
                if !kind.is_mobile() {
                    return Err(CommandError::InvalidUnit);
                }
                let Some(b_idx) = self
                    .entities
                    .iter()
                    .position(|e| e.id == building_id && e.hp > 0)
                else {
                    return Err(CommandError::UnknownEntity);
                };
                if self.entities[b_idx].owner != Some(player) {
                    return Err(CommandError::NotOwned);
                }
                if !self.can_train(self.entities[b_idx].kind, kind)
                    || !self.players[usize::from(player)].knows(kind)
                {
                    return Err(CommandError::InvalidTarget);
                }
                if kind == EntityKind::Soldier && self.players[player as usize].infantry.is_some() {
                    let object = self.players[player as usize]
                        .default_recruit(self.entities[b_idx].kind)
                        .ok_or(CommandError::AgeUnavailable)?;
                    return self.order_infantry(player, building_id, object, false, batch);
                }
                let job = ProductionJob {
                    kind: match kind {
                        EntityKind::Villager => JobKind::Villager,
                        EntityKind::Priest => JobKind::Priest,
                        EntityKind::Prophet => JobKind::Prophet,
                        _ => JobKind::Soldier,
                    },
                    troop: None,
                    ticks_left: self.training_ticks(kind),
                };
                self.enqueue_units(player, building_id, job, kind.cost(), batch)
            }
            Command::Infantry {
                building_id,
                object,
                upgrade,
                batch,
            } => self.order_infantry(player, building_id, object, upgrade, batch),
            Command::Research { building_id, tech } => {
                self.order_research(player, building_id, tech)
            }
            Command::LaunchTransfer {
                passenger_ids,
                from_body,
                to_body,
                landing_up,
                landing_forward,
            } => {
                let p = &self.players[usize::from(player)];
                if p.epoch < 15 || !p.space_flight {
                    return Err(CommandError::SpaceFlightRequired);
                }
                if from_body == to_body {
                    return Err(CommandError::WrongBody);
                }
                let origin = self.body(from_body).ok_or(CommandError::UnknownBody)?;
                let dest = self.body(to_body).ok_or(CommandError::UnknownBody)?;
                let landing_pose = dest
                    .pose(landing_up, landing_forward)
                    .ok_or(CommandError::InvalidTarget)?;
                if !self.is_dry_site(to_body, landing_pose.up(), 1.5) {
                    return Err(CommandError::NotDryLand);
                }
                if passenger_ids.is_empty() || passenger_ids.len() > MAX_PASSENGERS {
                    return Err(CommandError::InvalidPassengers);
                }
                // Check for duplicate passenger IDs.
                for i in 0..passenger_ids.len() {
                    if passenger_ids[i + 1..].contains(&passenger_ids[i]) {
                        return Err(CommandError::InvalidPassengers);
                    }
                }
                let launchpads = self.launchpads(player, origin);
                if launchpads.is_empty() {
                    return Err(CommandError::LaunchpadRequired);
                }
                let mut sites = BTreeSet::new();
                for &pid in &passenger_ids {
                    let Some(u) = self.entities.iter().find(|e| e.id == pid && e.hp > 0) else {
                        return Err(CommandError::UnknownEntity);
                    };
                    if u.owner != Some(player) {
                        return Err(CommandError::NotOwned);
                    }
                    // The sick stay on the ground until they recover.
                    if !u.kind.is_mobile() || u.affliction.is_some() {
                        return Err(CommandError::InvalidPassengers);
                    }
                    if u.body_id != from_body {
                        return Err(CommandError::WrongBody);
                    }
                    let Some(upose) = u.pose(origin) else {
                        return Err(CommandError::WrongBody);
                    };
                    let site = Self::nearest_pad(&launchpads, upose)
                        .ok_or(CommandError::OutOfBoardingRange)?;
                    sites.insert(site);
                }
                if !self.players[usize::from(player)].stock.deduct(LAUNCH_COST) {
                    return Err(CommandError::InsufficientResources);
                }
                let mut passengers = Vec::with_capacity(passenger_ids.len());
                for &pid in &passenger_ids {
                    let pos = self.entities.iter().position(|e| e.id == pid).unwrap();
                    self.release_site(pos);
                    let mut passenger = self.entities.remove(pos);
                    passenger.waypoints.clear();
                    passenger.order = EntityOrder::Idle;
                    // A flight rests neither priests nor prophets.
                    if !matches!(passenger.kind, EntityKind::Priest | EntityKind::Prophet) {
                        passenger.cooldown = 0;
                    }
                    passengers.push(passenger);
                }
                let total_ticks = transit_ticks(from_body, to_body);
                let id = self.next_transfer_id;
                self.next_transfer_id += 1;
                self.launch_sites.insert(id, sites);
                self.transfers.push(Transfer {
                    id,
                    owner: player,
                    from_body,
                    to_body,
                    landing_up: landing_pose.up(),
                    landing_forward: landing_pose.forward(),
                    total_ticks,
                    ticks_left: total_ticks,
                    passengers,
                });
                Ok(())
            }
        }
    }

    pub fn step(&mut self) {
        self.step_with_hits(|_| {});
    }

    /// Observe the victim after each combat hit, including lethal damage,
    /// before removed entities leave the world. No attacker or hidden aim.
    pub fn step_with_hits(&mut self, mut hit: impl FnMut(&Entity)) {
        if self.victory != VictoryState::Ongoing {
            return;
        }
        self.tick += 1;
        if self.version == 1 {
            self.step_transfers_v1();
            self.step_production_v1();
        } else {
            self.land_transfers();
            self.finish_training();
        }
        self.step_ai();
        self.step_entities(&mut hit);
        if self.continuous_gather
            && self
                .entities
                .iter()
                .any(|e| e.hp <= 0 && e.kind.is_resource())
        {
            self.replace_depleted();
        }
        self.entities.retain(|e| e.hp > 0);
        self.preach();
        self.strike_calamities(&mut hit);
        self.heal_wounded();
        self.bless_people();
        self.update_victory();
        self.run_clocks();
    }

    fn step_transfers_v1(&mut self) {
        let mut arrived = Vec::new();
        for i in (0..self.transfers.len()).rev() {
            if self.transfers[i].ticks_left > 0 {
                self.transfers[i].ticks_left -= 1;
            }
            if self.transfers[i].ticks_left == 0 {
                self.launch_sites.remove(&self.transfers[i].id);
                arrived.push(self.transfers.remove(i));
            }
        }
        arrived.reverse();
        for tr in arrived {
            let Some(dest) = self.body(tr.to_body) else {
                continue;
            };
            let Some(surface) = self.surface(tr.to_body) else {
                continue;
            };
            let Some(centre) = dest.pose(tr.landing_up, tr.landing_forward) else {
                continue;
            };
            for (slot, mut unit) in tr.passengers.into_iter().enumerate() {
                let pose = if slot == 0 {
                    centre
                } else {
                    let angle = (slot as f64) * std::f64::consts::TAU / 8.0;
                    let candidate =
                        settlement::offset(centre, 1.4 * libm::cos(angle), 1.4 * libm::sin(angle));
                    if surface.height(candidate.up()).is_some_and(|h| h > 0.0) {
                        candidate
                    } else {
                        centre
                    }
                };
                unit.body_id = tr.to_body;
                unit.up = pose.up();
                unit.forward = pose.forward();
                unit.order = EntityOrder::Idle;
                self.entities.push(unit);
            }
        }
    }

    fn step_production_v1(&mut self) {
        let mut spawned = Vec::new();
        let bodies = self.bodies.clone();
        let (seed, landscape) = (self.seed, self.landscape);
        for entity in &mut self.entities {
            if entity.hp <= 0 || entity.queue.is_empty() {
                continue;
            }
            let Some(owner) = entity.owner else {
                continue;
            };
            if entity.queue[0].ticks_left > 0 {
                entity.queue[0].ticks_left -= 1;
            }
            if entity.queue[0].ticks_left == 0 {
                let job = entity.queue.remove(0);
                if let Some(body) = bodies
                    .iter()
                    .find(|b| b.id == entity.body_id)
                    .and_then(|b| b.body())
                    && let Some(centre) = entity.pose(body)
                {
                    let surface = Surface::with_landscape(body, seed, landscape);
                    let exit = settlement::offset(centre, 0.0, -(entity.kind.footprint() + 1.2));
                    let pose = if surface.height(exit.up()).is_some_and(|h| h > 0.0) {
                        exit
                    } else {
                        centre
                    };
                    if let Some(kind) = job.kind.unit() {
                        spawned.push((owner, kind, pose, entity.order));
                    }
                }
            }
        }
        for (owner, kind, pose, order) in spawned {
            self.spawn_recruit(owner, kind, pose, order, kind.footprint());
        }
    }

    fn step_ai(&mut self) {
        if !self.tick.is_multiple_of(5) {
            return;
        }
        let ai_players: Vec<(u8, u8)> = self
            .players
            .iter()
            .filter(|p| p.ai && !p.resigned)
            .map(|p| (p.seat, p.team))
            .collect();
        for (seat, team) in ai_players {
            if self.version >= 5 {
                self.manage_home(seat);
            }
            if self.expedition_ai && self.players[seat as usize].space_flight {
                self.settle_remote(seat);
            }
            // New towns recruit workers. Each garrison needs its own barracks.
            if self.shared_sites && self.players[seat as usize].space_flight {
                self.fortify_colonies(seat);
            }
            if self.arsenal() {
                self.drill_squads(seat);
                self.study(seat);
                self.guide_priests(seat);
                self.guide_prophet(seat);
            }
            // Count each army once, including recruits already paid for. A
            // late-age camp may have dozens of barracks on the same planet.
            let mut defenders = BTreeMap::<u32, usize>::new();
            let mut sites = Vec::new();
            for entity in self
                .entities
                .iter()
                .filter(|e| e.owner == Some(seat) && e.hp > 0)
            {
                // Archers and riders have squads of their own.
                let squad = self.arsenal()
                    && (matches!(
                        entity.kind,
                        EntityKind::Archery | EntityKind::Stable | EntityKind::Workshop
                    ) || entity
                        .troop
                        .is_some_and(|id| troop_home(id) != EntityKind::Barracks));
                if squad {
                    continue;
                }
                if entity.kind == EntityKind::Soldier {
                    *defenders.entry(entity.body_id).or_default() += 1;
                } else if self.can_train(entity.kind, EntityKind::Soldier) {
                    if entity.queue.is_empty() {
                        sites.push((entity.id, entity.body_id));
                    } else if self.shared_sites {
                        *defenders.entry(entity.body_id).or_default() += entity
                            .queue
                            .iter()
                            .filter(|job| job.kind == JobKind::Soldier)
                            .count();
                    }
                }
            }
            for (building_id, body_id) in sites {
                let count = defenders.entry(body_id).or_default();
                // Keep the next age affordable and defend first. A single
                // promotion also equips veterans stationed on other bodies.
                if *count >= 4 && body_id == 0 && self.players[seat as usize].infantry.is_some() {
                    let mut spare = self.players[seat as usize].stock;
                    if let Some(age) = self.advancement(seat)
                        && age.remaining.is_none()
                        && !spare.deduct(age.price)
                    {
                        continue;
                    }
                    if let Some(offer) =
                        self.players[seat as usize].offers().into_iter().find(|o| {
                            o.upgrade
                                && troop_home(o.object) == EntityKind::Barracks
                                && spare.can_afford(o.cost)
                                && !self.upgrade_pending(seat, o.object)
                        })
                    {
                        let _ = self.order_infantry(seat, building_id, offer.object, true, false);
                    }
                }
                if *count < 4
                    && self
                        .command(
                            seat,
                            Command::Train {
                                building_id,
                                kind: EntityKind::Soldier,
                            },
                        )
                        .is_ok()
                    && self.shared_sites
                {
                    *count += 1;
                }
            }
            // 2. Engage nearest visible enemy on the SAME celestial body.
            let idle_soldiers: Vec<(u32, u32)> = self
                .entities
                .iter()
                .filter(|e| {
                    e.owner == Some(seat)
                        && e.kind == EntityKind::Soldier
                        && e.hp > 0
                        && matches!(e.order, EntityOrder::Idle)
                })
                .map(|e| (e.id, e.body_id))
                .collect();
            for (soldier_id, body_id) in idle_soldiers {
                let Some(body) = self.body(body_id) else {
                    continue;
                };
                let Some(spose) = self.entity(soldier_id).and_then(|e| e.pose(body)) else {
                    continue;
                };
                let visible = self.visible_entities(seat, body_id);
                let mut best: Option<(f64, u32)> = None;
                for tid in visible {
                    let Some(target) = self.entity(tid) else {
                        continue;
                    };
                    if target.body_id != body_id || target.hp <= 0 {
                        continue;
                    }
                    let Some(t_owner) = target.owner else {
                        continue;
                    };
                    if self.players[usize::from(t_owner)].team == team
                        || self.arsenal()
                            && self
                                .entity(soldier_id)
                                .is_some_and(|e| !self.can_harm(e, target))
                    {
                        continue;
                    }
                    if let Some(d) = target.pose(body).and_then(|tp| spose.distance(tp))
                        && d <= 36.0
                        && best.is_none_or(|(bd, bid)| d < bd || (d == bd && tid < bid))
                    {
                        best = Some((d, tid));
                    }
                }
                if let Some((_, target_id)) = best {
                    let _ = self.command(
                        seat,
                        Command::Attack {
                            unit_id: soldier_id,
                            target_id,
                        },
                    );
                }
            }
        }
    }

    fn step_entities(&mut self, mut hit: impl FnMut(&Entity)) {
        let morale = self.morale_levels();
        let mut damage_events: Vec<(u32, i32)> = Vec::new();
        let mut new_buildings = Vec::new();
        let ids: Vec<u32> = self.entities.iter().map(|e| e.id).collect();

        for id in ids {
            let Some(idx) = self.entities.iter().position(|e| e.id == id && e.hp > 0) else {
                continue;
            };
            if self.entities[idx].cooldown > 0 {
                self.entities[idx].cooldown -= 1;
            }
            let body_id = self.entities[idx].body_id;
            let Some(body) = self.body(body_id) else {
                continue;
            };
            let Some(surface) = self.surface(body_id) else {
                continue;
            };
            let order = self.entities[idx].order;
            match order {
                EntityOrder::Idle
                | EntityOrder::Rally { .. }
                | EntityOrder::Convert { .. }
                | EntityOrder::Invoke { .. } => {}
                EntityOrder::MoveTo { target_up } => {
                    self.follow_route(idx, body, surface, target_up, 0.);
                }
                EntityOrder::Gather {
                    resource_id,
                    effort,
                } => {
                    let Some(r_idx) = self
                        .entities
                        .iter()
                        .position(|e| e.id == resource_id && e.hp > 0 && e.body_id == body_id)
                    else {
                        // Coordinate all affected workers before removing the old site.
                        if self.continuous_gather
                            && self.entity(resource_id).is_some_and(|e| {
                                e.hp <= 0 && e.kind.is_resource() && e.body_id == body_id
                            })
                        {
                            continue;
                        }
                        // Another worker may take the last portion while we still carry a partial load.
                        if (self.version >= 3 || self.continuous_gather)
                            && self.entities[idx].carry > 0
                        {
                            self.return_or_wait(idx);
                        } else {
                            self.stop_order(idx);
                        }
                        continue;
                    };
                    let farm = self.entities[r_idx].kind == EntityKind::Farm;
                    if farm && !self.active_field(&self.entities[r_idx], self.entities[idx].owner) {
                        if self.entities[idx].carry > 0 {
                            self.return_or_wait(idx)
                        } else {
                            self.stop_order(idx)
                        }
                        continue;
                    }
                    let reach = self.entities[r_idx].kind.gather_range();
                    let res_up = self.entities[r_idx].up;
                    let is_wood = self.entities[r_idx].kind == EntityKind::Tree;
                    let dist = self
                        .surface_distance(id, resource_id)
                        .unwrap_or(f64::INFINITY);
                    if dist > reach || !self.entities[idx].waypoints.is_empty() {
                        self.follow_route(idx, body, surface, res_up, reach);
                    } else {
                        let mut amount = if self.shared_economy {
                            let load = self.entities[idx].carry;
                            let progress = crate::harvest::gather(
                                f64::from(effort.unwrap_or_default()),
                                load,
                                f64::from(self.entities[r_idx].hp),
                                crate::globe::system::gather_cost(
                                    self.players
                                        [usize::from(self.entities[idx].owner.unwrap_or(0))]
                                    .economy
                                    .as_deref(),
                                    self.entities[r_idx].kind,
                                    self.revised_tempo,
                                ),
                                farm,
                                false,
                            );
                            self.entities[idx].order = EntityOrder::Gather {
                                resource_id,
                                effort: (progress.effort > 0.).then_some(progress.effort as u32),
                            };
                            if progress.load == load {
                                continue;
                            }
                            progress.load - load
                        } else {
                            2.min(self.entities[r_idx].hp as u32)
                        };
                        if self.version >= 3 || self.continuous_gather {
                            amount = amount.min(CARRY_CAP - self.entities[idx].carry);
                            self.entities[idx].cargo =
                                Some((self.entities[r_idx].kind, resource_id));
                        }
                        if !farm {
                            self.entities[r_idx].hp -= amount as i32;
                        }
                        self.entities[idx].carry =
                            (self.entities[idx].carry + amount).min(CARRY_CAP);
                        self.entities[idx].carry_wood = is_wood;
                        if self.entities[idx].carry >= CARRY_CAP || self.entities[r_idx].hp <= 0 {
                            self.return_or_wait(idx);
                        }
                    }
                }
                EntityOrder::ReturnResource { depot_id } => {
                    let Some(d_idx) = self.entities.iter().position(|e| {
                        e.id == depot_id
                            && e.hp > 0
                            && e.body_id == body_id
                            && (e.kind == EntityKind::TownCentre
                                || (e.kind == EntityKind::Granary
                                    && e.owner == self.entities[idx].owner
                                    && self.entities[idx]
                                        .cargo
                                        .is_some_and(|(k, _)| k == EntityKind::Farm)))
                    }) else {
                        if self.navigation >= Some(2) {
                            self.return_or_wait(idx);
                        } else {
                            self.stop_order(idx);
                        }
                        continue;
                    };
                    let reach = self.entities[d_idx].kind.deposit_range();
                    let depot_up = self.entities[d_idx].up;
                    let dist = self.surface_distance(id, depot_id).unwrap_or(f64::INFINITY);
                    if dist > reach || !self.entities[idx].waypoints.is_empty() {
                        self.follow_route(idx, body, surface, depot_up, reach);
                    } else {
                        if self.version >= 3 || self.continuous_gather {
                            self.deposit_cargo(idx);
                            continue;
                        }
                        let amount = self.entities[idx].carry;
                        if let Some(owner) = self.entities[idx].owner {
                            if self.entities[idx].carry_wood {
                                self.players[usize::from(owner)].stock.wood += amount;
                            } else {
                                self.players[usize::from(owner)].stock.iron += amount;
                            }
                        }
                        self.entities[idx].carry = 0;
                        self.entities[idx].order = EntityOrder::Idle;
                    }
                }
                EntityOrder::Attack { target_id, aim_up } => {
                    let Some(t_idx) = self
                        .entities
                        .iter()
                        .position(|e| e.id == target_id && e.hp > 0 && e.body_id == body_id)
                    else {
                        self.stop_order(idx);
                        continue;
                    };
                    let target_up = self.entities[t_idx].up;
                    let range =
                        self.entities[idx].attack_range() + self.entities[t_idx].kind.footprint();
                    let dist = self
                        .surface_distance(id, target_id)
                        .unwrap_or(f64::INFINITY);
                    if let Some(aim) = aim_up {
                        if dist > range {
                            self.pursue(idx, t_idx, body, aim, range, dist);
                            continue;
                        }
                        self.entities[idx].waypoints.clear();
                        self.entities[idx].order = EntityOrder::Attack {
                            target_id,
                            aim_up: Some(target_up),
                        };
                    }
                    if dist > range {
                        if let Some(next_pose) =
                            self.walk_toward(idx, body, surface, target_up, range * 0.5)
                        {
                            self.entities[idx].up = next_pose.up();
                            self.entities[idx].forward = next_pose.forward();
                        } else {
                            self.entities[idx].order = EntityOrder::Idle;
                        }
                    } else if self.entities[idx].cooldown == 0 {
                        let e = &self.entities[idx];
                        let level = |id| morale.get(&id).copied().unwrap_or_default();
                        let points = self.strike_points(e, &self.entities[t_idx], level(target_id));
                        if points <= 0 && self.arsenal() {
                            self.stop_order(idx);
                            continue;
                        }
                        // The neighbours come first, as on the rectangular maps.
                        damage_events.extend(self.collateral(e, &self.entities[t_idx], level));
                        damage_events.push((target_id, points));
                        self.entities[idx].cooldown = self.entities[idx]
                            .weapon()
                            .map_or(4, |u| crate::ballistics::reload_ticks(u.interval));
                    }
                }
                EntityOrder::FoundBuilding {
                    granary,
                    kind,
                    target_up,
                    target_forward,
                    ticks_left,
                } => {
                    if granary.is_some_and(|id| self.entity(id).is_none_or(|e| e.hp <= 0)) {
                        self.stop_order(idx);
                        continue;
                    }
                    let Some(site_pose) = body.pose(target_up, target_forward) else {
                        self.entities[idx].order = EntityOrder::Idle;
                        continue;
                    };
                    let dist = self.entities[idx]
                        .pose(body)
                        .and_then(|p| p.distance(site_pose))
                        .unwrap_or(f64::INFINITY);
                    if dist > kind.footprint() + 1.5 || !self.entities[idx].waypoints.is_empty() {
                        self.follow_route(idx, body, surface, target_up, kind.footprint() + 1.5);
                    } else if ticks_left > 1
                        && !self.entities[idx]
                            .owner
                            .is_some_and(|s| self.players[s as usize].fast_build == Some(true))
                    {
                        self.entities[idx].order = EntityOrder::FoundBuilding {
                            granary,
                            kind,
                            target_up,
                            target_forward,
                            ticks_left: ticks_left - 1,
                        };
                    } else {
                        if let Some(owner) = self.entities[idx].owner {
                            new_buildings.push((owner, kind, site_pose, granary, idx));
                        }
                        self.entities[idx].order = EntityOrder::Idle;
                    }
                }
            }
        }

        for (target_id, dmg) in damage_events {
            if let Some(target) = self.entities.iter_mut().find(|e| e.id == target_id)
                && target.hp > 0
                && dmg > 0
            {
                target.hp = (target.hp - dmg).max(0);
                hit(target);
            }
        }
        for (owner, kind, pose, granary, idx) in new_buildings {
            let id = self.spawn(Some(owner), kind, pose);
            if let Some(store) = granary {
                self.entities.last_mut().unwrap().granary = Some(store);
                if self.entities[idx].hp > 0 {
                    let _ = self.gather_units(owner, &[self.entities[idx].id], id);
                }
            }
        }
    }

    fn walk_toward(
        &self,
        idx: usize,
        body: Body,
        surface: Surface,
        target_up: Vector,
        stop_margin: f64,
    ) -> Option<Pose> {
        let current = self.entities[idx].pose(body)?;
        let dest = body.pose(target_up, default_tangent(target_up))?;
        let dist = current.distance(dest)?;
        if dist <= stop_margin {
            return Some(current);
        }
        let (base, pace) = self.gait(&self.entities[idx]);
        let step_budget = crate::settings::foot_step(base, pace)
            .min(dist - stop_margin)
            .max(0.0);
        if step_budget <= 0.0 {
            return Some(current);
        }
        let axis = cross(current.up(), dest.up());
        let steered = match unit(axis) {
            Some(normal) => body.pose(current.up(), cross(normal, current.up()))?,
            None => current,
        };
        let travel =
            surface.walk_disc(steered, step_budget, self.entities[idx].kind.footprint())?;
        if travel.metres <= 1e-9 {
            return None;
        }
        Some(travel.pose)
    }

    fn update_victory(&mut self) {
        let alive = self.contenders();
        let active_teams = self
            .players
            .iter()
            .filter(|p| alive & (1 << p.seat) != 0)
            .fold(0u32, |teams, p| teams | 1 << p.team);
        self.victory = match active_teams.count_ones() {
            0 => VictoryState::Draw,
            1 => VictoryState::TeamWon(active_teams.trailing_zeros() as u8),
            _ => VictoryState::Ongoing,
        };
    }

    /// Simulation-only 64-bit FNV-1a checksum. Deliberately excludes `viewed_body`
    /// so tests can prove camera switches between planets never alter simulation state.
    pub fn sim_hash(&self) -> u64 {
        let mut h: u64 = 0xcbf29ce484222325;
        let mut mix_u64 = |v: u64| {
            for b in v.to_le_bytes() {
                h ^= u64::from(b);
                h = h.wrapping_mul(0x100000001b3);
            }
        };
        let f64_bits = |v: f64| {
            if v == 0.0 {
                0.0_f64.to_bits()
            } else {
                v.to_bits()
            }
        };
        mix_u64(u64::from(self.version));
        if let Some(mode) = self.morale_mode {
            mix_u64(0x484f5553);
            mix_u64(mode as u64);
        }
        if let Some(last) = self.end_epoch {
            mix_u64(0x454e4441);
            mix_u64(u64::from(last));
        }
        if let Some(limit) = self.world_limit {
            mix_u64(0x504f5055);
            mix_u64(u64::from(limit));
        }
        if self.revised_tempo {
            mix_u64(0x50414332);
        }
        if self.quick_walk {
            mix_u64(0x50414333);
        }
        if self.brisk_walk {
            mix_u64(0x57414c4b)
        }
        if self.continuous_gather {
            mix_u64(0x4841554c)
        }
        if self.limited_workplaces {
            mix_u64(0x4d494e45)
        }
        if self.shared_sites {
            mix_u64(0x53495445);
        }
        if self.shared_economy {
            mix_u64(0x45434f4e);
            if let Some(setup) = self.setup {
                mix_u64(u64::from(setup.deathmatch));
                mix_u64(f64_bits(setup.speed));
                if setup.extra_groves {
                    mix_u64(0x47524f5645);
                }
            }
        }
        if self.landscape > 0 {
            mix_u64(0x4c414e44);
            mix_u64(u64::from(self.landscape));
        }
        if !self.scenario.is_empty() {
            mix_u64(0x45444954);
            for &value in self.scenario.iter().flatten() {
                mix_u64(u64::from(value as u32))
            }
        }
        if self.expedition_ai {
            mix_u64(0x4d4f4f4e);
            if self.second_planet_ai {
                mix_u64(0x504c414e4554);
            }
        }
        if let Some(revision) = self.navigation {
            mix_u64(u64::from(revision));
        }
        // Preserve checks for legacy standard matches.
        if self.bodies[0].radius != 2048.0 {
            mix_u64(f64_bits(self.bodies[0].radius));
        }
        if let Some(wonders) = &self.wonders {
            mix_u64(0x574f4e44);
            mix_u64(wonders.rule.required.into());
            mix_u64(wonders.rule.seconds.into());
            for &(members, held) in &wonders.clocks {
                mix_u64(u64::from(members) << 32 | u64::from(held));
            }
        }
        mix_u64(u64::from(self.seed));
        mix_u64(self.tick);
        mix_u64(u64::from(self.next_entity_id));
        mix_u64(u64::from(self.next_transfer_id));
        mix_u64(match self.victory {
            VictoryState::Ongoing => 0,
            VictoryState::TeamWon(t) => 100 + u64::from(t),
            VictoryState::Draw => 2,
        });
        for p in &self.players {
            mix_u64(u64::from(p.seat));
            mix_u64(u64::from(p.team));
            mix_u64(u64::from(p.ai));
            if let Some(fast) = p.fast_build {
                mix_u64(0x6070 + u64::from(fast));
            }
            mix_u64(u64::from(p.epoch));
            if p.arsenal {
                mix_u64(0x41525345);
            }
            if p.medicine {
                mix_u64(0x4d454449);
            }
            if p.workshop {
                mix_u64(0x53494547);
            }
            if p.university {
                mix_u64(0x554e4956);
            }
            if p.clergy {
                mix_u64(0x434c4552);
            }
            if p.prophets {
                mix_u64(0x50524f50);
            }
            if let Some(list) = &p.infantry {
                mix_u64(0x494e4641);
                mix_u64(list.len() as u64);
                for id in list {
                    mix_u64((*id).into())
                }
            }
            if let Some(list) = &p.economy {
                mix_u64(0x464f5253);
                mix_u64(list.len() as u64);
                for id in list {
                    mix_u64(u64::from(*id));
                }
            }
            if let Some(first) = p.start_epoch {
                mix_u64(u64::from(first));
            }
            mix_u64(u64::from(p.space_flight));
            mix_u64(u64::from(p.resigned));
            mix_u64(u64::from(p.stock.food));
            mix_u64(u64::from(p.stock.wood));
            mix_u64(u64::from(p.stock.stone));
            mix_u64(u64::from(p.stock.gold));
            mix_u64(u64::from(p.stock.iron));
        }
        mix_u64(self.entities.len() as u64);
        for e in &self.entities {
            mix_u64(u64::from(e.id));
            mix_u64(e.owner.map_or(255, u64::from));
            mix_u64(e.kind as u64);
            if let Some(store) = e.store_link() {
                mix_u64(0x4641524d);
                mix_u64(store.into());
            }
            if let Some(id) = e.troop {
                mix_u64(id.into());
            }
            mix_u64(u64::from(e.body_id));
            mix_u64(e.hp as u64);
            mix_u64(u64::from(e.cooldown));
            mix_u64(u64::from(e.carry));
            if let EntityOrder::Gather {
                effort: Some(effort),
                ..
            } = e.order
            {
                mix_u64(u64::from(effort));
            }
            if let Some((kind, id)) = e.cargo {
                mix_u64(kind as u64);
                mix_u64(u64::from(id));
            }
            if let Some(power) = e.power {
                mix_u64(0x504f_5745 << 32 | u64::from(power));
            }
            if let Some(a) = e.affliction {
                mix_u64(0x49_4c4c << 32 | u64::from(a.spell.index()) << 16 | u64::from(a.left));
            }
            if let Some(left) = e.burning {
                mix_u64(0x4649_5245 << 32 | u64::from(left));
            }
            if let EntityOrder::Invoke {
                spell,
                target_id,
                target_up,
                ticks_left,
            } = e.order
            {
                mix_u64(0x494e_564f << 32 | u64::from(spell.index()) << 16 | u64::from(ticks_left));
                mix_u64(target_id.map_or(0, u64::from));
                for c in target_up {
                    mix_u64(f64_bits(c));
                }
            }
            if let EntityOrder::Convert {
                target_id,
                ticks_left,
            } = e.order
            {
                mix_u64(0x434f4e56);
                mix_u64(u64::from(target_id) << 32 | u64::from(ticks_left));
            }
            if let EntityOrder::Rally { target_up } = e.order {
                mix_u64(0x52414c4c59);
                for c in target_up {
                    mix_u64(f64_bits(c));
                }
            }
            if let EntityOrder::Attack {
                target_id,
                aim_up: Some(aim),
            } = e.order
            {
                mix_u64(0x41545441434b);
                mix_u64(u64::from(target_id));
                for c in aim {
                    mix_u64(f64_bits(c));
                }
            }
            if self.navigation.is_some()
                && let EntityOrder::MoveTo { target_up } = e.order
            {
                mix_u64(e.waypoints.len() as u64);
                for &c in target_up.iter().chain(e.waypoints.iter().flatten()) {
                    mix_u64(f64_bits(c));
                }
            }
            if self.navigation >= Some(2)
                && !e.waypoints.is_empty()
                && !matches!(e.order, EntityOrder::MoveTo { .. })
            {
                mix_u64(e.waypoints.len() as u64);
                for &c in e.waypoints.iter().flatten() {
                    mix_u64(f64_bits(c));
                }
            }
            mix_u64(e.queue.len() as u64);
            for job in &e.queue {
                mix_u64(job.kind as u64);
                if let Some(id) = job.troop {
                    mix_u64(id.into());
                }
                mix_u64(u64::from(job.ticks_left));
            }
            for &c in e.up.iter().chain(e.forward.iter()) {
                mix_u64(f64_bits(c));
            }
        }
        for field in &self.calamities {
            mix_u64(
                0x4341_4c41 << 32 | u64::from(field.spell.index()) << 8 | u64::from(field.owner),
            );
            mix_u64(u64::from(field.body_id) << 32 | u64::from(field.left));
            mix_u64(field.next);
            for c in field.up {
                mix_u64(f64_bits(c));
            }
        }
        mix_u64(self.transfers.len() as u64);
        for t in &self.transfers {
            mix_u64(u64::from(t.id));
            mix_u64(u64::from(t.owner));
            mix_u64(u64::from(t.from_body));
            mix_u64(u64::from(t.to_body));
            mix_u64(u64::from(t.ticks_left));
            mix_u64(t.passengers.len() as u64);
            for e in &t.passengers {
                if let Some(id) = e.troop {
                    mix_u64(id.into());
                    mix_u64(e.hp as u64);
                }
            }
            for &c in t.landing_up.iter().chain(t.landing_forward.iter()) {
                mix_u64(f64_bits(c));
            }
        }
        h
    }
}

pub fn replay(
    initial: SystemSnapshot,
    orders: &[RecordedCommand],
    target_tick: u64,
) -> Option<System> {
    replay_observed(initial, orders, target_tick, |_| {})
}

/// Observe the initial state and each completed tick during the normal replay
/// validation pass. Callers must discard derived data if validation fails.
pub fn replay_observed(
    initial: SystemSnapshot,
    orders: &[RecordedCommand],
    target_tick: u64,
    mut observe: impl FnMut(&System),
) -> Option<System> {
    if target_tick < initial.tick
        || orders
            .first()
            .is_some_and(|entry| entry.tick < initial.tick)
        || orders.windows(2).any(|pair| pair[0].tick > pair[1].tick)
    {
        return None;
    }
    let mut sim = System::restore(initial)?;
    let mut cursor = 0usize;
    loop {
        observe(&sim);
        while cursor < orders.len() && orders[cursor].tick == sim.tick() {
            let entry = &orders[cursor];
            sim.command(entry.player, entry.command.clone()).ok()?;
            cursor += 1;
        }
        // A resignation can end the match at the requested tick. Beyond
        // that point step() freezes the clock, so a later tick is invalid.
        if sim.tick() == target_tick {
            return Some(sim);
        }
        if sim.victory() != VictoryState::Ongoing {
            return None;
        }
        sim.step();
    }
}

/// Deterministic end-to-end multi-body audit shared between native Rust and WASM.
/// Returns 12 u32 words:
/// `[0..2]` mid-transfer hash (lo, hi)
/// `[2..4]` restored post-landing hash (lo, hi)
/// `[4..6]` colonized 3-body hash (lo, hi)
/// `[6..8]` final victory replay hash (lo, hi)
/// `[8]` bodies colonized by player 0 (expected 3)
/// `[9]` home units trained while viewing Moon/Planet 2 (expected >= 1)
/// `[10]` victory code (100 = Team 0 won)
/// `[11]` parity flags bitmask (expected 0b11111 = 31)
pub fn run_audit(seed: u32) -> Option<[u32; 12]> {
    let mut sim = System::standard(seed, 2, 0b10, 15)?;
    let initial = sim.snapshot();
    let mut log: Vec<RecordedCommand> = Vec::new();
    let mut issue = |sim: &mut System, player: u8, cmd: Command| -> Result<(), CommandError> {
        let tick = sim.tick();
        sim.command(player, cmd.clone())?;
        log.push(RecordedCommand {
            tick,
            player,
            command: cmd,
        });
        Ok(())
    };

    // Flag 0: cross-body isolation (wrong-body move/attack rejected).
    let p0_villager = sim
        .entities()
        .iter()
        .find(|e| e.owner == Some(0) && e.kind == EntityKind::Villager)
        .map(|e| e.id)?;
    let p0_soldier = sim
        .entities()
        .iter()
        .find(|e| e.owner == Some(0) && e.kind == EntityKind::Soldier)
        .map(|e| e.id)?;
    let p0_town = sim
        .entities()
        .iter()
        .find(|e| e.owner == Some(0) && e.kind == EntityKind::TownCentre)
        .map(|e| e.id)?;
    let moon_site = sim.dry_landing_pose(1, 0)?;
    let second_site = sim.dry_landing_pose(2, 0)?;
    let flag0 = matches!(
        sim.command(
            0,
            Command::Move {
                unit_id: p0_villager,
                body_id: 1,
                target_up: moon_site.up(),
            }
        ),
        Err(CommandError::WrongBody)
    );

    // Build a Launchpad near Home TownCentre.
    let home = sim.body(0)?;
    let home_town_pose = sim.entity(p0_town)?.pose(home)?;
    let pad_pose = [
        (0.0, -9.5),
        (9.5, 0.0),
        (-9.5, 0.0),
        (0.0, 9.5),
        (7.5, -7.5),
        (-7.5, -7.5),
    ]
    .into_iter()
    .map(|(dx, dz)| settlement::offset(home_town_pose, dx, dz))
    .find(|p| {
        sim.is_dry_site(0, p.up(), EntityKind::Launchpad.footprint())
            && sim.site_clear_on_body(0, p.up(), EntityKind::Launchpad.footprint())
    })?;
    issue(
        &mut sim,
        0,
        Command::FoundBuilding {
            builder_id: p0_villager,
            kind: EntityKind::Launchpad,
            body_id: 0,
            target_up: pad_pose.up(),
            target_forward: pad_pose.forward(),
        },
    )
    .ok()?;
    for _ in 0..40 {
        sim.step();
    }
    let home_pad = sim
        .entities()
        .iter()
        .find(|e| e.owner == Some(0) && e.kind == EntityKind::Launchpad && e.body_id == 0)?
        .id;

    // Move soldier close to pad, train another villager on Home, switch camera to Moon!
    let pad_up = sim.entity(home_pad)?.up;
    issue(
        &mut sim,
        0,
        Command::Move {
            unit_id: p0_soldier,
            body_id: 0,
            target_up: pad_up,
        },
    )
    .ok()?;
    for _ in 0..35 {
        sim.step();
    }
    let home_before = sim
        .entities()
        .iter()
        .filter(|e| e.owner == Some(0) && e.body_id == 0 && e.kind == EntityKind::Villager)
        .count();
    issue(
        &mut sim,
        0,
        Command::Train {
            building_id: p0_town,
            kind: EntityKind::Villager,
        },
    )
    .ok()?;
    issue(&mut sim, 0, Command::SetCamera { body_id: 1 }).ok()?;
    issue(
        &mut sim,
        0,
        Command::LaunchTransfer {
            passenger_ids: vec![p0_villager, p0_soldier],
            from_body: 0,
            to_body: 1,
            landing_up: moon_site.up(),
            landing_forward: moon_site.forward(),
        },
    )
    .ok()?;

    // Advance half-way through transit to the Moon and snapshot mid-transfer!
    for _ in 0..12 {
        sim.step();
    }
    let mid_hash = sim.sim_hash();
    let flag1 = sim.transfers().len() == 1 && sim.transfers()[0].ticks_left == 13;
    let saved_json = sim.to_json().ok()?;
    let mut restored = System::from_json(&saved_json)?;
    let flag2 = restored.sim_hash() == mid_hash && restored.players()[0].viewed_body == 1;

    // Finish transit on restored instance while Home keeps producing in the background.
    for _ in 12..EntityKind::Villager.build_ticks() {
        restored.step();
    }
    let post_land_hash = restored.sim_hash();
    let home_after = restored
        .entities()
        .iter()
        .filter(|e| e.owner == Some(0) && e.body_id == 0 && e.kind == EntityKind::Villager)
        .count();
    // p0_villager departed (-1), trained villager spawned (+1), so home_after == home_before.
    let trained_away = u32::from(home_after == home_before);

    // Colonize the Moon (TownCentre) and launch a second explorer from Home to Planet 2!
    let moon_builder = restored
        .entities()
        .iter()
        .find(|e| e.owner == Some(0) && e.body_id == 1 && e.kind == EntityKind::Villager)?
        .id;
    let moon = restored.body(1)?;
    let moon_tc_pose = settlement::offset(moon_site, 5.5, 0.0);
    let moon_tc_pose = if restored.is_dry_site(1, moon_tc_pose.up(), 4.0)
        && restored.site_clear_on_body(1, moon_tc_pose.up(), 4.0)
    {
        moon_tc_pose
    } else {
        moon_site
    };
    issue(
        &mut restored,
        0,
        Command::FoundBuilding {
            builder_id: moon_builder,
            kind: EntityKind::TownCentre,
            body_id: 1,
            target_up: moon_tc_pose.up(),
            target_forward: moon_tc_pose.forward(),
        },
    )
    .ok()?;
    let home_explorer = restored
        .entities()
        .iter()
        .find(|e| e.owner == Some(0) && e.body_id == 0 && e.kind == EntityKind::Villager)?
        .id;
    issue(
        &mut restored,
        0,
        Command::Move {
            unit_id: home_explorer,
            body_id: 0,
            target_up: pad_up,
        },
    )
    .ok()?;
    for _ in 0..35 {
        restored.step();
    }
    issue(&mut restored, 0, Command::SetCamera { body_id: 2 }).ok()?;
    issue(
        &mut restored,
        0,
        Command::LaunchTransfer {
            passenger_ids: vec![home_explorer],
            from_body: 0,
            to_body: 2,
            landing_up: second_site.up(),
            landing_forward: second_site.forward(),
        },
    )
    .ok()?;
    for _ in 0..65 {
        restored.step();
    }
    let colonized_hash = restored.sim_hash();
    let bodies_colonized = (0..3)
        .filter(|&b| {
            restored
                .entities()
                .iter()
                .any(|e| e.owner == Some(0) && e.body_id == b && e.hp > 0)
        })
        .count() as u32;
    let flag3 = bodies_colonized == 3
        && moon.id() == 1
        && restored.visible_entities(0, 1).contains(&moon_builder);

    // Opponent resigns -> Team 0 wins across all three bodies; replay from tick 0 matches bit-for-bit!
    issue(&mut restored, 1, Command::Resign).ok()?;
    let final_hash = restored.sim_hash();
    let replayed = replay(initial, &log, restored.tick())?;
    let flag4 = replayed.sim_hash() == final_hash && restored.victory() == VictoryState::TeamWon(0);

    let flags = u32::from(flag0)
        | (u32::from(flag1) << 1)
        | (u32::from(flag2) << 2)
        | (u32::from(flag3) << 3)
        | (u32::from(flag4) << 4);
    let victory_code = match restored.victory() {
        VictoryState::Ongoing => 0,
        VictoryState::TeamWon(t) => 100 + u32::from(t),
        VictoryState::Draw => 2,
    };

    Some([
        mid_hash as u32,
        (mid_hash >> 32) as u32,
        post_land_hash as u32,
        (post_land_hash >> 32) as u32,
        colonized_hash as u32,
        (colonized_hash >> 32) as u32,
        final_hash as u32,
        (final_hash >> 32) as u32,
        bodies_colonized,
        trained_away,
        victory_code,
        flags,
    ])
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::Cell;
    thread_local! {
        static AUDIT: Cell<[u32; 12]> = const { Cell::new([0; 12]) };
    }

    // SAFETY: Unique kernel export. Returns a borrowed 12-u32 buffer until the
    // next call, or null if the seed cannot generate all three bodies.
    #[unsafe(no_mangle)]
    pub extern "C" fn multi_body_audit(seed: u32) -> *const u32 {
        let Some(words) = run_audit(seed) else {
            return std::ptr::null();
        };
        AUDIT.with(|buf| {
            buf.set(words);
            buf.as_ptr().cast()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn multi_body_transit_ticks(from_body: u32, to_body: u32) -> u32 {
        transit_ticks(from_body, to_body)
    }
}
