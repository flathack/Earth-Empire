//! Live warrior and university rules plus controlled two-side encounters at 10 Hz.
//! The standalone encounter orders are separate from live game messages.
use crate::damage::Hit;
use crate::navigation::Point;

pub const VERSION: u32 = 3;

// Live revision 1. The radius and level remain scenario values until measured.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn warrior_available(revision: u32, epoch: u32, reserved: bool) -> bool {
    revision == 1 && epoch == 3 && !reserved
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn warrior_food() -> u32 {
    530
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn warrior_iron() -> u32 {
    450
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn warrior_ticks() -> u32 {
    320
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn warrior_radius() -> u32 {
    8
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn warrior_morale(base: u32, dx: f64, dz: f64) -> u32 {
    let level = if near([dx, dz], [0., 0.], warrior_radius()) {
        2
    } else {
        0
    };
    base.max(level).min(10)
}

pub const WARD_EPOCHS: [u8; 5] = [4, 6, 8, 10, 13];
pub const WARD_IDS: [&str; 5] = [
    "philosophy",
    "lawSchools",
    "scientificMethod",
    "civilLiberty",
    "digitalLibrary",
];

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn ward_epoch(level: u32) -> u32 {
    WARD_EPOCHS
        .get(level.wrapping_sub(1) as usize)
        .copied()
        .unwrap_or(0)
        .into()
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn ward_iron(level: u32) -> u32 {
    if ward_epoch(level) == 0 {
        0
    } else {
        25 * level
    }
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn ward_wood(level: u32) -> u32 {
    if ward_epoch(level) == 0 {
        0
    } else {
        (100 + 25 * level).min(200)
    }
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn ward_ticks() -> u32 {
    80
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn ward_radius(level: u32) -> u32 {
    if level > WARD_EPOCHS.len() as u32 {
        0
    } else {
        8 + level
    }
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn ward_covers(level: u32, dx: f64, dz: f64) -> bool {
    let radius = ward_radius(level);
    radius > 0 && near([dx, dz], [0., 0.], radius)
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Role {
    Infantry,
    Warrior,
    Strategist,
    Priest,
    Prophet,
    University,
    Temple,
}
impl Role {
    fn building(self) -> bool {
        matches!(self, Self::Temple | Self::University)
    }
    fn hero(self) -> bool {
        matches!(self, Self::Warrior | Self::Strategist)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Disaster {
    Storm,
    Quake,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Pattern {
    pub cost: u32,
    pub radius: u32,
    pub seconds: u32,
    pub damage: u32,
}

impl Disaster {
    pub fn pattern(self) -> Pattern {
        match self {
            Self::Storm => Pattern {
                cost: 40,
                radius: 5,
                seconds: 4,
                damage: 6,
            },
            Self::Quake => Pattern {
                cost: 70,
                radius: 7,
                seconds: 3,
                damage: 12,
            },
        }
    }
}

pub type Id = usize;

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Order {
    Cry,
    Heal(Id),
    Convert(Id),
    Invoke(Disaster, Point),
}
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Error {
    Missing,
    Role,
    Target,
    Busy,
    Range,
    Protected,
    Immune,
    Full,
    Power,
    Epoch,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Unit {
    pub owner: usize,
    pub role: Role,
    pub point: Point,
    pub hp: u32,
    pub max_hp: u32,
    pub power: u32,
    ready: u64,
    shaken_until: u64,
    cast: Option<(u64, Order)>,
}

#[derive(Debug, Clone, PartialEq)]
struct Field {
    owner: usize,
    center: Point,
    disaster: Disaster,
    next: u64,
    pulses: u32,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Encounter {
    tick: u64,
    epoch: u8,
    capacity: u32,
    reserved: [u32; 2],
    wards: [u8; 2],
    units: Vec<Unit>,
    fields: Vec<Field>,
}

fn near(a: Point, b: Point, r: u32) -> bool {
    let dx = a[0] - b[0];
    let dz = a[1] - b[1];
    dx * dx + dz * dz <= f64::from(r * r)
}

impl Encounter {
    pub fn new(expansion: bool, epoch: u8, capacity: u32) -> Result<Self, Error> {
        if !(1..=if expansion { 15 } else { 14 }).contains(&epoch) {
            return Err(Error::Epoch);
        }
        Ok(Self {
            tick: 0,
            epoch,
            capacity,
            reserved: [0; 2],
            wards: [0; 2],
            units: vec![],
            fields: vec![],
        })
    }
    pub fn tick(&self) -> u64 {
        self.tick
    }
    pub fn get(&self, id: Id) -> Option<&Unit> {
        self.units.get(id)
    }
    fn live(&self, id: Id) -> Result<&Unit, Error> {
        self.get(id).filter(|u| u.hp > 0).ok_or(Error::Missing)
    }
    fn occupied(&self, owner: usize) -> u32 {
        self.units
            .iter()
            .filter(|u| u.hp > 0 && u.owner == owner && !u.role.building())
            .count() as u32
    }
    pub fn reserve(&mut self, owner: usize, count: u32) -> Result<(), Error> {
        if owner >= 2 {
            return Err(Error::Target);
        }
        if count > self.capacity - self.occupied(owner) {
            return Err(Error::Full);
        }
        self.reserved[owner] = count;
        Ok(())
    }
    fn full(&self, owner: usize) -> bool {
        self.occupied(owner) + self.reserved[owner] >= self.capacity
    }
    pub fn add(&mut self, owner: usize, role: Role, point: Point, hp: u32) -> Result<Id, Error> {
        if owner >= 2 || hp == 0 || !point.into_iter().all(f64::is_finite) {
            return Err(Error::Target);
        }
        if (role.hero() || role == Role::University) && self.epoch < 3 {
            return Err(Error::Epoch);
        }
        if !role.building() && self.full(owner) {
            return Err(Error::Full);
        }
        let id = self.units.len();
        self.units.push(Unit {
            owner,
            role,
            point,
            hp,
            max_hp: hp,
            power: if role == Role::Prophet { 100 } else { 0 },
            ready: 0,
            shaken_until: 0,
            cast: None,
        });
        Ok(id)
    }
    pub fn extend_ward(&mut self, owner: usize) -> Result<(), Error> {
        let level = self.wards.get_mut(owner).ok_or(Error::Target)?;
        if !self
            .units
            .iter()
            .any(|u| u.hp > 0 && u.owner == owner && u.role == Role::University)
        {
            return Err(Error::Missing);
        }
        let epoch = WARD_EPOCHS.get(*level as usize).ok_or(Error::Epoch)?;
        if self.epoch < *epoch {
            return Err(Error::Epoch);
        }
        *level += 1;
        Ok(())
    }
    fn sheltered(&self, unit: &Unit, role: Role) -> bool {
        self.units.iter().any(|u| {
            u.hp > 0
                && u.owner == unit.owner
                && u.role == role
                && if role == Role::University {
                    ward_covers(
                        self.wards[unit.owner].into(),
                        u.point[0] - unit.point[0],
                        u.point[1] - unit.point[1],
                    )
                } else {
                    near(u.point, unit.point, 8)
                }
        })
    }
    pub fn morale(&self, id: Id, base: u32) -> Result<u32, Error> {
        let unit = self.live(id)?;
        if unit.role.building() || self.tick < unit.shaken_until {
            return Ok(0);
        }
        let boost = self.units.iter().any(|u| {
            u.hp > 0
                && u.owner == unit.owner
                && u.role == Role::Warrior
                && near(u.point, unit.point, warrior_radius())
        });
        Ok(if boost {
            warrior_morale(base, 0., 0.)
        } else {
            base.min(10)
        })
    }
    pub fn strike(&mut self, target: Id, mut hit: Hit, base: u32) -> Result<u32, Error> {
        hit.morale = f64::from(self.morale(target, base)?);
        self.hurt(target, hit.damage() as u32)
    }
    pub fn hurt(&mut self, target: Id, damage: u32) -> Result<u32, Error> {
        let dealt = self.live(target)?.hp.min(damage);
        let unit = &mut self.units[target];
        unit.hp -= dealt;
        if unit.hp == 0 {
            unit.cast = None
        }
        Ok(dealt)
    }
    pub fn relocate(&mut self, id: Id, point: Point) -> Result<(), Error> {
        if self.live(id)?.role.building() || !point.into_iter().all(f64::is_finite) {
            return Err(Error::Target);
        }
        self.units[id].cast = None;
        self.units[id].point = point;
        Ok(())
    }
    pub fn stop(&mut self, id: Id) -> Result<(), Error> {
        self.live(id)?;
        self.units[id].cast = None;
        Ok(())
    }
    fn validate(&self, id: Id, order: Order) -> Result<(), Error> {
        let caster = self.live(id)?;
        match (caster.role, order) {
            (Role::Strategist, Order::Cry) => {}
            (Role::Strategist, Order::Heal(target)) => {
                let t = self.live(target)?;
                if target == id || t.owner != caster.owner || t.role.building() || t.hp == t.max_hp
                {
                    return Err(Error::Target);
                }
                if !near(caster.point, t.point, 6) {
                    return Err(Error::Range);
                }
            }
            (Role::Priest, Order::Convert(target)) => {
                let t = self.live(target)?;
                if t.owner == caster.owner {
                    return Err(Error::Target);
                }
                if t.role != Role::Infantry {
                    return Err(Error::Immune);
                }
                if !near(caster.point, t.point, 8) {
                    return Err(Error::Range);
                }
                if self.sheltered(t, Role::University) {
                    return Err(Error::Protected);
                }
                if self.full(caster.owner) {
                    return Err(Error::Full);
                }
            }
            (Role::Prophet, Order::Invoke(_, center)) => {
                if !near(caster.point, center, 16) {
                    return Err(Error::Range);
                }
            }
            _ => return Err(Error::Role),
        }
        Ok(())
    }
    pub fn order(&mut self, id: Id, order: Order) -> Result<(), Error> {
        let u = self.live(id)?;
        if u.cast.is_some() || u.ready > self.tick {
            return Err(Error::Busy);
        }
        self.validate(id, order)?;
        let (delay, recovery) = match order {
            Order::Cry => (5, 100),
            Order::Heal(_) => (10, 20),
            Order::Convert(_) => (30, 60),
            Order::Invoke(d, _) => {
                let cost = d.pattern().cost;
                self.units[id].power = u.power.checked_sub(cost).ok_or(Error::Power)?;
                (10, 30)
            }
        };
        let u = &mut self.units[id];
        u.cast = Some((self.tick + delay, order));
        u.ready = self.tick + delay + recovery;
        Ok(())
    }
    fn complete(&mut self, id: Id, order: Order) {
        let owner = self.units[id].owner;
        let point = self.units[id].point;
        match order {
            Order::Cry => {
                for t in &mut self.units {
                    if t.hp > 0 && t.owner != owner && !t.role.building() && near(point, t.point, 8)
                    {
                        t.shaken_until = self.tick + 50;
                    }
                }
            }
            Order::Heal(target) => {
                let t = &mut self.units[target];
                t.hp = t.hp.saturating_add(25).min(t.max_hp);
            }
            Order::Convert(target) => {
                self.units[target].owner = owner;
                self.units[target].shaken_until = 0;
            }
            Order::Invoke(disaster, center) => {
                self.fields.push(Field {
                    owner,
                    center,
                    disaster,
                    next: self.tick,
                    pulses: disaster.pattern().seconds,
                });
            }
        }
    }
    pub fn step(&mut self) {
        self.tick += 1;
        // Stable ID order resolves competing conversions and the last
        // population slot. Recheck target, range and wards every tick.
        for id in 0..self.units.len() {
            let unit = &mut self.units[id];
            if unit.hp > 0 && unit.role == Role::Prophet && self.tick.is_multiple_of(10) {
                unit.power = (unit.power + 2).min(100)
            }
            let Some((due, order)) = unit.cast else {
                continue;
            };
            if self.validate(id, order).is_err() {
                self.units[id].cast = None;
            } else if due == self.tick {
                self.units[id].cast = None;
                self.complete(id, order)
            }
        }
        // All pulses due together see the same protective buildings.
        if self.fields.iter().any(|f| f.next == self.tick) {
            let mut damage = vec![0u32; self.units.len()];
            for (id, u) in self.units.iter().enumerate() {
                if u.hp == 0 || self.sheltered(u, Role::Temple) {
                    continue;
                }
                for f in &self.fields {
                    let p = f.disaster.pattern();
                    if f.next == self.tick
                        && f.owner != u.owner
                        && near(f.center, u.point, p.radius)
                    {
                        damage[id] = damage[id].saturating_add(p.damage);
                    }
                }
            }
            for (id, n) in damage.into_iter().enumerate() {
                if n > 0 {
                    self.hurt(id, n).expect("live at start of pulse");
                }
            }
            for f in &mut self.fields {
                if f.next == self.tick {
                    f.pulses -= 1;
                    f.next += 10;
                }
            }
            self.fields.retain(|f| f.pulses > 0);
        }
    }
}
