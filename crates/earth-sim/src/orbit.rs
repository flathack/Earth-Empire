//! Art of Conquest (Epoch XV, Space & Civilization Powers) rules in earth-sim.
//! Revision 3. Expansion rules are isolated from the base EE profile; switching
//! back to EE clears all civilization powers, buffs, and expansion state.
//! Numerical values are provisional scenario values pending Gold Edition measurements.
pub mod powers;
pub mod space;

use crate::abilities::ward_covers;
use crate::damage::Hit;
use crate::navigation::Point;
use powers::Power;
use space::{Board, Domain, SPACE_DOCK_RADIUS, dist_sq, finite, near};

pub const VERSION: u32 = 3;
pub const CARRIER_CAPACITY: usize = 6;
pub const TRANSPORT_CAPACITY: usize = 6;
pub const BASE_SPACE_DOCK_RADIUS: f64 = 8.0;
pub const UPGRADED_SPACE_DOCK_RADIUS: f64 = 11.0;
pub const BASE_SPACE_DOCK_RATE: u32 = 4;
pub const UPGRADED_SPACE_DOCK_RATE: u32 = 8;
pub const SPACE_DOCK_REPAIR_EPOCH: u32 = 15;
pub const SPACE_DOCK_REPAIR_IRON: u32 = 250;
pub const SPACE_DOCK_REPAIR_GOLD: u32 = 250;
pub const SPACE_DOCK_REPAIR_TICKS: u32 = 50;
pub const ORBITAL_STATION_RADIUS: f64 = 24.0;
pub const ORBITAL_STATION_MORALE: u32 = 3;
pub const METEOR_COST: u32 = 80;
pub const METEOR_RADIUS: f64 = 9.0;
pub const METEOR_PULSES: u32 = 4;
pub const METEOR_DAMAGE: u32 = 25;
pub const METEOR_CAST_RANGE: f64 = 24.0;
pub const SPY_SATELLITE_SIGHT: f64 = 18.0;
pub const SPACE_TURRET_RANGE: f64 = 14.0;
pub const SPACE_TURRET_DAMAGE: u32 = 18;
pub const ANTI_MISSILE_RADIUS: f64 = 16.0;
pub const ANTI_AIR_RADIUS: f64 = 14.0;
pub const ROBOTIC_FARM_FOOD: u32 = 15;
pub const MANUAL_FARM_FOOD_PER_WORKER: u32 = 5;

pub type Id = usize;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Role {
    Town,
    Barracks,
    University,
    Hospital,
    Temple,
    Tower,
    Airfield,
    AntiAir,
    Farm,
    RoboticFarm,
    MissileBase,
    SpaceDock,
    SpaceTurret,
    AntiMissileBattery,
    OrbitalStation,
    Citizen,
    Infantry,
    Archer,
    Cavalry,
    Priest,
    Prophet,
    CyberNinja,
    SpySatellite,
    SpaceTransport,
    SpaceCorvette,
    SpaceCapital,
    SpaceCarrier,
    SpaceFighter,
}

impl Role {
    pub const fn building(self) -> bool {
        matches!(
            self,
            Self::Town
                | Self::Barracks
                | Self::University
                | Self::Hospital
                | Self::Temple
                | Self::Tower
                | Self::Airfield
                | Self::AntiAir
                | Self::Farm
                | Self::RoboticFarm
                | Self::MissileBase
                | Self::SpaceDock
                | Self::SpaceTurret
                | Self::AntiMissileBattery
                | Self::OrbitalStation
        )
    }

    pub const fn is_spacecraft(self) -> bool {
        matches!(
            self,
            Self::SpaceTransport
                | Self::SpaceCorvette
                | Self::SpaceCapital
                | Self::SpaceCarrier
                | Self::SpaceFighter
        )
    }

    pub const fn is_expansion_only(self) -> bool {
        matches!(
            self,
            Self::RoboticFarm
                | Self::MissileBase
                | Self::SpaceDock
                | Self::SpaceTurret
                | Self::AntiMissileBattery
                | Self::OrbitalStation
                | Self::CyberNinja
                | Self::SpySatellite
                | Self::SpaceTransport
                | Self::SpaceCorvette
                | Self::SpaceCapital
                | Self::SpaceCarrier
                | Self::SpaceFighter
        )
    }

    pub const fn boardable(self) -> bool {
        matches!(
            self,
            Self::Citizen
                | Self::Infantry
                | Self::Archer
                | Self::Cavalry
                | Self::Priest
                | Self::Prophet
                | Self::CyberNinja
        )
    }

    pub const fn footprint(self) -> f64 {
        match self {
            Self::OrbitalStation => 3.0,
            Self::Town | Self::Airfield | Self::SpaceDock => SPACE_DOCK_RADIUS,
            Self::Tower | Self::AntiAir | Self::SpaceTurret | Self::AntiMissileBattery => 1.5,
            r if r.building() => 2.0,
            _ => 0.5,
        }
    }

    pub const fn min_epoch(self) -> u8 {
        match self {
            Self::SpaceDock
            | Self::SpaceTurret
            | Self::AntiMissileBattery
            | Self::OrbitalStation
            | Self::RoboticFarm
            | Self::SpaceTransport
            | Self::SpaceCorvette
            | Self::SpaceCapital
            | Self::SpaceCarrier
            | Self::SpaceFighter => 15,
            Self::SpySatellite | Self::CyberNinja => 13,
            Self::MissileBase => 12,
            Self::Airfield | Self::AntiAir => 10,
            Self::University | Self::Hospital | Self::Cavalry | Self::Farm => 3,
            Self::Archer => 2,
            _ => 1,
        }
    }

