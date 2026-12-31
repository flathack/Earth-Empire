//! Deterministic air-defense and strategic-strike model for #75.
//! Covers Flak, Stinger infantry, SAM batteries, anti-missile interception,
//! conventional and atomic bombers, ballistic strikes, visibility/radar gates,
//! and concentric blast damage with collateral friendly fire.
//!
//! Coordinates are continuous world meters (no build grid). Stinger stats
//! follow the live infantry catalogue (object 19, epoch XII, HP 265, attack 55,
//! range 6 m, interval 4 ticks) and Epoch X fighter values follow
//! `docs/luftfahrt.md`. All bomber, AA tower, SAM, anti-missile and blast
//! parameters are provisional scenario values until measured against the Gold
//! Editions.
use crate::damage::{Hit, Rounding, damage_percent};
use crate::navigation::Point;

pub const VERSION: u32 = 1;
pub const MAP_HALF: f64 = 120.0;

pub const FLAK_RANGE: f64 = 10.0;
pub const STINGER_RANGE: f64 = 6.0;
pub const SAM_RANGE: f64 = 14.0;
pub const ANTI_MISSILE_RANGE: f64 = 16.0;

pub const CONV_INNER_RADIUS: f64 = 2.0;
pub const CONV_OUTER_RADIUS: f64 = 4.5;
pub const CONV_INNER_DAMAGE: u32 = 180;
pub const CONV_OUTER_DAMAGE: u32 = 90;

pub const ATOMIC_INNER_RADIUS: f64 = 5.0;
pub const ATOMIC_OUTER_RADIUS: f64 = 10.0;
pub const ATOMIC_INNER_DAMAGE: u32 = 1200;
pub const ATOMIC_OUTER_DAMAGE: u32 = 450;

