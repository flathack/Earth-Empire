//! Prophets, calamities and temple wards on the globe. Energy, clocks, damage
//! and contagion come from the tables of the rectangular maps. The hurricane
//! stays out until ships sail here. Matches without the flag know no prophets.
use super::{
    CommandError, Entity, EntityKind, EntityOrder, JobKind, PlayerState, Pose, Stock, System,
    SystemSnapshot, Vector, clergy::AI_PRIESTS, default_tangent, economy::Resource, settlement,
};
use crate::{
    civic::civic_health,
    faith::{
        affliction_hit, affliction_ticks, calamity_target, disaster_hit, disaster_stat,
        faith_delay, faith_hp, faith_near, faith_progress, faith_range, faith_recovery,
        faith_regenerate, faith_speed, faith_spend, fire_clock, fire_contact, fire_pulse,
        invocation_wait, plague_wave, temple_blocks, temple_radius, volcano_impact,
    },
};
use serde::{Deserialize, Serialize};

const ENERGY: u32 = 100;
/// Raw offsets of the eruption lie well within this frame.
const FRAME: f64 = 50.;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum Spell {
    Firestorm,
    Earthquake,
    Volcano,
    Malaria,
    Plague,
}

impl Spell {
    pub const ALL: [Self; 5] = [
        Self::Firestorm,
        Self::Earthquake,
        Self::Volcano,
        Self::Malaria,
        Self::Plague,
    ];

    /// Row in the shared table.
    pub fn index(self) -> u32 {
        match self {
            Self::Firestorm => 0,
            Self::Earthquake => 1,
            Self::Volcano => 3,
            Self::Malaria => 4,
            Self::Plague => 5,
        }
    }

    /// Fire and plague follow one target. The others strike a place.
    pub fn targeted(self) -> bool {
        matches!(self, Self::Firestorm | Self::Plague)
    }

    pub fn cost(self) -> u32 {
        disaster_stat(self.index(), 0)
    }