    pub const fn base_sight(self) -> f64 {
        match self {
            Self::SpySatellite => SPY_SATELLITE_SIGHT,
            Self::SpaceDock | Self::OrbitalStation | Self::SpaceTurret => 14.0,
            Self::Town => 12.0,
            Self::Cavalry => 9.0,
            _ => 10.0,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Resource {
    Food,
    Wood,
    Stone,
    Gold,
    Iron,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Stock {
    pub food: u32,
    pub wood: u32,
    pub stone: u32,
    pub gold: u32,
    pub iron: u32,
}

impl Stock {
    pub const fn initial() -> Self {
        Self {
            food: 2000,
            wood: 2000,
            stone: 1000,
            gold: 2000,
            iron: 2000,
        }
    }

    pub fn get(&self, r: Resource) -> u32 {
        match r {
            Resource::Food => self.food,
            Resource::Wood => self.wood,
            Resource::Stone => self.stone,
            Resource::Gold => self.gold,
            Resource::Iron => self.iron,
        }
    }

    pub fn get_mut(&mut self, r: Resource) -> &mut u32 {
        match r {
            Resource::Food => &mut self.food,
            Resource::Wood => &mut self.wood,
            Resource::Stone => &mut self.stone,
            Resource::Gold => &mut self.gold,
            Resource::Iron => &mut self.iron,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Error {
    Profile,
    Epoch,
    Power,
    Missing,
    Role,
    Target,
    Busy,
    Range,
    Domain,
    Border,
    Blocked,
    Protected,
    Disabled,
    Full,
    Empty,
    Resources,
    NotIdle,
    Intercepted,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum PowerOrder {
    FlamingArrows {
        archer: Id,
        target: Id,
    },
    SpoilsOfWar {
        town: Id,
    },
    Adaptation {
        priest: Id,
        enemy_town: Id,
    },
    PriestTower {
        priest: Id,
        tower: Id,
        target: Id,
    },
    Insurance,
    Pathfinding {
        unit: Id,
    },
    JustInTime {
        barracks: Id,
    },
    Exploration {
        town: Id,
    },
    Camouflage {
        unit: Id,
    },
    Crusaders {
        cavalry: Id,
        target: Id,
    },
    MilitiaCall {
        citizen: Id,
    },
    Palisades {
        building: Id,
    },
    Paratroopers {
        airfield: Id,
        target: Point,
    },
    CyberNinja {
        ninja: Id,
        target_building: Id,
    },
    Emissaries {
        priest: Id,
        target: Id,
    },
    Metallurgy {
        town: Id,
        gold_to_iron: bool,
        amount: u32,
    },
    Fanaticism {
        unit: Id,
    },
    MissileBase {
        base: Id,
        target: Point,
    },
    Expansionism {
        citizen: Id,
        site: Point,
    },
    TownCloak {
        town: Id,
    },
    DeepMining,
    Conquistadors {
        cavalry: Id,
    },
    FreeMarket {
        town: Id,
        sell: Resource,
        buy: Resource,
        amount: u32,
    },
}

impl PowerOrder {
    pub const fn power(&self) -> Power {
        match self {
            Self::FlamingArrows { .. } => Power::FlamingArrows,
            Self::SpoilsOfWar { .. } => Power::SpoilsOfWar,
            Self::Adaptation { .. } => Power::Adaptation,
            Self::PriestTower { .. } => Power::PriestTower,
            Self::Insurance => Power::Insurance,
            Self::Pathfinding { .. } => Power::Pathfinding,
            Self::JustInTime { .. } => Power::JustInTime,
            Self::Exploration { .. } => Power::Exploration,
            Self::Camouflage { .. } => Power::Camouflage,
            Self::Crusaders { .. } => Power::Crusaders,
            Self::MilitiaCall { .. } => Power::MilitiaCall,
            Self::Palisades { .. } => Power::Palisades,
            Self::Paratroopers { .. } => Power::Paratroopers,
            Self::CyberNinja { .. } => Power::CyberNinja,
            Self::Emissaries { .. } => Power::Emissaries,
            Self::Metallurgy { .. } => Power::Metallurgy,
            Self::Fanaticism { .. } => Power::Fanaticism,
            Self::MissileBase { .. } => Power::MissileBase,
            Self::Expansionism { .. } => Power::Expansionism,
            Self::TownCloak { .. } => Power::TownCloak,
            Self::DeepMining => Power::DeepMining,
            Self::Conquistadors { .. } => Power::Conquistadors,
            Self::FreeMarket { .. } => Power::FreeMarket,
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct Unit {
    pub owner: usize,
    pub role: Role,
    pub point: Point,
    pub hp: u32,
    pub max_hp: u32,
    pub power: u32,
    pub workers: u32,
    pub idle_ticks: u32,
    pub aboard: Option<Id>,
    pub docked_in: Option<Id>,
    pub garrisoned_in: Option<Id>,
    pub garrison_until: u64,
    pub burning_until: u64,
    pub disabled_until: u64,
    pub pathfinding_until: u64,
    pub exploration_until: u64,
    pub camouflaged_until: u64,
    pub militia_until: u64,
    pub palisade_until: u64,
    pub fanatic_until: u64,
    pub town_cloak_until: u64,
    pub conquistador_until: u64,
    ready: u64,
}

#[derive(Debug, Clone, PartialEq)]
struct Channel {
    owner: usize,
    actor: Id,
    target: Id,
    power: Power,
    due: u64,
}

#[derive(Debug, Clone, Copy, PartialEq)]
struct RepairProject {
    hospital: Id,
    remaining: u32,
}

#[derive(Debug, Clone, PartialEq)]
struct DropFlight {
    owner: usize,
    target: Point,
    due: u64,
}

#[derive(Debug, Clone, PartialEq)]
struct MissileFlight {
    owner: usize,
    target: Point,
    due: u64,
}

#[derive(Debug, Clone, PartialEq)]
struct TownBuild {
    owner: usize,
    citizen: Id,
    site: Point,
    due: u64,
}

#[derive(Debug, Clone, PartialEq)]
struct MeteorField {
    owner: usize,
    center: Point,
    next: u64,
    pulses: u32,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Sector {
    tick: u64,
    expansion: bool,
    epoch: u8,
    capacity: u32,
    stocks: [Stock; 2],
    wards: [u8; 2],
    civ_power: [Option<Power>; 2],
    power_ready: [u64; 2],
    kills: [u32; 2],
    adaptation_until: [u64; 2],
    insurance_until: [u64; 2],
    deep_mining_until: [u64; 2],
    miners: [u32; 2],
    space_dock_repair_done: [bool; 2],
    repair_project: [Option<RepairProject>; 2],
    units: Vec<Unit>,
    channels: Vec<Channel>,
    drops: Vec<DropFlight>,
    missiles: Vec<MissileFlight>,
    town_builds: Vec<TownBuild>,
    meteors: Vec<MeteorField>,
    intercepted_drops: u32,
    intercepted_missiles: u32,
}

impl Sector {
    pub fn new(expansion: bool, epoch: u8, capacity: u32) -> Result<Self, Error> {
        let max_epoch = if expansion { 15 } else { 14 };
        if !(1..=max_epoch).contains(&epoch) {
            return Err(Error::Epoch);
        }
        Ok(Self {
            tick: 0,
            expansion,
            epoch,
            capacity,
            stocks: [Stock::initial(); 2],
            wards: [0; 2],
            civ_power: [None; 2],
            power_ready: [0; 2],
            kills: [0; 2],
            adaptation_until: [0; 2],
            insurance_until: [0; 2],
            deep_mining_until: [0; 2],
            miners: [0; 2],
            space_dock_repair_done: [false; 2],
            repair_project: [None; 2],
            units: Vec::new(),
            channels: Vec::new(),
            drops: Vec::new(),
            missiles: Vec::new(),
            town_builds: Vec::new(),
            meteors: Vec::new(),
            intercepted_drops: 0,
            intercepted_missiles: 0,
        })
    }

    pub fn tick(&self) -> u64 {
        self.tick
    }
    pub fn expansion(&self) -> bool {
        self.expansion
    }
    pub fn epoch(&self) -> u8 {
        self.epoch
    }
    pub fn stock(&self, owner: usize) -> Option<Stock> {
        self.stocks.get(owner).copied()
    }
    pub fn set_stock(&mut self, owner: usize, stock: Stock) -> Result<(), Error> {
        *self.stocks.get_mut(owner).ok_or(Error::Target)? = stock;
        Ok(())
    }
    pub fn civ_power(&self, owner: usize) -> Option<Power> {
        self.civ_power.get(owner).copied().flatten()
    }
    pub fn get(&self, id: Id) -> Option<&Unit> {
        self.units.get(id)
    }
    pub fn units(&self) -> &[Unit] {
        &self.units
    }
    pub fn intercepted_drops(&self) -> u32 {
        self.intercepted_drops
    }
    pub fn intercepted_missiles(&self) -> u32 {
        self.intercepted_missiles
    }
    pub fn space_dock_repair_unlocked(&self, owner: usize) -> bool {
        self.expansion
            && self
                .space_dock_repair_done
                .get(owner)
                .copied()
                .unwrap_or(false)
    }
    pub fn space_dock_repair_rate(&self, owner: usize) -> u32 {
        if self.space_dock_repair_unlocked(owner) {
            UPGRADED_SPACE_DOCK_RATE
        } else {
            BASE_SPACE_DOCK_RATE
        }
    }
    pub fn space_dock_repair_radius(&self, owner: usize) -> f64 {
        if self.space_dock_repair_unlocked(owner) {
            UPGRADED_SPACE_DOCK_RADIUS
        } else {
            BASE_SPACE_DOCK_RADIUS
        }
    }
    pub fn max_miners(&self, owner: usize) -> u32 {
        if self.expansion && owner < 2 && self.tick < self.deep_mining_until[owner] {
            7
        } else {
            6
        }
    }
    pub fn assign_miners(&mut self, owner: usize, count: u32) -> Result<(), Error> {
        if owner >= 2 {
            return Err(Error::Target);
        }
        if count > self.max_miners(owner) {
            return Err(Error::Full);
        }
        self.miners[owner] = count;
        Ok(())
    }
    pub fn miners(&self, owner: usize) -> u32 {
        self.miners.get(owner).copied().unwrap_or(0)
    }

    pub fn assign_civ(&mut self, owner: usize, preset: u32) -> Result<Power, Error> {
        if !self.expansion {
            return Err(Error::Profile);
        }
        if owner >= 2 {
            return Err(Error::Target);
        }
        let power = Power::for_preset(self.expansion, preset).ok_or(Error::Power)?;
        self.civ_power[owner] = Some(power);
        Ok(power)
    }

    /// Switching from AoC to EE strips every civilization power, active buff,
    /// expansion research, and in-flight power event so nothing leaks into EE.
    /// Refuse incompatible live actors before mutating anything, preserving cargo.
    pub fn switch_profile(&mut self, expansion: bool) -> Result<(), Error> {
        if !expansion
            && self
                .units
                .iter()
                .any(|u| u.hp > 0 && u.role.is_expansion_only())
        {
            return Err(Error::Profile);
        }
        self.expansion = expansion;
        if !expansion {
            self.epoch = self.epoch.min(14);
            self.civ_power = [None; 2];
            self.power_ready = [0; 2];
            self.kills = [0; 2];
            self.adaptation_until = [0; 2];
            self.insurance_until = [0; 2];
            self.deep_mining_until = [0; 2];
            self.miners = [self.miners[0].min(6), self.miners[1].min(6)];
            self.space_dock_repair_done = [false; 2];
            self.repair_project = [None; 2];
            self.channels.clear();
            self.drops.clear();
            self.missiles.clear();
            self.town_builds.clear();
            self.meteors.clear();
            for u in &mut self.units {
                u.garrisoned_in = None;
                u.garrison_until = 0;
                u.burning_until = 0;
                u.disabled_until = 0;
                u.pathfinding_until = 0;
                u.exploration_until = 0;
                u.camouflaged_until = 0;
                u.militia_until = 0;
                u.palisade_until = 0;
                u.fanatic_until = 0;
                u.town_cloak_until = 0;
                u.conquistador_until = 0;
            }
        }
        Ok(())
    }

    pub fn set_epoch(&mut self, epoch: u8) -> Result<(), Error> {
        let max_epoch = if self.expansion { 15 } else { 14 };
        if !(1..=max_epoch).contains(&epoch) {
            return Err(Error::Epoch);
        }
        self.epoch = epoch;
        Ok(())
    }

    pub fn set_ward_level(&mut self, owner: usize, level: u8) -> Result<(), Error> {
        if owner >= 2 || level > 5 {
            return Err(Error::Target);
        }
        self.wards[owner] = level;
        Ok(())
    }

    fn live(&self, id: Id) -> Result<&Unit, Error> {
        self.units
            .get(id)
            .filter(|u| u.hp > 0)
            .ok_or(Error::Missing)
    }

    // Contained units remain alive for damage, transport and ongoing effects.
    // They cannot independently start a new action.
    fn deployed(&self, id: Id) -> Result<&Unit, Error> {
        let u = self.live(id)?;
        if u.aboard.is_some() || u.docked_in.is_some() || u.garrisoned_in.is_some() {
            return Err(Error::Target);
        }
        Ok(u)
    }

    fn is_disabled(&self, u: &Unit) -> bool {
        self.expansion && self.tick < u.disabled_until
    }

    fn occupied(&self, owner: usize) -> u32 {
        self.units
            .iter()
            .filter(|u| u.hp > 0 && u.owner == owner && !u.role.building())
            .count() as u32
    }

    fn building_overlap(&self, point: Point, radius: f64) -> bool {
        self.units.iter().any(|u| {
            u.hp > 0
                && u.role.building()
                && dist_sq(u.point, point) < (u.role.footprint() + radius).powi(2)
        })
    }

    fn check_role_allowed(&self, owner: usize, role: Role) -> Result<(), Error> {
        if role.is_expansion_only() && !self.expansion {
            return Err(Error::Profile);
        }
        if self.epoch < role.min_epoch() {
            return Err(Error::Epoch);
        }
        if role == Role::MissileBase && self.civ_power[owner] != Some(Power::MissileBase) {
            return Err(Error::Power);
        }
        if role == Role::CyberNinja && self.civ_power[owner] != Some(Power::CyberNinja) {
            return Err(Error::Power);
        }
        Ok(())
    }

    pub fn add(&mut self, owner: usize, role: Role, point: Point, hp: u32) -> Result<Id, Error> {
        if owner >= 2 || hp == 0 || !finite(point) {
            return Err(Error::Target);
        }
        self.check_role_allowed(owner, role)?;
        if !role.building() && self.occupied(owner) >= self.capacity {
            return Err(Error::Full);
        }
        match role {
            Role::SpaceDock => {
                if !Board::can_place_space_dock(point) {
                    return Err(Error::Border);
                }
            }
            Role::OrbitalStation => {
                if !Board::fits_domain(point, role.footprint(), Domain::Space) {
                    return Err(Error::Domain);
                }
            }
            Role::SpySatellite => {
                if !Board::in_bounds(point) {
                    return Err(Error::Domain);
                }
            }
            r if r.is_spacecraft() => {
                if Board::domain(point) != Some(Domain::Space) {
                    return Err(Error::Domain);
                }
            }
            r if r.building() => {
                if !Board::fits_domain(point, r.footprint(), Domain::Land) {
                    return Err(Error::Domain);
                }
            }
            _ => {
                if Board::domain(point) != Some(Domain::Land) {
                    return Err(Error::Domain);
                }
            }
        }
        if role.building() && self.building_overlap(point, role.footprint()) {
            return Err(Error::Blocked);
        }
        let id = self.units.len();
        self.units.push(Unit {
            owner,
            role,
            point,
            hp,
            max_hp: hp,
            power: if matches!(role, Role::Prophet | Role::Town) {
                100
            } else {
                0
            },
            workers: 0,
            idle_ticks: 0,
            aboard: None,
            docked_in: None,
            garrisoned_in: None,
            garrison_until: 0,
            burning_until: 0,
            disabled_until: 0,
            pathfinding_until: 0,
            exploration_until: 0,
            camouflaged_until: 0,
            militia_until: 0,
            palisade_until: 0,
            fanatic_until: 0,
            town_cloak_until: 0,
            conquistador_until: 0,
            ready: 0,
        });
        Ok(id)
    }

    pub fn set_farm_workers(&mut self, farm_id: Id, workers: u32) -> Result<(), Error> {
        let u = self
            .units
            .get_mut(farm_id)
            .filter(|u| u.hp > 0)
            .ok_or(Error::Missing)?;
        if !matches!(u.role, Role::Farm | Role::RoboticFarm) {
            return Err(Error::Role);
        }
        u.workers = workers.min(6);
        Ok(())
    }

    pub fn upgrade_to_robotic_farm(&mut self, farm_id: Id) -> Result<(), Error> {
        if !self.expansion {
            return Err(Error::Profile);
        }
        if self.epoch < 15 {
            return Err(Error::Epoch);
        }
        let u = self.live(farm_id)?;
        if u.role != Role::Farm {
            return Err(Error::Role);
        }
        if self.is_disabled(u) {
            return Err(Error::Disabled);
        }
        let owner = u.owner;
        if self.stocks[owner].wood < 150 || self.stocks[owner].iron < 150 {
            return Err(Error::Resources);
        }
        self.stocks[owner].wood -= 150;
        self.stocks[owner].iron -= 150;
        self.units[farm_id].role = Role::RoboticFarm;
        self.units[farm_id].workers = 0;
        Ok(())
    }

    /// AoC Epoch XV Hospital research improving Space Dock spacecraft repair.
    pub fn research_space_dock_repair(&mut self, owner: usize) -> Result<(), Error> {
        if !self.expansion {
            return Err(Error::Profile);
        }
        if owner >= 2 {
            return Err(Error::Target);
        }
        if self.epoch < SPACE_DOCK_REPAIR_EPOCH as u8 {
            return Err(Error::Epoch);
        }
        if self.space_dock_repair_done[owner] || self.repair_project[owner].is_some() {
            return Err(Error::Busy);
        }
        // This scenario accepts a seat, not a building ID. Use the first
        // operational hospital in stable unit order for the entire project.
        let hospital = self
            .units
            .iter()
            .position(|u| {
                u.hp > 0 && u.owner == owner && u.role == Role::Hospital && !self.is_disabled(u)
            })
            .ok_or(Error::Missing)?;
        if self.stocks[owner].iron < SPACE_DOCK_REPAIR_IRON
            || self.stocks[owner].gold < SPACE_DOCK_REPAIR_GOLD
        {
            return Err(Error::Resources);
        }
        self.stocks[owner].iron -= SPACE_DOCK_REPAIR_IRON;
        self.stocks[owner].gold -= SPACE_DOCK_REPAIR_GOLD;
        self.repair_project[owner] = Some(RepairProject {
            hospital,
            remaining: SPACE_DOCK_REPAIR_TICKS,
        });
        Ok(())
    }

    pub fn build_ship(&mut self, dock_id: Id, role: Role) -> Result<Id, Error> {
        if !self.expansion {
            return Err(Error::Profile);
        }
        if self.epoch < 15 {
            return Err(Error::Epoch);
        }
        let dock = self.live(dock_id)?;
        if dock.role != Role::SpaceDock {
            return Err(Error::Role);
        }
        if self.is_disabled(dock) {
            return Err(Error::Disabled);
        }
        if !matches!(
            role,
            Role::SpaceTransport | Role::SpaceCorvette | Role::SpaceCapital | Role::SpaceCarrier
        ) {
            return Err(Error::Role);
        }
        let owner = dock.owner;
        let launch = Board::space_dock_launch(dock.point).ok_or(Error::Border)?;
        let hp = match role {
            Role::SpaceTransport => 180,
            Role::SpaceCorvette => 220,
            Role::SpaceCapital => 420,
            Role::SpaceCarrier => 360,
            _ => unreachable!(),
        };
        self.add(owner, role, launch, hp)
    }

    pub fn carrier_fighters(&self, carrier_id: Id) -> usize {
        self.units
            .iter()
            .filter(|u| u.hp > 0 && u.role == Role::SpaceFighter && u.docked_in == Some(carrier_id))
            .count()
    }

    pub fn carrier_build_fighter(&mut self, carrier_id: Id) -> Result<Id, Error> {
        if !self.expansion {
            return Err(Error::Profile);
        }
        if self.epoch < 15 {
            return Err(Error::Epoch);
        }
        let carrier = self.live(carrier_id)?;
        if carrier.role != Role::SpaceCarrier {
            return Err(Error::Role);
        }
        if self.carrier_fighters(carrier_id) >= CARRIER_CAPACITY {
            return Err(Error::Full);
        }
        let owner = carrier.owner;
        let pt = carrier.point;
        let id = self.add(owner, Role::SpaceFighter, pt, 90)?;
        self.units[id].docked_in = Some(carrier_id);
        Ok(id)
    }

    pub fn carrier_launch(&mut self, carrier_id: Id, fighter_id: Id) -> Result<(), Error> {
        let carrier = self.live(carrier_id)?;
        if carrier.role != Role::SpaceCarrier {
            return Err(Error::Role);
        }
        let fighter = self.live(fighter_id)?;
        if fighter.role != Role::SpaceFighter || fighter.docked_in != Some(carrier_id) {
            return Err(Error::Target);
        }
        let pt = carrier.point;
        self.units[fighter_id].docked_in = None;
        self.units[fighter_id].point = pt;
        Ok(())
    }

    pub fn carrier_dock(&mut self, carrier_id: Id, fighter_id: Id) -> Result<(), Error> {
        let carrier = self.live(carrier_id)?;
        let fighter = self.live(fighter_id)?;
        if carrier.role != Role::SpaceCarrier || fighter.role != Role::SpaceFighter {
            return Err(Error::Role);
        }
        if carrier.owner != fighter.owner || fighter.docked_in.is_some() {
            return Err(Error::Target);
        }
        if !near(carrier.point, fighter.point, 6.0) {
            return Err(Error::Range);
        }
        if self.carrier_fighters(carrier_id) >= CARRIER_CAPACITY {
            return Err(Error::Full);
        }
        let pt = carrier.point;
        self.units[fighter_id].docked_in = Some(carrier_id);
        self.units[fighter_id].point = pt;
        Ok(())
    }

    pub fn transport_cargo(&self, transport_id: Id) -> Vec<Id> {
        self.units
            .iter()
            .enumerate()
            .filter_map(|(id, u)| (u.hp > 0 && u.aboard == Some(transport_id)).then_some(id))
            .collect()
    }

    pub fn board_transport(&mut self, transport_id: Id, unit_id: Id) -> Result<(), Error> {
        let transport = self.live(transport_id)?;
        let passenger = self.live(unit_id)?;
        if transport.role != Role::SpaceTransport || !passenger.role.boardable() {
            return Err(Error::Role);
        }
        if transport.owner != passenger.owner
            || passenger.aboard.is_some()
            || passenger.garrisoned_in.is_some()
        {
            return Err(Error::Target);
        }
        if self.transport_cargo(transport_id).len() >= TRANSPORT_CAPACITY {
            return Err(Error::Full);
        }
        if !Board::space_transfer_allowed(transport.point, passenger.point) {
            return Err(Error::Border);
        }
        let ship_pt = transport.point;
        self.channels
            .retain(|c| c.actor != unit_id && c.target != unit_id);
        self.town_builds.retain(|b| b.citizen != unit_id);
        self.units[unit_id].aboard = Some(transport_id);
        self.units[unit_id].point = ship_pt;
        self.units[unit_id].camouflaged_until = 0;
        Ok(())
    }

    pub fn disembark_transport(&mut self, transport_id: Id, land: Point) -> Result<Vec<Id>, Error> {
        let transport = self.live(transport_id)?;
        if transport.role != Role::SpaceTransport {
            return Err(Error::Role);
        }
        let cargo = self.transport_cargo(transport_id);
        if cargo.is_empty() {
            return Err(Error::Empty);
        }
        if !Board::space_transfer_allowed(transport.point, land) {
            return Err(Error::Border);
        }
        if self.building_overlap(land, 0.5) {
            return Err(Error::Blocked);
        }
        for &pid in &cargo {
            self.units[pid].aboard = None;
            self.units[pid].point = land;
        }
        Ok(cargo)
    }

    pub fn relocate(&mut self, id: Id, point: Point) -> Result<(), Error> {
        let u = self.deployed(id)?;
        if u.role.building() || !finite(point) {
            return Err(Error::Target);
        }
        let allowed = match u.role {
            Role::SpySatellite => Board::in_bounds(point),
            r if r.is_spacecraft() => Board::domain(point) == Some(Domain::Space),
            _ => Board::domain(point) == Some(Domain::Land),
        };
        if !allowed {
            return Err(Error::Domain);
        }
        self.units[id].point = point;
        self.units[id].idle_ticks = 0;
        // Movement breaks Camouflage.
        self.units[id].camouflaged_until = 0;
        // Moving carriers/transports carry their contents along.
        for child in &mut self.units {
            if child.hp > 0 && (child.aboard == Some(id) || child.docked_in == Some(id)) {
                child.point = point;
            }
        }
        Ok(())
    }

    pub fn extinguish(&mut self, owner: usize, building_id: Id) -> Result<(), Error> {
        let u = self.live(building_id)?;
        if !u.role.building() || u.owner != owner {
            return Err(Error::Target);
        }
        self.units[building_id].burning_until = 0;
        Ok(())
    }

    fn protected_by_university(&self, target: &Unit) -> bool {
        self.units.iter().any(|u| {
            u.hp > 0
                && u.owner == target.owner
                && u.role == Role::University
                && !self.is_disabled(u)
                && ward_covers(
                    self.wards[target.owner].into(),
                    u.point[0] - target.point[0],
                    u.point[1] - target.point[1],
                )
        })
    }

    pub fn is_cloaked(&self, id: Id) -> bool {
        let Ok(u) = self.live(id) else {
            return false;
        };
        if !self.expansion {
            return false;
        }
        if u.role == Role::CyberNinja || self.tick < u.camouflaged_until {
            return true;
        }
        if u.role == Role::Priest
            && self
                .channels
                .iter()
                .any(|c| c.actor == id && c.power == Power::Emissaries)
        {
            return true;
        }
        self.units.iter().any(|town| {
            town.hp > 0
                && town.owner == u.owner
                && town.role == Role::Town
                && self.tick < town.town_cloak_until
                && near(town.point, u.point, 10.0)
        })
    }

    pub fn unit_sight(&self, id: Id) -> f64 {
        let Ok(u) = self.live(id) else {
            return 0.0;
        };
        let mut sight = u.role.base_sight();
        if self.expansion {
            if u.role == Role::Town && self.tick < u.exploration_until {
                sight += 8.0;
            }
            if u.role == Role::Cavalry && self.tick < u.conquistador_until {
                sight = 16.0;
            }
        }
        sight
    }

    pub fn unit_speed_percent(&self, id: Id) -> u32 {
        let Ok(u) = self.live(id) else {
            return 0;
        };
        if self.expansion && self.tick < u.pathfinding_until {
            125
        } else {
            100
        }
    }

    /// Server-side visibility filter: private holds/hangars stay hidden; cloaked
    /// targets require a detector (SpySatellite, Conquistadors, or close range).
    pub fn visible_to(&self, observer: usize, target_id: Id) -> bool {
        if observer >= 2 {
            return false;
        }
        let Ok(target) = self.live(target_id) else {
            return false;
        };
        if target.owner == observer {
            return true;
        }
        if target.aboard.is_some() || target.docked_in.is_some() {
            return false;
        }
        let in_sight = self.units.iter().enumerate().any(|(oid, u)| {
            u.hp > 0
                && u.owner == observer
                && u.aboard.is_none()
                && u.docked_in.is_none()
                && near(u.point, target.point, self.unit_sight(oid))
        });
        if !in_sight {
            return false;
        }
        if !self.is_cloaked(target_id) {
            return true;
        }
        self.units.iter().any(|u| {
            u.hp > 0
                && u.owner == observer
                && u.aboard.is_none()
                && u.docked_in.is_none()
                && ((u.role == Role::SpySatellite
                    && near(u.point, target.point, SPY_SATELLITE_SIGHT))
                    || (u.role == Role::Cavalry
                        && self.expansion
                        && self.tick < u.conquistador_until
                        && near(u.point, target.point, 10.0))
                    || (!u.role.building() && near(u.point, target.point, 3.0)))
        })
    }

    pub fn morale(&self, id: Id, base: u32) -> Result<u32, Error> {
        let u = self.live(id)?;
        if u.role.building() {
            return Ok(0);
        }
        let mut total = base;
        if self.expansion {
            if self.tick < self.adaptation_until[u.owner] {
                total = total.saturating_add(2);
            }
            if u.role.is_spacecraft()
                && self.units.iter().any(|s| {
                    s.hp > 0
                        && s.owner == u.owner
                        && s.role == Role::OrbitalStation
                        && !self.is_disabled(s)
                        && near(s.point, u.point, ORBITAL_STATION_RADIUS)
                })
            {
                total = total.saturating_add(ORBITAL_STATION_MORALE);
            }
        }
        Ok(total.min(10))
    }

    pub fn strike(
        &mut self,
        attacker: Id,
        target: Id,
        mut hit: Hit,
        base_morale: u32,
        siege_or_fire: bool,
    ) -> Result<u32, Error> {
        let a = self.deployed(attacker)?;
        let t = self.live(target)?;
        if a.owner == t.owner {
            return Err(Error::Target);
        }
        if !self.visible_to(a.owner, target) {
            return Err(Error::Target);
        }
        // Attacking breaks attacker camouflage.
        let fanatic = self.expansion && self.tick < a.fanatic_until;
        let militia = self.expansion && self.tick < a.militia_until;
        let palisade = self.expansion && self.tick < t.palisade_until && !siege_or_fire;
        self.units[attacker].camouflaged_until = 0;
        self.units[attacker].idle_ticks = 0;
        if fanatic {
            hit.attack *= 1.5;
        }
        if militia {
            hit.attack += 8.0;
        }
        if palisade {
            hit.armor += 4.0;
        }
        hit.morale = f64::from(self.morale(target, base_morale)?);
        let attacker_owner = self.units[attacker].owner;
        self.hurt_by(target, hit.damage() as u32, Some(attacker_owner))
    }

    pub fn hurt(&mut self, target: Id, damage: u32) -> Result<u32, Error> {
        self.hurt_by(target, damage, None)
    }

    fn hurt_by(&mut self, target: Id, damage: u32, attacker: Option<usize>) -> Result<u32, Error> {
        let dealt = self.live(target)?.hp.min(damage);
        let owner = self.units[target].owner;
        let role = self.units[target].role;
        self.units[target].hp -= dealt;
        // Taking damage interrupts Pathfinding burst.
        if dealt > 0 {
            self.units[target].pathfinding_until = 0;
        }
        if self.units[target].hp == 0 {
            self.on_destroyed(target, owner, role, attacker);
        }
        Ok(dealt)
    }

    fn on_destroyed(&mut self, id: Id, owner: usize, role: Role, attacker: Option<usize>) {
        if role == Role::Hospital
            && self.repair_project[owner].is_some_and(|job| job.hospital == id)
        {
            self.repair_project[owner] = None;
        }
        // Cancel channels or town builds involving the destroyed actor/tower/target
        // before clearing garrison links.
        self.channels.retain(|c| {
            c.actor != id && c.target != id && self.units[c.actor].garrisoned_in != Some(id)
        });
        self.town_builds.retain(|b| b.citizen != id);

        // Lose cargo aboard destroyed transports and docked fighters inside destroyed carriers.
        for u in &mut self.units {
            if u.hp > 0 && (u.aboard == Some(id) || u.docked_in == Some(id)) {
                u.hp = 0;
                u.aboard = None;
                u.docked_in = None;
            }
            if u.garrisoned_in == Some(id) {
                u.garrisoned_in = None;
                u.garrison_until = 0;
            }
        }

        if self.expansion {
            // Insurance refunds 30% of lost combat unit value while policy is active.
            if !role.building() && self.tick < self.insurance_until[owner] {
                self.stocks[owner].food += 30;
                self.stocks[owner].gold += 30;
            }
            // Spoils of War counts enemy unit kills.
            if let Some(killer) = attacker
                && killer != owner
                && !role.building()
                && self.civ_power[killer] == Some(Power::SpoilsOfWar)
            {
                self.kills[killer] = self.kills[killer].saturating_add(1);
            }
        }
    }

    pub fn cast_meteor_storm(&mut self, prophet_id: Id, center: Point) -> Result<(), Error> {
        if !self.expansion {
            return Err(Error::Profile);
        }
        if self.epoch < 15 {
            return Err(Error::Epoch);
        }
        let p = self.deployed(prophet_id)?;
        if p.role != Role::Prophet {
            return Err(Error::Role);
        }
        if p.ready > self.tick {
            return Err(Error::Busy);
        }
        if Board::domain(center) != Some(Domain::Space) {
            return Err(Error::Domain);
        }
        if !near(p.point, center, METEOR_CAST_RANGE) {
            return Err(Error::Range);
        }
        let remaining = p.power.checked_sub(METEOR_COST).ok_or(Error::Power)?;
        let owner = p.owner;
        self.units[prophet_id].power = remaining;
        self.units[prophet_id].ready = self.tick + 40;
        self.meteors.push(MeteorField {
            owner,
            center,
            next: self.tick + 10,
            pulses: METEOR_PULSES,
        });
        Ok(())
    }

    pub fn activate_power(&mut self, owner: usize, order: PowerOrder) -> Result<(), Error> {
        if !self.expansion {
            return Err(Error::Profile);
        }
        if owner >= 2 {
            return Err(Error::Target);
        }
        let power = order.power();
        if self.civ_power[owner] != Some(power) {
            return Err(Error::Power);
        }
        if !power.allows_epoch(self.epoch) {
            return Err(Error::Epoch);
        }
        if self.tick < self.power_ready[owner] {
            return Err(Error::Busy);
        }
        let spec = power.spec();
        match order {
            PowerOrder::FlamingArrows { archer, target } => {
                let a = self.deployed(archer)?;
                let t = self.live(target)?;
                if a.owner != owner || a.role != Role::Archer {
                    return Err(Error::Role);
                }
                if t.owner == owner || !t.role.building() {
                    return Err(Error::Target);
                }
                if !near(a.point, t.point, 10.0) {
                    return Err(Error::Range);
                }
                self.units[target].burning_until = self.tick + u64::from(spec.duration);
            }
            PowerOrder::SpoilsOfWar { town } => {
                let t = self.live(town)?;
                if t.owner != owner || t.role != Role::Town {
                    return Err(Error::Role);
                }
                if self.is_disabled(t) {
                    return Err(Error::Disabled);
                }
                if self.kills[owner] < 3 {
                    return Err(Error::Power);
                }
                let candidate = [t.point[0] + 3.0, t.point[1]];
                let spawn = if Board::domain(candidate) == Some(Domain::Land) {
                    candidate
                } else {
                    t.point
                };
                self.add(owner, Role::Citizen, spawn, 65)?;
                self.kills[owner] -= 3;
            }
            PowerOrder::Adaptation { priest, enemy_town } => {
                let p = self.deployed(priest)?;
                let t = self.live(enemy_town)?;
                if p.owner != owner || p.role != Role::Priest {
                    return Err(Error::Role);
                }
                if t.owner == owner || t.role != Role::Town {
                    return Err(Error::Target);
                }
                if !near(p.point, t.point, 8.0) {
                    return Err(Error::Range);
                }
                if self.protected_by_university(t) {
                    return Err(Error::Protected);
                }
                self.units[enemy_town].owner = owner;
                self.stocks[owner].gold += 150;
                self.stocks[owner].food += 150;
                self.adaptation_until[owner] = self.tick + u64::from(spec.duration);
            }
            PowerOrder::PriestTower {
                priest,
                tower,
                target,
            } => {
                let p = self.deployed(priest)?;
                let tw = self.live(tower)?;
                let t = self.live(target)?;
                if p.owner != owner
                    || p.role != Role::Priest
                    || tw.owner != owner
                    || tw.role != Role::Tower
                {
                    return Err(Error::Role);
                }
                if self.is_disabled(tw) {
                    return Err(Error::Disabled);
                }
                if t.aboard.is_some() || t.owner == owner || t.role != Role::Infantry {
                    return Err(Error::Target);
                }
                if !near(tw.point, t.point, 12.0) {
                    return Err(Error::Range);
                }
                if self.protected_by_university(t) {
                    return Err(Error::Protected);
                }
                let tw_pt = tw.point;
                self.units[priest].garrisoned_in = Some(tower);
                self.units[priest].garrison_until = self.tick + u64::from(spec.duration);
                self.units[priest].point = tw_pt;
                self.channels.push(Channel {
                    owner,
                    actor: priest,
                    target,
                    power,
                    due: self.tick + 30,
                });
            }
            PowerOrder::Insurance => {
                self.insurance_until[owner] = self.tick + u64::from(spec.duration);
            }
            PowerOrder::Pathfinding { unit } => {
                let u = self.deployed(unit)?;
                if u.owner != owner || u.role.building() {
                    return Err(Error::Role);
                }
                self.units[unit].pathfinding_until = self.tick + u64::from(spec.duration);
            }
            PowerOrder::JustInTime { barracks } => {
                let b = self.live(barracks)?;
                if b.owner != owner || b.role != Role::Barracks {
                    return Err(Error::Role);
                }
                if self.is_disabled(b) {
                    return Err(Error::Disabled);
                }
                if self.stocks[owner].food < 150 {
                    return Err(Error::Resources);
                }
                let candidate = [b.point[0] + 2.5, b.point[1]];
                let spawn = if Board::domain(candidate) == Some(Domain::Land) {
                    candidate
                } else {
                    b.point
                };
                self.add(owner, Role::Infantry, spawn, 100)?;
                self.stocks[owner].food -= 150;
            }
            PowerOrder::Exploration { town } => {
                let t = self.live(town)?;
                if t.owner != owner || t.role != Role::Town {
                    return Err(Error::Role);
                }
                if self.is_disabled(t) {
                    return Err(Error::Disabled);
                }
                self.units[town].exploration_until = self.tick + u64::from(spec.duration);
            }
            PowerOrder::Camouflage { unit } => {
                let u = self.deployed(unit)?;
                if u.owner != owner || u.role.building() {
                    return Err(Error::Role);
                }
                if u.idle_ticks < 20 {
                    return Err(Error::NotIdle);
                }
                self.units[unit].camouflaged_until = self.tick + u64::from(spec.duration);
            }
            PowerOrder::Crusaders { cavalry, target } => {
                let c = self.deployed(cavalry)?;
                let t = self.live(target)?;
                if c.owner != owner || c.role != Role::Cavalry {
                    return Err(Error::Role);
                }
                if t.aboard.is_some() || t.owner == owner || t.role != Role::Infantry {
                    return Err(Error::Target);
                }
                if !near(c.point, t.point, 6.0) {
                    return Err(Error::Range);
                }
                if self.protected_by_university(t) {
                    return Err(Error::Protected);
                }
                self.channels.push(Channel {
                    owner,
                    actor: cavalry,
                    target,
                    power,
                    due: self.tick + u64::from(spec.duration),
                });
            }
            PowerOrder::MilitiaCall { citizen } => {
                let c = self.deployed(citizen)?;
                if c.owner != owner || c.role != Role::Citizen {
                    return Err(Error::Role);
                }
                if self.stocks[owner].food < 25 {
                    return Err(Error::Resources);
                }
                self.stocks[owner].food -= 25;
                self.units[citizen].militia_until = self.tick + u64::from(spec.duration);
            }
            PowerOrder::Palisades { building } => {
                let b = self.live(building)?;
                if b.owner != owner || !matches!(b.role, Role::Tower | Role::Town) {
                    return Err(Error::Role);
                }
                self.units[building].palisade_until = self.tick + u64::from(spec.duration);
            }
            PowerOrder::Paratroopers { airfield, target } => {
                let a = self.live(airfield)?;
                if a.owner != owner || a.role != Role::Airfield {
                    return Err(Error::Role);
                }
                if self.is_disabled(a) {
                    return Err(Error::Disabled);
                }
                if Board::domain(target) != Some(Domain::Land) {
                    return Err(Error::Domain);
                }
                if self.occupied(owner) + 2 > self.capacity {
                    return Err(Error::Full);
                }
                self.drops.push(DropFlight {
                    owner,
                    target,
                    due: self.tick + u64::from(spec.duration),
                });
            }
            PowerOrder::CyberNinja {
                ninja,
                target_building,
            } => {
                let n = self.deployed(ninja)?;
                let b = self.live(target_building)?;
                if n.owner != owner || n.role != Role::CyberNinja {
                    return Err(Error::Role);
                }
                if b.owner == owner || !b.role.building() {
                    return Err(Error::Target);
                }
                if !near(n.point, b.point, 4.0) {
                    return Err(Error::Range);
                }
                self.units[target_building].disabled_until = self.tick + u64::from(spec.duration);
            }
            PowerOrder::Emissaries { priest, target } => {
                let p = self.deployed(priest)?;
                let t = self.live(target)?;
                if p.owner != owner || p.role != Role::Priest {
                    return Err(Error::Role);
                }
                if t.aboard.is_some() || t.owner == owner || t.role != Role::Infantry {
                    return Err(Error::Target);
                }
                if !near(p.point, t.point, 8.0) {
                    return Err(Error::Range);
                }
                if self.protected_by_university(t) {
                    return Err(Error::Protected);
                }
                self.channels.push(Channel {
                    owner,
                    actor: priest,
                    target,
                    power,
                    due: self.tick + u64::from(spec.duration),
                });
            }
            PowerOrder::Metallurgy {
                town,
                gold_to_iron,
                amount,
            } => {
                let t = self.live(town)?;
                if t.owner != owner || t.role != Role::Town {
                    return Err(Error::Role);
                }
                if self.is_disabled(t) {
                    return Err(Error::Disabled);
                }
                if amount == 0 || amount > 200 {
                    return Err(Error::Target);
                }
                let (from, to) = if gold_to_iron {
                    (Resource::Gold, Resource::Iron)
                } else {
                    (Resource::Iron, Resource::Gold)
                };
                if self.stocks[owner].get(from) < amount {
                    return Err(Error::Resources);
                }
                *self.stocks[owner].get_mut(from) -= amount;
                *self.stocks[owner].get_mut(to) += amount;
            }
            PowerOrder::Fanaticism { unit } => {
                let u = self.deployed(unit)?;
                if u.owner != owner || u.role != Role::Infantry {
                    return Err(Error::Role);
                }
                let sacrifice = (u.hp / 4).max(1);
                if u.hp <= sacrifice {
                    return Err(Error::Target);
                }
                self.units[unit].hp -= sacrifice;
                self.units[unit].fanatic_until = self.tick + u64::from(spec.duration);
            }
            PowerOrder::MissileBase { base, target } => {
                let b = self.live(base)?;
                if b.owner != owner || b.role != Role::MissileBase {
                    return Err(Error::Role);
                }
                if self.is_disabled(b) {
                    return Err(Error::Disabled);
                }
                if !Board::in_bounds(target) {
                    return Err(Error::Domain);
                }
                self.missiles.push(MissileFlight {
                    owner,
                    target,
                    due: self.tick + u64::from(spec.duration),
                });
            }
            PowerOrder::Expansionism { citizen, site } => {
                let c = self.deployed(citizen)?;
                if c.owner != owner || c.role != Role::Citizen {
                    return Err(Error::Role);
                }
                if !Board::fits_domain(site, Role::Town.footprint(), Domain::Land) {
                    return Err(Error::Domain);
                }
                if self.building_overlap(site, Role::Town.footprint()) {
                    return Err(Error::Blocked);
                }
                if !near(c.point, site, 6.0) {
                    return Err(Error::Range);
                }
                self.town_builds.push(TownBuild {
                    owner,
                    citizen,
                    site,
                    due: self.tick + u64::from(spec.duration),
                });
            }
            PowerOrder::TownCloak { town } => {
                let t = self.live(town)?;
                if t.owner != owner || t.role != Role::Town {
                    return Err(Error::Role);
                }
                if self.is_disabled(t) {
                    return Err(Error::Disabled);
                }
                let rem = t.power.checked_sub(50).ok_or(Error::Power)?;
                self.units[town].power = rem;
                self.units[town].town_cloak_until = self.tick + u64::from(spec.duration);
            }
            PowerOrder::DeepMining => {
                self.deep_mining_until[owner] = self.tick + u64::from(spec.duration);
            }
            PowerOrder::Conquistadors { cavalry } => {
                let c = self.deployed(cavalry)?;
                if c.owner != owner || c.role != Role::Cavalry {
                    return Err(Error::Role);
                }
                self.units[cavalry].conquistador_until = self.tick + u64::from(spec.duration);
            }
            PowerOrder::FreeMarket {
                town,
                sell,
                buy,
                amount,
            } => {
                let t = self.live(town)?;
                if t.owner != owner || t.role != Role::Town {
                    return Err(Error::Role);
                }
                if self.is_disabled(t) {
                    return Err(Error::Disabled);
                }
                if sell == buy || amount == 0 || !amount.is_multiple_of(100) {
                    return Err(Error::Target);
                }
                if self.stocks[owner].get(sell) < amount {
                    return Err(Error::Resources);
                }
                *self.stocks[owner].get_mut(sell) -= amount;
                *self.stocks[owner].get_mut(buy) += (amount * 95) / 100;
            }
        }
        self.power_ready[owner] = self.tick + u64::from(spec.cooldown);
        Ok(())
    }

    pub fn step(&mut self) {
        self.tick += 1;

        // 1. Idle counters, expired tower garrisons & Prophet/Town energy regeneration.
        for u in &mut self.units {
            if u.hp == 0 {
                continue;
            }
            u.idle_ticks = u.idle_ticks.saturating_add(1);
            if u.garrisoned_in.is_some() && self.tick >= u.garrison_until {
                u.garrisoned_in = None;
                u.garrison_until = 0;
            }
            if self.tick.is_multiple_of(10) && matches!(u.role, Role::Prophet | Role::Town) {
                u.power = (u.power + 2).min(100);
            }
        }

        // 2. Clamp Deep Mining active miners when duration expires.
        for seat in 0..2 {
            let cap = self.max_miners(seat);
            if self.miners[seat] > cap {
                self.miners[seat] = cap;
            }
        }

        // 3. Hospital Space Dock Repair research completion.
        if self.expansion {
            for seat in 0..2 {
                let Some(mut job) = self.repair_project[seat] else {
                    continue;
                };
                if self.is_disabled(&self.units[job.hospital]) {
                    continue;
                }
                job.remaining -= 1;
                self.repair_project[seat] = (job.remaining > 0).then_some(job);
                if job.remaining == 0 {
                    self.space_dock_repair_done[seat] = true;
                }
            }
        }

        // 4. Resolve active conversion channels (PriestTower, Crusaders, Emissaries).
        let pending_channels = std::mem::take(&mut self.channels);
        let mut kept_channels = Vec::new();
        for ch in pending_channels {
            let valid = self.live(ch.actor).is_ok()
                && self.live(ch.target).is_ok()
                && self.units[ch.target].owner != ch.owner
                && !self.protected_by_university(&self.units[ch.target])
                && match ch.power {
                    Power::PriestTower => self.units[ch.actor]
                        .garrisoned_in
                        .and_then(|tw| self.live(tw).ok())
                        .is_some_and(|tw| {
                            !self.is_disabled(tw)
                                && near(tw.point, self.units[ch.target].point, 12.0)
                        }),
                    Power::Crusaders => {
                        near(self.units[ch.actor].point, self.units[ch.target].point, 6.0)
                    }
                    Power::Emissaries => {
                        near(self.units[ch.actor].point, self.units[ch.target].point, 8.0)
                    }
                    _ => false,
                };
            if !valid {
                continue;
            }
            if ch.due == self.tick {
                if self.occupied(ch.owner) < self.capacity {
                    self.units[ch.target].owner = ch.owner;
                }
            } else {
                kept_channels.push(ch);
            }
        }
        self.channels = kept_channels;

        // 5. Resolve Paratrooper drops (intercepted by enemy AntiAir).
        let pending_drops = std::mem::take(&mut self.drops);
        let mut kept_drops = Vec::new();
        for drop in pending_drops {
            if drop.due == self.tick {
                let intercepted = self.units.iter().any(|u| {
                    u.hp > 0
                        && u.owner != drop.owner
                        && u.role == Role::AntiAir
                        && !self.is_disabled(u)
                        && near(u.point, drop.target, ANTI_AIR_RADIUS)
                });
                if intercepted {
                    self.intercepted_drops += 1;
                } else {
                    let _ = self.add(drop.owner, Role::Infantry, drop.target, 100);
                    let offset = [drop.target[0] + 0.8, drop.target[1]];
                    if Board::domain(offset) == Some(Domain::Land) {
                        let _ = self.add(drop.owner, Role::Infantry, offset, 100);
                    }
                }
            } else {
                kept_drops.push(drop);
            }
        }
        self.drops = kept_drops;

        // 6. Resolve Strategic Missiles (intercepted by enemy AntiMissileBattery).
        let pending_missiles = std::mem::take(&mut self.missiles);
        let mut kept_missiles = Vec::new();
        for missile in pending_missiles {
            if missile.due == self.tick {
                let intercepted = self.units.iter().any(|u| {
                    u.hp > 0
                        && u.owner != missile.owner
                        && u.role == Role::AntiMissileBattery
                        && !self.is_disabled(u)
                        && near(u.point, missile.target, ANTI_MISSILE_RADIUS)
                });
                if intercepted {
                    self.intercepted_missiles += 1;
                } else {
                    let victims: Vec<Id> = self
                        .units
                        .iter()
                        .enumerate()
                        .filter_map(|(id, u)| {
                            (u.hp > 0
                                && u.owner != missile.owner
                                && u.aboard.is_none()
                                && u.docked_in.is_none()
                                && near(u.point, missile.target, 8.0))
                            .then_some(id)
                        })
                        .collect();
                    for vid in victims {
                        let _ = self.hurt_by(vid, 80, Some(missile.owner));
                    }
                }
            } else {
                kept_missiles.push(missile);
            }
        }
        self.missiles = kept_missiles;

        // 7. Resolve Expansionism direct Town Center construction.
        let pending_builds = std::mem::take(&mut self.town_builds);
        let mut kept_builds = Vec::new();
        for b in pending_builds {
            if self.live(b.citizen).is_err() {
                continue;
            }
            if b.due == self.tick {
                let _ = self.add(b.owner, Role::Town, b.site, 1200);
            } else {
                kept_builds.push(b);
            }
        }
        self.town_builds = kept_builds;

        // 8. One-second pulses (every 10 ticks): fire DoT, farms, Space Dock repair,
        //    carrier hangar repair, Space Turret & Anti-Air fire.
        if self.tick.is_multiple_of(10) {
            // 8a. Flaming Arrows fire DoT on burning buildings.
            let burning: Vec<Id> = self
                .units
                .iter()
                .enumerate()
                .filter_map(|(id, u)| (u.hp > 0 && self.tick <= u.burning_until).then_some(id))
                .collect();
            for id in burning {
                let _ = self.hurt(id, 3);
            }

            // 8b. Manual Farms vs Robotic Farms food yield.
            for u in &self.units {
                if u.hp == 0 || self.is_disabled(u) {
                    continue;
                }
                match u.role {
                    Role::Farm => {
                        self.stocks[u.owner].food += u.workers * MANUAL_FARM_FOOD_PER_WORKER;
                    }
                    Role::RoboticFarm if self.expansion => {
                        self.stocks[u.owner].food += ROBOTIC_FARM_FOOD;
                    }
                    _ => {}
                }
            }

            // 8c. Space Dock automatic repair (spacecraft only, upgraded by Hospital research).
            if self.expansion {
                let docks: Vec<(usize, Point, f64, u32)> = self
                    .units
                    .iter()
                    .filter(|u| u.hp > 0 && u.role == Role::SpaceDock && !self.is_disabled(u))
                    .map(|u| {
                        (
                            u.owner,
                            u.point,
                            self.space_dock_repair_radius(u.owner),
                            self.space_dock_repair_rate(u.owner),
                        )
                    })
                    .collect();
                for u in &mut self.units {
                    if u.hp == 0
                        || u.hp >= u.max_hp
                        || !u.role.is_spacecraft()
                        || u.docked_in.is_some()
                    {
                        continue;
                    }
                    let best = docks
                        .iter()
                        .filter(|&&(owner, pt, radius, _)| {
                            owner == u.owner && near(pt, u.point, radius)
                        })
                        .map(|&(_, _, _, rate)| rate)
                        .max()
                        .unwrap_or(0);
                    if best > 0 {
                        u.hp = u.hp.saturating_add(best).min(u.max_hp);
                    }
                }

                // Carrier hangar repairs docked fighters.
                let live_carriers: Vec<Id> = self
                    .units
                    .iter()
                    .enumerate()
                    .filter_map(|(id, u)| (u.hp > 0 && u.role == Role::SpaceCarrier).then_some(id))
                    .collect();
                for u in &mut self.units {
                    if u.hp > 0
                        && u.hp < u.max_hp
                        && u.role == Role::SpaceFighter
                        && u.docked_in.is_some_and(|cid| live_carriers.contains(&cid))
                    {
                        u.hp = u.hp.saturating_add(3).min(u.max_hp);
                    }
                }

                // 8d. Space Turrets engage nearest visible enemy spacecraft/SpySatellite in range.
                let turret_shots: Vec<(usize, Id)> = self
                    .units
                    .iter()
                    .filter(|u| u.hp > 0 && u.role == Role::SpaceTurret && !self.is_disabled(u))
                    .filter_map(|turret| {
                        let target = self
                            .units
                            .iter()
                            .enumerate()
                            .filter(|&(tid, cand)| {
                                cand.hp > 0
                                    && cand.owner != turret.owner
                                    && (cand.role.is_spacecraft()
                                        || cand.role == Role::SpySatellite)
                                    && cand.docked_in.is_none()
                                    && near(turret.point, cand.point, SPACE_TURRET_RANGE)
                                    && self.visible_to(turret.owner, tid)
                            })
                            .min_by(|a, b| {
                                dist_sq(turret.point, a.1.point)
                                    .total_cmp(&dist_sq(turret.point, b.1.point))
                                    .then_with(|| a.0.cmp(&b.0))
                            })
                            .map(|(tid, _)| tid)?;
                        Some((turret.owner, target))
                    })
                    .collect();
                for (owner, tid) in turret_shots {
                    let _ = self.hurt_by(tid, SPACE_TURRET_DAMAGE, Some(owner));
                }
            }
        }

        // 9. Meteor Storm pulses in Space (damages spacecraft in exact radius).
        if self.meteors.iter().any(|m| m.next == self.tick) {
            let mut dmg = vec![0u32; self.units.len()];
            for (id, u) in self.units.iter().enumerate() {
                if u.hp == 0 || !u.role.is_spacecraft() || u.docked_in.is_some() {
                    continue;
                }
                for m in &self.meteors {
                    if m.next == self.tick && near(m.center, u.point, METEOR_RADIUS) {
                        dmg[id] = dmg[id].saturating_add(METEOR_DAMAGE);
                    }
                }
            }
            for (id, n) in dmg.into_iter().enumerate() {
                if n > 0 {
                    let _ = self.hurt(id, n);
                }
            }
            for m in &mut self.meteors {
                if m.next == self.tick {
                    m.pulses -= 1;
                    m.next += 10;
                }
            }
            self.meteors.retain(|m| m.pulses > 0);
        }
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn orbit_version() -> u32 {
    VERSION
}

/// Returns 1..=23 in AoC for a valid preset, and always 0 in EE.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_power_id(expansion: bool, preset: u32) -> u32 {
    Power::for_preset(expansion, preset).map_or(0, Power::id)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_power_min_epoch(expansion: bool, power: u32) -> u32 {
    Power::for_preset(expansion, power).map_or(0, |p| u32::from(p.spec().min_epoch))
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_power_max_epoch(expansion: bool, power: u32) -> u32 {
    Power::for_preset(expansion, power).map_or(0, |p| u32::from(p.spec().max_epoch))
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_power_duration(expansion: bool, power: u32) -> u32 {
    Power::for_preset(expansion, power).map_or(0, |p| p.spec().duration)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civ_power_cooldown(expansion: bool, power: u32) -> u32 {
    Power::for_preset(expansion, power).map_or(0, |p| p.spec().cooldown)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn space_dock_valid(expansion: bool, epoch: u32, x: f64, z: f64) -> bool {
    expansion && epoch >= 15 && Board::can_place_space_dock([x, z])
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn space_dock_repair_epoch() -> u32 {
    SPACE_DOCK_REPAIR_EPOCH
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn space_dock_repair_cost(field: u32) -> u32 {
    [SPACE_DOCK_REPAIR_GOLD, SPACE_DOCK_REPAIR_IRON]
        .get(field as usize)
        .copied()
        .unwrap_or(0)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn space_dock_repair_ticks() -> u32 {
    SPACE_DOCK_REPAIR_TICKS
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn space_dock_repair_enabled(expansion: bool, epoch: u32) -> bool {
    expansion && epoch >= SPACE_DOCK_REPAIR_EPOCH
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn space_dock_repair_rate(level: u32) -> u32 {
    if level == 0 {
        BASE_SPACE_DOCK_RATE
    } else {
        UPGRADED_SPACE_DOCK_RATE
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn space_dock_repair_radius(level: u32) -> f64 {
    if level == 0 {
        BASE_SPACE_DOCK_RADIUS
    } else {
        UPGRADED_SPACE_DOCK_RADIUS
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn wasm_exports_isolate_ee_from_aoc_powers_and_space_dock() {
        assert_eq!(orbit_version(), 3);
        for id in 1..=23 {
            assert_eq!(civ_power_id(false, id), 0);
            assert_eq!(civ_power_min_epoch(false, id), 0);
            assert_eq!(civ_power_max_epoch(false, id), 0);
            assert_eq!(civ_power_duration(false, id), 0);
            assert_eq!(civ_power_cooldown(false, id), 0);
            assert_eq!(civ_power_id(true, id), id);
            assert!((1..=15).contains(&civ_power_min_epoch(true, id)));
            assert!(civ_power_max_epoch(true, id) >= civ_power_min_epoch(true, id));
            assert!(civ_power_cooldown(true, id) > 0);
        }
        assert_eq!(civ_power_id(true, 0), 0);
        assert_eq!(civ_power_id(true, 24), 0);
        assert!(space_dock_valid(true, 15, -16.0, 0.0));
        assert!(!space_dock_valid(false, 15, -16.0, 0.0));
        assert!(!space_dock_valid(true, 14, -16.0, 0.0));
        assert!(!space_dock_valid(true, 15, -40.0, 0.0));
        assert!(!space_dock_valid(true, 15, -42.0, 0.0));
        assert!(!space_dock_valid(true, 15, 0.0, 0.0));
    }

    #[test]
    fn space_dock_repair_research_matches_live_catalogue_values() {
        assert_eq!(space_dock_repair_epoch(), 15);
        assert_eq!(space_dock_repair_cost(0), 250);
        assert_eq!(space_dock_repair_cost(1), 250);
        assert_eq!(space_dock_repair_cost(2), 0);
        assert_eq!(space_dock_repair_ticks(), 50);
        assert!(space_dock_repair_enabled(true, 15));
        assert!(!space_dock_repair_enabled(false, 15));
        assert!(!space_dock_repair_enabled(true, 14));
        assert_eq!(space_dock_repair_rate(0), 4);
        assert_eq!(space_dock_repair_rate(1), 8);
        assert_eq!(space_dock_repair_radius(0), 8.0);
        assert_eq!(space_dock_repair_radius(1), 11.0);
    }
}