pub type Id = usize;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Error {
    Epoch,
    Owner,
    Position,
    Missing,
    State,
    Range,
    Cooldown,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[repr(u32)]
pub enum DefenseKind {
    Flak = 0,
    Stinger = 1,
    Sam = 2,
    AntiMissile = 3,
}

impl DefenseKind {
    pub fn from_code(code: u32) -> Option<Self> {
        match code {
            0 => Some(Self::Flak),
            1 => Some(Self::Stinger),
            2 => Some(Self::Sam),
            3 => Some(Self::AntiMissile),
            _ => None,
        }
    }

    pub fn min_epoch(self) -> u8 {
        match self {
            Self::Flak => 10,
            Self::Stinger | Self::Sam | Self::AntiMissile => 12,
        }
    }

    pub fn range(self) -> f64 {
        match self {
            Self::Flak => FLAK_RANGE,
            Self::Stinger => STINGER_RANGE,
            Self::Sam => SAM_RANGE,
            Self::AntiMissile => ANTI_MISSILE_RANGE,
        }
    }

    pub fn sight(self) -> f64 {
        match self {
            Self::Flak => 11.0,
            Self::Stinger => 8.0,
            Self::Sam => 10.0,
            Self::AntiMissile => 12.0,
        }
    }

    pub fn hp(self) -> u32 {
        match self {
            Self::Flak => 750,
            Self::Stinger => 265,
            Self::Sam => 1100,
            Self::AntiMissile => 900,
        }
    }

    pub fn attack(self) -> f64 {
        match self {
            Self::Flak => 28.0,
            Self::Stinger => 55.0,
            Self::Sam => 75.0,
            Self::AntiMissile => 0.0,
        }
    }

    pub fn reload(self) -> u32 {
        match self {
            Self::Flak | Self::Stinger => 4,
            Self::Sam => 6,
            Self::AntiMissile => 20,
        }
    }

    pub fn attack_class(self) -> u32 {
        match self {
            Self::Flak | Self::Stinger | Self::Sam => 40,
            Self::AntiMissile => 0,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[repr(u32)]
pub enum CraftKind {
    Fighter = 0,
    StrategicBomber = 1,
    AtomicBomber = 2,
}

impl CraftKind {
    pub fn from_code(code: u32) -> Option<Self> {
        match code {
            0 => Some(Self::Fighter),
            1 => Some(Self::StrategicBomber),
            2 => Some(Self::AtomicBomber),
            _ => None,
        }
    }

    pub fn min_epoch(self) -> u8 {
        match self {
            Self::Fighter | Self::StrategicBomber => 10,
            Self::AtomicBomber => 11,
        }
    }

    pub fn family(self) -> u32 {
        match self {
            Self::Fighter => 5,
            Self::StrategicBomber => 20,
            Self::AtomicBomber => 42,
        }
    }

    pub fn hp(self) -> u32 {
        match self {
            Self::Fighter => 425,
            Self::StrategicBomber => 650,
            Self::AtomicBomber => 850,
        }
    }

    pub fn armor(self) -> f64 {
        match self {
            Self::Fighter => 0.0,
            Self::StrategicBomber => 2.0,
            Self::AtomicBomber => 4.0,
        }
    }

    pub fn speed(self) -> f64 {
        match self {
            Self::Fighter => 1.2,
            Self::StrategicBomber => 0.9,
            Self::AtomicBomber => 0.8,
        }
    }

    pub fn fuel(self) -> u32 {
        match self {
            Self::Fighter => 240,
            Self::StrategicBomber => 260,
            Self::AtomicBomber => 300,
        }
    }

    /// Priority for AA target selection (higher = higher threat).
    fn threat(self) -> u8 {
        match self {
            Self::AtomicBomber => 3,
            Self::StrategicBomber => 2,
            Self::Fighter => 1,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum GroundKind {
    Airfield,
    MissileSilo,
    Building,
    Infantry,
    Ship,
    Submarine,
}

#[derive(Debug, Clone, PartialEq)]
pub struct GroundUnit {
    pub owner: usize,
    pub kind: GroundKind,
    pub point: Point,
    pub hp: u32,
    pub max_hp: u32,
    pub sight: f64,
    pub submerged: bool,
    pub cooldown: u32,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Defense {
    pub owner: usize,
    pub kind: DefenseKind,
    pub point: Point,
    pub hp: u32,
    pub max_hp: u32,
    pub cooldown: u32,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum CraftPhase {
    Parked,
    Outbound { target: Point, armed: bool },
    Returning,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Aircraft {
    pub owner: usize,
    pub kind: CraftKind,
    pub home: Id,
    pub point: Point,
    pub hp: u32,
    pub max_hp: u32,
    pub fuel: u32,
    pub phase: CraftPhase,
}

impl Aircraft {
    pub fn airborne(&self) -> bool {
        self.hp > 0 && !matches!(self.phase, CraftPhase::Parked)
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct Missile {
    pub owner: usize,
    pub point: Point,
    pub target: Point,
    pub speed: f64,
    pub active: bool,
    pub intercepted: bool,
    pub detonated: bool,
}

#[derive(Debug, Clone, PartialEq)]
pub struct BlastEvent {
    pub tick: u64,
    pub owner: usize,
    pub center: Point,
    pub atomic: bool,
    pub victims: u32,
    pub friendly_victims: u32,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Airspace {
    expansion: bool,
    epoch: u8,
    tick: u64,
    ground: Vec<GroundUnit>,
    defenses: Vec<Defense>,
    aircraft: Vec<Aircraft>,
    missiles: Vec<Missile>,
    blasts: Vec<BlastEvent>,
    aa_shots: u32,
    intercepted_missiles: u32,
}

fn inside(point: Point) -> bool {
    point
        .into_iter()
        .all(|v| v.is_finite() && v.abs() <= MAP_HALF)
}

fn dist2(a: Point, b: Point) -> f64 {
    let dx = a[0] - b[0];
    let dz = a[1] - b[1];
    dx * dx + dz * dz
}

fn within(a: Point, b: Point, radius: f64) -> bool {
    radius.is_finite() && radius >= 0. && dist2(a, b) <= radius * radius
}

fn step_toward(from: Point, to: Point, speed: f64) -> (Point, bool) {
    let dx = to[0] - from[0];
    let dz = to[1] - from[1];
    let d2 = dx * dx + dz * dz;
    if d2 <= speed * speed {
        return (to, true);
    }
    let d = d2.sqrt();
    ([from[0] + dx * speed / d, from[1] + dz * speed / d], false)
}

pub fn aa_hit_damage(defense: DefenseKind, craft: CraftKind, expansion: bool) -> u32 {
    if defense == DefenseKind::AntiMissile {
        return 0;
    }
    let percent = damage_percent(defense.attack_class(), craft.family(), 0, false, expansion);
    if percent == 0 {
        return 0;
    }
    Hit {
        attack: defense.attack(),
        armor: craft.armor(),
        weapon: 0,
        target_weapon: 0,
        family_percent: percent,
        morale: 0.0,
        morale_limit: 10.0,
        rounding: Rounding::Nearest,
        height_probe: None,
        status_probe: false,
        computer_percent: 100,
    }
    .damage() as u32
}

pub fn blast_damage(atomic: bool, dx: f64, dz: f64) -> u32 {
    if !dx.is_finite() || !dz.is_finite() {
        return 0;
    }
    let (inner_r, outer_r, inner_dmg, outer_dmg) = if atomic {
        (
            ATOMIC_INNER_RADIUS,
            ATOMIC_OUTER_RADIUS,
            ATOMIC_INNER_DAMAGE,
            ATOMIC_OUTER_DAMAGE,
        )
    } else {
        (
            CONV_INNER_RADIUS,
            CONV_OUTER_RADIUS,
            CONV_INNER_DAMAGE,
            CONV_OUTER_DAMAGE,
        )
    };
    let d2 = dx * dx + dz * dz;
    if d2 <= inner_r * inner_r {
        inner_dmg
    } else if d2 <= outer_r * outer_r {
        outer_dmg
    } else {
        0
    }
}

impl Airspace {
    pub fn new(expansion: bool, epoch: u8) -> Result<Self, Error> {
        let max = if expansion { 15 } else { 14 };
        if !(1..=max).contains(&epoch) {
            return Err(Error::Epoch);
        }
        Ok(Self {
            expansion,
            epoch,
            tick: 0,
            ground: Vec::new(),
            defenses: Vec::new(),
            aircraft: Vec::new(),
            missiles: Vec::new(),
            blasts: Vec::new(),
            aa_shots: 0,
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
    pub fn ground(&self, id: Id) -> Option<&GroundUnit> {
        self.ground.get(id)
    }
    pub fn defense(&self, id: Id) -> Option<&Defense> {
        self.defenses.get(id)
    }
    pub fn craft(&self, id: Id) -> Option<&Aircraft> {
        self.aircraft.get(id)
    }
    pub fn missile(&self, id: Id) -> Option<&Missile> {
        self.missiles.get(id)
    }
    pub fn blasts(&self) -> &[BlastEvent] {
        &self.blasts
    }
    pub fn aa_shots(&self) -> u32 {
        self.aa_shots
    }
    pub fn intercepted_missiles(&self) -> u32 {
        self.intercepted_missiles
    }

    pub fn add_ground(
        &mut self,
        owner: usize,
        kind: GroundKind,
        point: Point,
        hp: u32,
        sight: f64,
    ) -> Result<Id, Error> {
        if owner >= 2 {
            return Err(Error::Owner);
        }
        if !inside(point) || hp == 0 || !sight.is_finite() || sight < 0. {
            return Err(Error::Position);
        }
        if kind == GroundKind::Airfield && self.epoch < 10 {
            return Err(Error::Epoch);
        }
        if kind == GroundKind::MissileSilo && self.epoch < 12 {
            return Err(Error::Epoch);
        }
        let id = self.ground.len();
        self.ground.push(GroundUnit {
            owner,
            kind,
            point,
            hp,
            max_hp: hp,
            sight,
            submerged: kind == GroundKind::Submarine,
            cooldown: 0,
        });
        Ok(id)
    }

    pub fn set_submerged(&mut self, id: Id, submerged: bool) -> Result<(), Error> {
        let unit = self.ground.get_mut(id).ok_or(Error::Missing)?;
        if unit.kind != GroundKind::Submarine || unit.hp == 0 {
            return Err(Error::State);
        }
        unit.submerged = submerged;
        Ok(())
    }

    pub fn add_defense(
        &mut self,
        owner: usize,
        kind: DefenseKind,
        point: Point,
    ) -> Result<Id, Error> {
        if owner >= 2 {
            return Err(Error::Owner);
        }
        if !inside(point) {
            return Err(Error::Position);
        }
        if self.epoch < kind.min_epoch() {
            return Err(Error::Epoch);
        }
        let hp = kind.hp();
        let id = self.defenses.len();
        self.defenses.push(Defense {
            owner,
            kind,
            point,
            hp,
            max_hp: hp,
            cooldown: 0,
        });
        Ok(id)
    }

    pub fn hurt_defense(&mut self, id: Id, amount: u32) -> Result<(), Error> {
        let def = self.defenses.get_mut(id).ok_or(Error::Missing)?;
        def.hp = def.hp.saturating_sub(amount);
        Ok(())
    }

    pub fn add_aircraft(&mut self, home: Id, kind: CraftKind) -> Result<Id, Error> {
        let base = self.ground.get(home).ok_or(Error::Missing)?;
        if base.kind != GroundKind::Airfield || base.hp == 0 {
            return Err(Error::State);
        }
        if self.epoch < kind.min_epoch() {
            return Err(Error::Epoch);
        }
        let hp = kind.hp();
        let id = self.aircraft.len();
        self.aircraft.push(Aircraft {
            owner: base.owner,
            kind,
            home,
            point: base.point,
            hp,
            max_hp: hp,
            fuel: kind.fuel(),
            phase: CraftPhase::Parked,
        });
        Ok(id)
    }

    pub fn dispatch(&mut self, id: Id, target: Point) -> Result<(), Error> {
        if !inside(target) {
            return Err(Error::Position);
        }
        let craft = self.aircraft.get(id).ok_or(Error::Missing)?;
        if craft.hp == 0 || !matches!(craft.phase, CraftPhase::Parked) {
            return Err(Error::State);
        }
        let base = self.ground.get(craft.home).ok_or(Error::Missing)?;
        if base.hp == 0 {
            return Err(Error::State);
        }
        let craft = &mut self.aircraft[id];
        craft.phase = CraftPhase::Outbound {
            target,
            armed: matches!(
                craft.kind,
                CraftKind::StrategicBomber | CraftKind::AtomicBomber
            ),
        };
        Ok(())
    }

    pub fn recall(&mut self, id: Id) -> Result<(), Error> {
        let craft = self.aircraft.get_mut(id).ok_or(Error::Missing)?;
        if !craft.airborne() {
            return Err(Error::State);
        }
        craft.phase = CraftPhase::Returning;
        Ok(())
    }

    pub fn launch_missile(&mut self, silo: Id, target: Point) -> Result<Id, Error> {
        if !inside(target) {
            return Err(Error::Position);
        }
        if self.epoch < 12 {
            return Err(Error::Epoch);
        }
        let launcher = self.ground.get(silo).ok_or(Error::Missing)?;
        if launcher.kind != GroundKind::MissileSilo || launcher.hp == 0 {
            return Err(Error::State);
        }
        if launcher.cooldown > 0 {
            return Err(Error::Cooldown);
        }
        let owner = launcher.owner;
        let point = launcher.point;
        self.ground[silo].cooldown = 180;
        let id = self.missiles.len();
        self.missiles.push(Missile {
            owner,
            point,
            target,
            speed: 2.0,
            active: true,
            intercepted: false,
            detonated: false,
        });
        Ok(id)
    }

    pub fn destroy_ground(&mut self, id: Id) -> Result<(), Error> {
        let unit = self.ground.get_mut(id).ok_or(Error::Missing)?;
        unit.hp = 0;
        if unit.kind == GroundKind::Airfield {
            for craft in &mut self.aircraft {
                if craft.home == id && matches!(craft.phase, CraftPhase::Parked) {
                    craft.hp = 0;
                }
            }
        }
        Ok(())
    }

    pub fn sees_point(&self, viewer: usize, point: Point) -> bool {
        self.ground
            .iter()
            .any(|g| g.hp > 0 && g.owner == viewer && within(g.point, point, g.sight))
            || self
                .defenses
                .iter()
                .any(|d| d.hp > 0 && d.owner == viewer && within(d.point, point, d.kind.sight()))
    }

    pub fn visible_aircraft(&self, viewer: usize, id: Id) -> bool {
        let Some(craft) = self.aircraft.get(id) else {
            return false;
        };
        if craft.hp == 0 {
            return false;
        }
        if craft.owner == viewer {
            return true;
        }
        craft.airborne() && self.sees_point(viewer, craft.point)
    }

    pub fn visible_missile(&self, viewer: usize, id: Id) -> bool {
        let Some(missile) = self.missiles.get(id) else {
            return false;
        };
        if !missile.active {
            return false;
        }
        missile.owner == viewer || self.sees_point(viewer, missile.point)
    }

    fn nearest_airfield(&self, owner: usize, from: Point) -> Option<(Id, Point)> {
        let mut best: Option<(Id, Point, f64)> = None;
        for (id, g) in self.ground.iter().enumerate() {
            if g.hp > 0 && g.owner == owner && g.kind == GroundKind::Airfield {
                let d = dist2(from, g.point);
                if best.is_none_or(|(bid, _, bd)| d < bd || (d == bd && id < bid)) {
                    best = Some((id, g.point, d));
                }
            }
        }
        best.map(|(id, p, _)| (id, p))
    }

    fn apply_blast(&mut self, owner: usize, center: Point, atomic: bool) {
        let mut victims = 0u32;
        let mut friendly_victims = 0u32;
        for g in &mut self.ground {
            if g.hp == 0 || g.submerged {
                continue;
            }
            let dmg = blast_damage(atomic, g.point[0] - center[0], g.point[1] - center[1]);
            if dmg > 0 {
                g.hp = g.hp.saturating_sub(dmg);
                victims += 1;
                if g.owner == owner {
                    friendly_victims += 1;
                }
            }
        }
        for d in &mut self.defenses {
            if d.hp == 0 {
                continue;
            }
            let dmg = blast_damage(atomic, d.point[0] - center[0], d.point[1] - center[1]);
            if dmg > 0 {
                d.hp = d.hp.saturating_sub(dmg);
                victims += 1;
                if d.owner == owner {
                    friendly_victims += 1;
                }
            }
        }
        // Destroy aircraft parked on airfields wiped out by the blast.
        for craft in &mut self.aircraft {
            if craft.hp > 0
                && matches!(craft.phase, CraftPhase::Parked)
                && self.ground[craft.home].hp == 0
            {
                craft.hp = 0;
            }
        }
        self.blasts.push(BlastEvent {
            tick: self.tick,
            owner,
            center,
            atomic,
            victims,
            friendly_victims,
        });
    }

    pub fn step(&mut self) {
        self.tick += 1;
        for g in &mut self.ground {
            g.cooldown = g.cooldown.saturating_sub(1);
        }
        for d in &mut self.defenses {
            d.cooldown = d.cooldown.saturating_sub(1);
        }

        // 1. Air defense evaluates live start-of-tick positions before movement or bomb drop.
        let mut air_damage = vec![0u32; self.aircraft.len()];
        for def_id in 0..self.defenses.len() {
            let def = &self.defenses[def_id];
            if def.hp == 0 || def.cooldown > 0 || def.kind == DefenseKind::AntiMissile {
                continue;
            }
            let mut best: Option<(Id, u8, f64)> = None;
            for (cid, craft) in self.aircraft.iter().enumerate() {
                if !craft.airborne()
                    || craft.owner == def.owner
                    || !within(def.point, craft.point, def.kind.range())
                    || !self.sees_point(def.owner, craft.point)
                {
                    continue;
                }
                let threat = craft.kind.threat();
                let d2 = dist2(def.point, craft.point);
                let better = match best {
                    None => true,
                    Some((bid, bt, bd)) => {
                        threat > bt || (threat == bt && (d2 < bd || (d2 == bd && cid < bid)))
                    }
                };
                if better {
                    best = Some((cid, threat, d2));
                }
            }
            if let Some((cid, _, _)) = best {
                let dmg = aa_hit_damage(def.kind, self.aircraft[cid].kind, self.expansion);
                if dmg > 0 {
                    air_damage[cid] = air_damage[cid].saturating_add(dmg);
                    self.defenses[def_id].cooldown = def.kind.reload();
                    self.aa_shots += 1;
                }
            }
        }
        for (cid, dmg) in air_damage.into_iter().enumerate() {
            if dmg > 0 {
                self.aircraft[cid].hp = self.aircraft[cid].hp.saturating_sub(dmg);
            }
        }

        // 2. Advance surviving aircraft, check fuel, payload drop and landing.
        let mut pending_blasts: Vec<(usize, Point, bool)> = Vec::new();
        for cid in 0..self.aircraft.len() {
            if !self.aircraft[cid].airborne() {
                continue;
            }
            let owner = self.aircraft[cid].owner;
            let kind = self.aircraft[cid].kind;
            let speed = kind.speed();
            if self.aircraft[cid].fuel == 0 {
                self.aircraft[cid].hp = 0;
                continue;
            }
            self.aircraft[cid].fuel -= 1;

            match self.aircraft[cid].phase {
                CraftPhase::Parked => {}
                CraftPhase::Outbound { target, armed } => {
                    // Check fuel reserve for returning home.
                    let (next_pos, arrived) = step_toward(self.aircraft[cid].point, target, speed);
                    self.aircraft[cid].point = next_pos;
                    if arrived {
                        if armed {
                            pending_blasts.push((owner, target, kind == CraftKind::AtomicBomber));
                        }
                        self.aircraft[cid].phase = CraftPhase::Returning;
                    } else if let Some((_, base_pt)) = self.nearest_airfield(owner, next_pos) {
                        let back = (dist2(next_pos, base_pt).sqrt() / speed).ceil() as u32;
                        if self.aircraft[cid].fuel <= back {
                            self.aircraft[cid].phase = CraftPhase::Returning;
                        }
                    }
                }
                CraftPhase::Returning => {
                    let home = self.aircraft[cid].home;
                    let dest = if self.ground[home].hp > 0 {
                        Some((home, self.ground[home].point))
                    } else {
                        self.nearest_airfield(owner, self.aircraft[cid].point)
                    };
                    if let Some((base_id, base_pt)) = dest {
                        self.aircraft[cid].home = base_id;
                        let (next_pos, arrived) =
                            step_toward(self.aircraft[cid].point, base_pt, speed);
                        self.aircraft[cid].point = next_pos;
                        if arrived {
                            self.aircraft[cid].phase = CraftPhase::Parked;
                            self.aircraft[cid].fuel = kind.fuel();
                            self.aircraft[cid].hp = self.aircraft[cid].max_hp;
                        }
                    }
                    if self.aircraft[cid].airborne() && self.aircraft[cid].fuel == 0 {
                        self.aircraft[cid].hp = 0;
                    }
                }
            }
        }

        // 3. Advance ballistic missiles and check anti-missile interception before impact.
        for mid in 0..self.missiles.len() {
            if !self.missiles[mid].active {
                continue;
            }
            let (next_pos, arrived) = step_toward(
                self.missiles[mid].point,
                self.missiles[mid].target,
                self.missiles[mid].speed,
            );
            self.missiles[mid].point = next_pos;
            let m_owner = self.missiles[mid].owner;
            let interceptor = self.defenses.iter().position(|d| {
                d.hp > 0
                    && d.owner != m_owner
                    && d.kind == DefenseKind::AntiMissile
                    && d.cooldown == 0
                    && within(d.point, next_pos, d.kind.range())
                    && self.sees_point(d.owner, next_pos)
            });
            if let Some(did) = interceptor {
                self.defenses[did].cooldown = DefenseKind::AntiMissile.reload();
                self.missiles[mid].active = false;
                self.missiles[mid].intercepted = true;
                self.intercepted_missiles += 1;
                continue;
            }
            if arrived {
                self.missiles[mid].active = false;
                self.missiles[mid].detonated = true;
                pending_blasts.push((m_owner, self.missiles[mid].target, true));
            }
        }

        // 4. Resolve all detonations from this tick.
        for (owner, center, atomic) in pending_blasts {
            self.apply_blast(owner, center, atomic);
        }
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn strategic_version() -> u32 {
    VERSION
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn aa_epoch(kind: u32) -> u32 {
    DefenseKind::from_code(kind).map_or(0, |k| u32::from(k.min_epoch()))
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn aa_range(kind: u32) -> f64 {
    DefenseKind::from_code(kind).map_or(0.0, DefenseKind::range)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn aa_sight(kind: u32) -> f64 {
    DefenseKind::from_code(kind).map_or(0.0, DefenseKind::sight)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn aa_damage(defense_kind: u32, craft_kind: u32, expansion: bool) -> u32 {
    let (Some(def), Some(craft)) = (
        DefenseKind::from_code(defense_kind),
        CraftKind::from_code(craft_kind),
    ) else {
        return 0;
    };
    aa_hit_damage(def, craft, expansion)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn bomber_epoch(atomic: bool) -> u32 {
    u32::from(if atomic {
        CraftKind::AtomicBomber.min_epoch()
    } else {
        CraftKind::StrategicBomber.min_epoch()
    })
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn bomber_intercept_damage(
    fighter_attack: f64,
    atomic: bool,
    expansion: bool,
) -> u32 {
    if !fighter_attack.is_finite() || fighter_attack <= 0. {
        return 0;
    }
    let craft = if atomic {
        CraftKind::AtomicBomber
    } else {
        CraftKind::StrategicBomber
    };
    let percent = damage_percent(12, craft.family(), 0, false, expansion);
    Hit {
        attack: fighter_attack,
        armor: craft.armor(),
        weapon: 0,
        target_weapon: 0,
        family_percent: percent,
        morale: 0.0,
        morale_limit: 10.0,
        rounding: Rounding::Nearest,
        height_probe: None,
        status_probe: false,
        computer_percent: 100,
    }
    .damage() as u32
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn strategic_blast_damage(atomic: bool, dx: f64, dz: f64) -> u32 {
    blast_damage(atomic, dx, dz)
}