    pub fn radius(self) -> f64 {
        disaster_stat(self.index(), 1).into()
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Affliction {
    pub spell: Spell,
    pub left: u32,
}

/// A summoned earthquake or volcano. It outlives its prophet.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Calamity {
    pub spell: Spell,
    pub owner: u8,
    pub body_id: u32,
    pub up: Vector,
    pub next: u64,
    pub left: u32,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
pub struct Prophecy {
    pub range: f64,
    /// Energy per second of the simulation.
    pub renewal: u32,
    /// Radius that every own temple keeps free of calamities.
    pub shelter: f64,
}

pub(super) fn prophet_cost() -> Stock {
    Stock {
        food: 200,
        gold: 200,
        ..Stock::default()
    }
}

impl PlayerState {
    pub(super) fn prophet_hp(&self) -> i32 {
        faith_hp(true, self.devotion(Resource::ProphetHealth)) as i32
    }

    pub(super) fn prophet_speed(&self) -> f64 {
        faith_speed(true, self.devotion(Resource::ProphetSpeed))
    }

    /// None in matches from before the prophets.
    pub fn prophecy(&self) -> Option<Prophecy> {
        self.prophets.then(|| Prophecy {
            range: faith_range(true, self.devotion(Resource::Foresight)).into(),
            renewal: faith_regenerate(0, self.devotion(Resource::ProphetHealth)),
            shelter: temple_radius(self.devotion(Resource::Sanctuary)).into(),
        })
    }

    /// Steps until this prophet could call the calamity.
    pub fn spell_wait(&self, e: &Entity, tick: u64, spell: Spell) -> u32 {
        invocation_wait(
            e.power.unwrap_or_default(),
            self.devotion(Resource::ProphetHealth),
            e.cooldown,
            (tick % 10) as u32,
            spell.index(),
        )
    }
}

fn flammable(e: &Entity) -> bool {
    e.hp > 0 && e.owner.is_some() && e.kind.is_building() && e.kind != EntityKind::Temple
}

fn susceptible(e: &Entity) -> bool {
    e.hp > 0 && e.owner.is_some() && e.kind.is_mobile()
}

/// Living temples in the order of their age, with the full ward.
struct Shelter {
    seat: u8,
    pose: Pose,
    rank: u32,
}

impl System {
    /// Call after `with_clergy`, which already lists earlier research.
    pub fn with_prophets(mut self, enabled: bool) -> Option<Self> {
        if !enabled {
            return Some(self);
        }
        if self.tick != 0 || !self.clergy() {
            return None;
        }
        for p in &mut self.players {
            p.prophets = true;
            p.learn_prophecy();
        }
        Some(self)
    }

    pub fn prophets(&self) -> bool {
        self.players.first().is_some_and(|p| p.prophets)
    }

    pub fn calamities(&self) -> &[Calamity] {
        &self.calamities
    }

    /// Fields on this body that the seat called itself or has in sight.
    pub fn visible_calamities(&self, seat: u8, body_id: u32) -> Vec<&Calamity> {
        let fields: Vec<_> = self
            .calamities
            .iter()
            .filter(|f| f.body_id == body_id)
            .collect();
        let (Some(player), Some(body)) = (self.players.get(usize::from(seat)), self.body(body_id))
        else {
            return Vec::new();
        };
        if fields.is_empty() {
            return fields;
        }
        let observers = self.observers(player.team, body);
        fields
            .into_iter()
            .filter(|f| {
                f.owner == seat
                    || body.pose(f.up, default_tangent(f.up)).is_some_and(|place| {
                        observers
                            .iter()
                            .any(|&(eye, sight)| eye.distance(place).is_some_and(|d| d <= sight))
                    })
            })
            .collect()
    }

    /// Where the next stone of the volcano falls, otherwise the centre.
    pub fn impact(&self, field: &Calamity) -> Option<Vector> {
        let centre = self
            .body(field.body_id)?
            .pose(field.up, default_tangent(field.up))?;
        if field.spell != Spell::Volcano {
            return Some(centre.up());
        }
        let [x, z] = [0, 1].map(|axis| volcano_impact(field.left, axis, 0., FRAME));
        (x.is_finite() && z.is_finite()).then(|| settlement::offset(centre, x, z).up())
    }

    pub(super) fn bless_prophets(&mut self, seat: u8) {
        let max = self.players[usize::from(seat)].prophet_hp();
        for unit in self
            .entities
            .iter_mut()
            .chain(self.transfers.iter_mut().flat_map(|t| &mut t.passengers))
            .filter(|e| e.owner == Some(seat) && e.kind == EntityKind::Prophet && e.hp > 0)
        {
            unit.hp = civic_health(unit.hp.into(), unit.max_hp.into(), max.into()) as i32;
            unit.max_hp = max;
        }
    }

    fn shelters(&self) -> Vec<Shelter> {
        self.entities
            .iter()
            .filter(|e| e.kind == EntityKind::Temple && e.hp > 0)
            .filter_map(|e| {
                let seat = e.owner?;
                Some(Shelter {
                    seat,
                    pose: e.pose(self.body(e.body_id)?)?,
                    rank: self.players[usize::from(seat)].devotion(Resource::Sanctuary),
                })
            })
            .collect()
    }

    /// A prophet only knows the basic ward of a strange temple. The full
    /// radius counts once the calamity strikes.
    fn warded(&self, seat: u8, place: Pose, shelters: &[Shelter], resolving: bool) -> bool {
        shelters.iter().any(|s| {
            s.pose
                .distance(place)
                .is_some_and(|d| temple_blocks(d, 0., s.rank, s.seat == seat, true, resolving))
        })
    }

    /// Every temple protects everyone beside it.
    fn sheltered_here(&self, e: &Entity, shelters: &[Shelter]) -> bool {
        self.body(e.body_id)
            .and_then(|b| e.pose(b))
            .is_some_and(|place| self.warded(0, place, shelters, true))
    }

    fn invocable(
        &self,
        prophet: &Entity,
        spell: Spell,
        target_id: Option<u32>,
        up: Vector,
        shelters: &[Shelter],
    ) -> bool {
        let (Some(seat), Some(body)) = (prophet.owner, self.body(prophet.body_id)) else {
            return false;
        };
        let place = match (spell.targeted(), target_id.map(|id| self.entity(id))) {
            (true, Some(Some(target))) => {
                let fits = match spell {
                    Spell::Firestorm => flammable(target) && target.burning.is_none(),
                    _ => {
                        susceptible(target)
                            && target.affliction.is_none_or(|a| a.spell != Spell::Plague)
                    }
                };
                fits.then(|| target.pose(body)).flatten()
            }
            (false, None) => body.pose(up, default_tangent(up)).filter(|p| {
                spell == Spell::Volcano
                    || self
                        .surface(body.id())
                        .and_then(|s| s.height(p.up()))
                        .is_some_and(|h| h > 0.)
            }),
            _ => None,
        };
        let range = f64::from(faith_range(
            true,
            self.players[usize::from(seat)].devotion(Resource::Foresight),
        ));
        place.is_some_and(|place| {
            prophet
                .pose(body)
                .and_then(|p| p.distance(place))
                .is_some_and(|d| faith_near(d, 0., range))
                && !self.warded(seat, place, shelters, false)
        })
    }

    pub(super) fn order_invocation(
        &mut self,
        seat: u8,
        unit_id: u32,
        spell: Spell,
        target_id: Option<u32>,
        target_up: Option<Vector>,
    ) -> Result<(), CommandError> {
        let index = self
            .entities
            .iter()
            .position(|e| e.id == unit_id && e.hp > 0)
            .ok_or(CommandError::UnknownEntity)?;
        let prophet = &self.entities[index];
        if prophet.owner != Some(seat) {
            return Err(CommandError::NotOwned);
        }
        if prophet.kind != EntityKind::Prophet {
            return Err(CommandError::InvalidUnit);
        }
        if prophet.cooldown > 0 {
            return Err(CommandError::Recovering);
        }
        let target_up = match (target_id.and_then(|id| self.entity(id)), target_up) {
            (Some(target), None) => target.up,
            (None, Some(up)) if target_id.is_none() => {
                super::unit(up).ok_or(CommandError::InvalidTarget)?
            }
            _ => return Err(CommandError::InvalidTarget),
        };
        if !self.invocable(prophet, spell, target_id, target_up, &self.shelters()) {
            return Err(CommandError::InvalidTarget);
        }
        let left = faith_spend(prophet.power.unwrap_or_default(), spell.index());
        if left < 0 {
            return Err(CommandError::InsufficientResources);
        }
        let ticks_left = faith_delay(true);
        let prophet = &mut self.entities[index];
        // Paid when the order is given. Interruptions return nothing.
        prophet.power = Some(left as u32);
        prophet.waypoints.clear();
        prophet.order = EntityOrder::Invoke {
            spell,
            target_id,
            target_up,
            ticks_left,
        };
        prophet.cooldown = ticks_left + faith_recovery(true, false);
        Ok(())
    }

    /// Illness first, then the prophets in entity order, fires and fields.
    /// Victims of a field are reported like those of a weapon.
    pub(super) fn strike_calamities(&mut self, hit: &mut impl FnMut(&Entity)) {
        if !self.prophets() {
            return;
        }
        let before: Vec<_> = self.entities.iter().map(|e| (e.id, e.hp)).collect();
        let shelters = self.shelters();
        self.advance_illness(&shelters);
        self.advance_prophets(&shelters);
        self.advance_fires(&shelters);
        self.advance_fields(&shelters);
        for (id, hp) in before {
            if let Some(e) = self.entity(id).filter(|e| e.hp < hp) {
                hit(e);
            }
        }
        self.entities.retain(|e| e.hp > 0);
    }

    fn advance_illness(&mut self, shelters: &[Shelter]) {
        let mut carriers = Vec::new();
        for index in 0..self.entities.len() {
            let e = &self.entities[index];
            let Some(Affliction { spell, left }) = e.affliction.filter(|_| e.hp > 0) else {
                continue;
            };
            let mut hp = e.hp;
            if left % 10 == 1 {
                let ward = self.sheltered_here(e, shelters);
                hp = affliction_hit(spell.index(), left, hp.into(), e.max_hp.into(), ward) as i32;
                if spell == Spell::Plague && hp > 0 && plague_wave(left, ward) {
                    carriers.push(e.id);
                }
            }
            let e = &mut self.entities[index];
            e.hp = hp;
            e.affliction = (left > 1).then(|| Affliction {
                spell,
                left: left - 1,
            });
        }
        if carriers.is_empty() {
            return;
        }
        let caught: Vec<_> = self
            .entities
            .iter()
            .enumerate()
            .filter(|(_, e)| {
                susceptible(e)
                    && e.affliction.is_none_or(|a| a.spell != Spell::Plague)
                    && carriers.iter().any(|&id| {
                        self.surface_distance(id, e.id)
                            .is_some_and(|d| faith_near(d, 0., Spell::Plague.radius()))
                    })
                    && !self.sheltered_here(e, shelters)
            })
            .map(|(index, _)| index)
            .collect();
        for index in caught {
            self.infect(index, Spell::Plague);
        }
    }

    fn infect(&mut self, index: usize, spell: Spell) {
        self.entities[index].affliction = Some(Affliction {
            spell,
            left: affliction_ticks(spell.index()),
        });
    }

    fn advance_prophets(&mut self, shelters: &[Shelter]) {
        for index in 0..self.entities.len() {
            let e = &self.entities[index];
            let Some(seat) = e
                .owner
                .filter(|_| e.kind == EntityKind::Prophet && e.hp > 0)
            else {
                continue;
            };
            if self.tick.is_multiple_of(10) {
                let rank = self.players[usize::from(seat)].devotion(Resource::ProphetHealth);
                let e = &mut self.entities[index];
                e.power = e.power.map(|power| faith_regenerate(power, rank));
            }
            let e = &self.entities[index];
            let EntityOrder::Invoke {
                spell,
                target_id,
                target_up,
                ticks_left,
            } = e.order
            else {
                continue;
            };
            let allowed =
                !spell.targeted() || self.invocable(e, spell, target_id, target_up, shelters);
            let left = faith_progress(ticks_left, allowed);
            if left > 0 {
                self.entities[index].order = EntityOrder::Invoke {
                    spell,
                    target_id,
                    target_up,
                    ticks_left: left as u32,
                };
                continue;
            }
            let body_id = e.body_id;
            self.entities[index].order = EntityOrder::Idle;
            if left == 0 {
                self.invoke(seat, spell, target_id, body_id, target_up, shelters);
            }
        }
    }

    fn invoke(
        &mut self,
        seat: u8,
        spell: Spell,
        target_id: Option<u32>,
        body_id: u32,
        up: Vector,
        shelters: &[Shelter],
    ) {
        let target = target_id.and_then(|id| self.entities.iter().position(|e| e.id == id));
        let up = target.map_or(up, |index| self.entities[index].up);
        let Some(place) = self
            .body(body_id)
            .and_then(|b| b.pose(up, default_tangent(up)))
        else {
            return;
        };
        // The real centre counts, with every hidden or improved ward.
        if self.warded(seat, place, shelters, true) {
            return;
        }
        match (spell, target) {
            (Spell::Firestorm, Some(index)) => self.entities[index].burning = Some(fire_clock()),
            (Spell::Plague, Some(index)) => self.infect(index, spell),
            (Spell::Malaria, None) => {
                let caught: Vec<_> = self
                    .entities
                    .iter()
                    .enumerate()
                    .filter(|(_, e)| {
                        susceptible(e)
                            && e.body_id == body_id
                            && e.affliction.is_none_or(|a| a.spell != Spell::Plague)
                            && e.pose(place.body())
                                .and_then(|p| p.distance(place))
                                .is_some_and(|d| faith_near(d, 0., spell.radius()))
                            && !self.sheltered_here(e, shelters)
                    })
                    .map(|(index, _)| index)
                    .collect();
                for index in caught {
                    self.infect(index, spell);
                }
            }
            (Spell::Earthquake | Spell::Volcano, None) => self.calamities.push(Calamity {
                spell,
                owner: seat,
                body_id,
                up: place.up(),
                next: self.tick + if spell == Spell::Volcano { 10 } else { 0 },
                left: disaster_stat(spell.index(), 2),
            }),
            _ => {}
        }
    }

    /// Neighbours catch what is left of the clock, so a street cannot burn
    /// forever. New fires never spread within the same step.
    fn advance_fires(&mut self, shelters: &[Shelter]) {
        if self.entities.iter().all(|e| e.burning.is_none()) {
            return;
        }
        let mut sources = Vec::new();
        for index in 0..self.entities.len() {
            let e = &self.entities[index];
            let Some(left) = e.burning else { continue };
            if !flammable(e) || self.sheltered_here(e, shelters) {
                self.entities[index].burning = None;
            } else if fire_pulse(left) && left < fire_clock() {
                sources.push((e.id, left));
            }
        }
        let caught: Vec<_> = self
            .entities
            .iter()
            .enumerate()
            .filter(|(_, e)| flammable(e) && e.burning.is_none())
            .filter_map(|(index, e)| {
                let left = sources
                    .iter()
                    .filter_map(|&(id, left)| {
                        Some(fire_contact(left, self.surface_distance(id, e.id)?, 0., 1))
                    })
                    .max()
                    .filter(|&left| left > 0)?;
                (!self.sheltered_here(e, shelters)).then_some((index, left))
            })
            .collect();
        for (index, left) in caught {
            self.entities[index].burning = Some(left);
        }
        for e in &mut self.entities {
            let Some(left) = e.burning else { continue };
            if fire_pulse(left) {
                e.hp = disaster_hit(e.hp.into(), 0, 0., 0., false) as i32;
            }
            e.burning = (left > 1).then(|| left - 1);
        }
    }

    fn advance_fields(&mut self, shelters: &[Shelter]) {
        for slot in 0..self.calamities.len() {
            let field = self.calamities[slot];
            if field.next != self.tick {
                continue;
            }
            let impact = self
                .impact(&field)
                .and_then(|up| self.body(field.body_id)?.pose(up, default_tangent(up)));
            if let Some(impact) = impact {
                for index in 0..self.entities.len() {
                    let e = &self.entities[index];
                    if e.hp <= 0
                        || e.owner.is_none()
                        || e.body_id != field.body_id
                        || !calamity_target(field.spell.index(), e.kind.is_building().into())
                    {
                        continue;
                    }
                    let Some(d) = e.pose(impact.body()).and_then(|p| p.distance(impact)) else {
                        continue;
                    };
                    let safe = self.sheltered_here(e, shelters);
                    let hp = disaster_hit(e.hp.into(), field.spell.index(), d, 0., safe) as i32;
                    self.entities[index].hp = hp;
                }
            }
            let field = &mut self.calamities[slot];
            field.next += 10;
            field.left = field.left.saturating_sub(1);
        }
        self.calamities.retain(|f| f.left > 0);
    }

    /// Computer players keep one prophet, who strikes intruders with the
    /// plague as long as nobody of their own stands close by.
    pub(super) fn guide_prophet(&mut self, seat: u8) {
        if !self.prophets() {
            return;
        }
        let mine = |e: &&Entity| e.owner == Some(seat) && e.hp > 0;
        let count = |kind| {
            self.entities
                .iter()
                .filter(mine)
                .filter(|e| e.kind == kind)
                .count()
        };
        let prophet = self
            .entities
            .iter()
            .filter(mine)
            .find(|e| e.kind == EntityKind::Prophet);
        let Some(prophet) = prophet else {
            let temple = self
                .entities
                .iter()
                .filter(mine)
                .find(|e| e.kind == EntityKind::Temple && e.queue.is_empty())
                .map(|e| e.id);
            let mut spare = self.players[usize::from(seat)].stock;
            let age = self
                .advancement(seat)
                .filter(|age| age.remaining.is_none())
                .map_or(Stock::default(), |age| age.price);
            if let Some(building_id) = temple
                && count(EntityKind::Priest) >= AI_PRIESTS
                && spare.deduct(age)
                && spare.can_afford(prophet_cost())
            {
                let _ = self.command(
                    seat,
                    super::Command::Train {
                        building_id,
                        kind: EntityKind::Prophet,
                    },
                );
            }
            return;
        };
        if prophet.cooldown > 0
            || prophet.order != EntityOrder::Idle
            || prophet.power.unwrap_or_default() < Spell::Plague.cost()
        {
            return;
        }
        let team = self.players[usize::from(seat)].team;
        let shelters = self.shelters();
        let unit_id = prophet.id;
        let target = self
            .visible_entities(seat, prophet.body_id)
            .into_iter()
            .filter_map(|id| {
                let e = self.entity(id)?;
                let hostile = self.players[usize::from(e.owner?)].team != team;
                let crowded = self.entities.iter().filter(mine).any(|own| {
                    own.kind.is_mobile()
                        && self
                            .surface_distance(own.id, id)
                            .is_some_and(|d| d < 2. * Spell::Plague.radius())
                });
                (hostile
                    && !crowded
                    && self.invocable(prophet, Spell::Plague, Some(id), e.up, &shelters))
                .then_some(())?;
                Some((self.surface_distance(unit_id, id)?, id))
            })
            .min_by(|a, b| a.0.total_cmp(&b.0).then(a.1.cmp(&b.1)));
        if let Some((_, id)) = target {
            let _ = self.order_invocation(seat, unit_id, Spell::Plague, Some(id), None);
        }
    }
}

pub(super) fn validate(snapshot: &SystemSnapshot) -> Option<()> {
    let active = snapshot.players.first()?.prophets;
    if snapshot
        .players
        .iter()
        .any(|p| p.prophets != active || p.prophets && !p.clergy)
        || !active && !snapshot.calamities.is_empty()
    {
        return None;
    }
    for field in &snapshot.calamities {
        let volcano = field.spell == Spell::Volcano;
        let pulses = disaster_stat(field.spell.index(), 2) - u32::from(!volcano);
        let body = snapshot
            .bodies
            .iter()
            .find(|b| b.id == field.body_id)?
            .body()?;
        body.pose(field.up, default_tangent(field.up))?;
        if field.spell.targeted()
            || field.spell == Spell::Malaria
            || usize::from(field.owner) >= snapshot.players.len()
            || !(1..=pulses).contains(&field.left)
            || !(snapshot.tick + 1..=snapshot.tick + 10).contains(&field.next)
        {
            return None;
        }
    }
    snapshot
        .entities
        .iter()
        .chain(snapshot.transfers.iter().flat_map(|t| &t.passengers))
        .all(|e| valid(e, &snapshot.players, active))
        .then_some(())
}

fn valid(e: &Entity, players: &[PlayerState], active: bool) -> bool {
    let prophet = e.kind == EntityKind::Prophet;
    if !active {
        return !prophet
            && e.power.is_none()
            && e.burning.is_none()
            && e.affliction.is_none()
            && !matches!(e.order, EntityOrder::Invoke { .. });
    }
    let Some(player) = e.owner.and_then(|seat| players.get(usize::from(seat))) else {
        return !prophet && e.burning.is_none() && e.affliction.is_none();
    };
    let clock = match e.order {
        EntityOrder::Invoke {
            spell,
            target_id,
            ticks_left,
            ..
        } => {
            prophet
                && (1..=faith_delay(true)).contains(&ticks_left)
                && ticks_left <= e.cooldown
                && spell.targeted() == target_id.is_some()
        }
        _ => true,
    };
    clock
        && e.power.is_some() == prophet
        && e.power.unwrap_or_default() <= ENERGY
        && (!prophet
            || e.max_hp == player.prophet_hp()
                && e.hp <= e.max_hp
                && e.cooldown <= faith_delay(true) + faith_recovery(true, false))
        && e.burning
            .is_none_or(|left| flammable(e) && (1..fire_clock()).contains(&left))
        && e.affliction.is_none_or(|a| {
            susceptible(e)
                && matches!(a.spell, Spell::Malaria | Spell::Plague)
                && (1..=affliction_ticks(a.spell.index())).contains(&a.left)
        })
        && (e.kind == EntityKind::Temple || e.queue.iter().all(|job| job.kind != JobKind::Prophet))
}

/// Energy of a fresh recruit.
pub(super) fn first_power(kind: EntityKind) -> Option<u32> {
    (kind == EntityKind::Prophet).then_some(ENERGY)
}
