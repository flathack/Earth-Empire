//! Siege workshop on the globe. Machines, prices, ages and damage come from the
//! tables of the rectangular maps. Siege towers stay out until walls exist here.
use super::{
    Entity, EntityKind, System,
    arsenal::{ELEPHANT, mounted},
};
use crate::{
    ballistics::{after_blast, blast_divisor},
    siege::{
        siege_attack, siege_hp, siege_interval, siege_line, siege_price, siege_reach, siege_ticks,
    },
    troops::{Price, Troop},
};

/// The same order as the workshop menu of the rectangular maps.
pub(super) const SIEGE: [u32; 19] = [
    102, 287, 104, 105, 14, 144, 141, 107, 602, 603, 106, 142, 187, 143, 101, 91, 18, 248, 174,
];
pub(super) const WORKSHOP: u32 = 63;
const ELEPHANT_ARCHER: u32 = 11;

fn price(object: u32, upgrade: bool) -> Price {
    let [food, wood, gold, iron] = siege_price(object, upgrade);
    if food > 0 {
        Price::FoodGold(food, gold)
    } else if iron > 0 {
        Price::WoodIron(wood, iron)
    } else {
        Price::WoodGold(wood, gold)
    }
}

/// Present a machine like every other troop.
pub(super) fn machine(object: u32) -> Option<Troop> {
    let (from, to, previous) = siege_line(object)?;
    Some(Troop {
        from,
        to,
        price: price(object, false),
        ticks: siege_ticks(object, false),
        hp: siege_hp(object),
        attack: siege_attack(object),
        range: siege_reach(object),
        interval: f64::from(siege_interval(object)),
        population: 1,
        upgrade: (previous != 0)
            .then(|| (previous, price(object, true), siege_ticks(object, true))),
    })
}

impl System {
    pub fn with_workshop(mut self, enabled: bool) -> Option<Self> {
        if !enabled {
            return Some(self);
        }
        if self.tick != 0 || !self.arsenal() {
            return None;
        }
        for p in &mut self.players {
            p.workshop = true;
            p.infantry = Some(p.starting_unlocks());
        }
        Some(self)
    }

    /// Ground that a unit needs to stand without touching its neighbour.
    /// Matches from before the workshop let riders and people share a spot.
    pub(super) fn girth(&self, kind: EntityKind, troop: Option<u32>) -> f64 {
        match troop.filter(|_| self.workshop()) {
            Some(id) if SIEGE.contains(&id) => 1.75,
            Some(ELEPHANT | ELEPHANT_ARCHER) => 1.75,
            Some(id) if mounted(id) => 1.15,
            _ => kind.footprint(),
        }
    }

    pub fn workshop(&self) -> bool {
        self.players.first().is_some_and(|p| p.workshop)
    }

    /// Everyone else whom one hit also reaches, with the damage it does there.
    /// Elephants trample at their feet, shells burst around their target.
    pub(super) fn collateral(
        &self,
        attacker: &Entity,
        target: &Entity,
        level: impl Fn(u32) -> u32,
    ) -> Vec<(u32, i32)> {
        if attacker.troop == Some(ELEPHANT) {
            return self
                .trampled(attacker, target.id)
                .into_iter()
                .filter_map(|id| {
                    Some((
                        id,
                        self.strike_points(attacker, self.entity(id)?, level(id)),
                    ))
                })
                .collect();
        }
        let Some(object) = attacker.troop.filter(|_| self.workshop()) else {
            return vec![];
        };
        let Some((body, here)) = self
            .body(target.body_id)
            .and_then(|body| Some((body, target.pose(body)?)))
        else {
            return vec![];
        };
        // A weapon without splash would otherwise visit every entity in vain.
        if blast_divisor(object, true, false, 0., 0.) == 0 {
            return vec![];
        }
        self.entities
            .iter()
            .filter(|e| {
                e.hp > 0
                    && e.body_id == target.body_id
                    && e.id != target.id
                    && e.owner.is_some()
                    && e.owner != attacker.owner
            })
            .filter_map(|e| {
                let distance = here.distance(e.pose(body)?)?;
                let divisor = blast_divisor(object, true, false, distance, e.kind.footprint());
                let points = self.strike_points(attacker, e, level(e.id));
                (divisor > 0 && points > 0).then(|| {
                    let hp = e.hp as u32;
                    (e.id, (hp - after_blast(hp, points as u32, divisor)) as i32)
                })
            })
            .collect()
    }
}
