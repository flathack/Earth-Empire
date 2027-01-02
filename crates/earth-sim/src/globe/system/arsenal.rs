//! Archery range and stable on the globe (#641). Rosters, prices, speeds and
//! damage come from the tables that the rectangular maps use. Matches from
//! before this revision keep barracks, raw attack values and one seat each.
use super::workshop::{SIEGE, WORKSHOP, machine};
use super::{
    Command, Entity, EntityKind, EntityOrder, EpochProfile, JobKind, PlayerState, Stock, System,
};
use crate::{
    damage::{
        Rounding,
        profile::{Combatant, Matchup},
    },
    navigation::speed::troop_speed,
    stable::stable_field,
    troops::{Price, Troop, troop},
};

pub(super) const ARCHERY: [u32; 10] = [207, 10, 296, 277, 12, 15, 96, 16, 17, 11];
pub(super) const STABLE: [u32; 10] = [136, 137, 13, 138, 139, 236, 312, 513, 311, 2];
/// The war elephant also hits everyone close to its feet.
pub(super) const ELEPHANT: u32 = 13;
const TRAMPLE: u32 = 3;
/// Computer players keep this many riders and archers ready on each body.
const AI_SQUAD: usize = 3;

/// Cavalry lives in its own table. Present it like every other troop.
pub(super) fn gear(object: u32, expansion: bool) -> Option<Troop> {
    if SIEGE.contains(&object) {
        return machine(object);
    }
    if !STABLE.contains(&object) {
        return troop(object, expansion);
    }
    let field = |i| stable_field(object, i);
    let whole = |i| field(i) as u32;
    Some(Troop {
        from: whole(0),
        to: whole(1),
        price: Price::FoodGold(whole(2), whole(3)),
        ticks: whole(4),
        hp: whole(5),
        attack: whole(6),
        range: field(7),
        interval: field(8),
        population: whole(12),
        upgrade: (whole(10) != 0)
            .then(|| (whole(10), Price::FoodGold(whole(11), whole(11)), whole(16))),
    })
}

/// The building that trains and improves a combat object.
pub fn home(object: u32) -> EntityKind {
    if ARCHERY.contains(&object) {
        EntityKind::Archery
    } else if STABLE.contains(&object) {
        EntityKind::Stable
    } else if SIEGE.contains(&object) {
        EntityKind::Workshop
    } else {
        EntityKind::Barracks
    }
}

/// Inclusive ages in which a new site of this kind may be founded.
pub fn site_ages(kind: EntityKind) -> (u8, u8) {
    match kind {
        EntityKind::Archery => (2, 6),
        EntityKind::Stable => (stable_field(64, 0) as u8, stable_field(64, 1) as u8),
        EntityKind::Workshop => (4, 15),
        EntityKind::Granary | EntityKind::Farm | EntityKind::Hospital | EntityKind::University => {
            (3, 15)
        }
        _ => (1, 15),
    }
}

/// Animals and wheels do not use the quicker pace of people on foot.
pub(super) fn mounted(object: u32) -> bool {
    STABLE.contains(&object) || SIEGE.contains(&object) || matches!(object, 277 | 12 | 11)
}

pub(super) fn combat_object(e: &Entity) -> u32 {
    match e.kind {
        EntityKind::Villager => 32,
        EntityKind::Soldier => e.troop.unwrap_or(20),
        EntityKind::TownCentre => 35,
        EntityKind::House => 37,
        EntityKind::Farm => 42,
        EntityKind::Granary => 52,
        EntityKind::Archery => 54,
        EntityKind::Stable => 64,
        EntityKind::Hospital => 62,
        EntityKind::University => 60,
        EntityKind::Temple => 39,
        EntityKind::Priest => 1,
        EntityKind::Prophet => 216,
        EntityKind::Workshop => WORKSHOP,
        kind if kind.is_wonder() => kind.wonder_object(),
        _ => 34,
    }
}

impl PlayerState {
    /// Room that one recruit or unit takes up.
    pub fn seats(&self, object: Option<u32>) -> usize {
        object
            .filter(|_| self.arsenal)
            .and_then(|id| gear(id, self.profile.expansion()))
            .map_or(1, |u| u.population as usize)
    }

    /// The best recruit of an archery range or stable in this age.
    fn finest(&self, site: EntityKind) -> Option<u32> {
        let worth = |id| {
            gear(id, self.profile.expansion())
                .map_or(0., |u| f64::from(u.hp) * f64::from(u.attack) / u.interval)
        };
        self.offers()
            .into_iter()
            .filter(|o| !o.upgrade && home(o.object) == site)
            .map(|o| o.object)
            // Rams cannot defend a camp. They only harm buildings.
            .filter(|o| !matches!(o, 102 | 287))
            .max_by(|&a, &b| worth(a).total_cmp(&worth(b)).then(b.cmp(&a)))
    }

    pub(super) fn default_recruit(&self, site: EntityKind) -> Option<u32> {
        match site {
            EntityKind::Archery | EntityKind::Stable | EntityKind::Workshop => self.finest(site),
            _ => self.main_unit(),
        }
    }
}

impl System {
    pub fn with_arsenal(mut self, enabled: bool) -> Option<Self> {
        if !enabled {
            return Some(self);
        }
        if self.tick != 0 || self.players.iter().any(|p| p.infantry.is_none()) {
            return None;
        }
        for p in &mut self.players {
            p.arsenal = true;
            p.infantry = Some(p.starting_unlocks());
        }
        Some(self)
    }

    pub fn arsenal(&self) -> bool {
        self.players.first().is_some_and(|p| p.arsenal)
    }

    /// Base metres per tick and the pace that applies to this unit.
    pub(super) fn gait(&self, e: &Entity) -> (f64, u32) {
        let pace = if self.quick_walk {
            3
        } else if self.revised_tempo {
            2
        } else {
            u32::from(self.brisk_walk)
        };
        match e.troop.filter(|_| self.arsenal()) {
            Some(id) => (
                troop_speed(id, 5, None, 0, [0; 4]),
                if mounted(id) { 0 } else { pace },
            ),
            None => (
                e.owner
                    .and_then(|seat| {
                        let player = &self.players[usize::from(seat)];
                        match e.kind {
                            EntityKind::Villager => player.villager_speed(),
                            EntityKind::Priest => Some(player.priest_speed()),
                            EntityKind::Prophet => Some(player.prophet_speed()),
                            _ => None,
                        }
                    })
                    .unwrap_or_else(|| e.speed()),
                pace,
            ),
        }
    }

    /// Points of one hit before the event is applied.
    pub(super) fn strike_points(&self, attacker: &Entity, target: &Entity, morale: u32) -> i32 {
        let morale = f64::from(if target.kind.is_mobile() { morale } else { 0 });
        if !self.arsenal() {
            return Rounding::Nearest.after_morale(f64::from(attacker.attack_power()), morale)
                as i32;
        }
        let side = |e| Combatant {
            object: combat_object(e),
            ..Combatant::default()
        };
        Matchup {
            attacker: side(attacker),
            target: side(target),
            expansion: self.players[0].profile == EpochProfile::Expansion,
            attack_override: attacker
                .owner
                .filter(|_| attacker.kind == EntityKind::Villager)
                .and_then(|seat| self.players[usize::from(seat)].villager_attack()),
            armor_override: None,
            extra_armor: 0.,
            morale,
            morale_limit: 10.,
            rounding: Rounding::Nearest,
            height_probe: None,
            status_probe: false,
            computer_percent: 100,
        }
        .damage() as i32
    }

    pub(super) fn can_harm(&self, attacker: &Entity, target: &Entity) -> bool {
        self.strike_points(attacker, target, 0) > 0
    }

    /// Everyone else under the feet of an elephant, in stable entity order.
    pub(super) fn trampled(&self, attacker: &Entity, primary: u32) -> Vec<u32> {
        if attacker.troop != Some(ELEPHANT) || !self.arsenal() {
            return vec![];
        }
        let Some(here) = self
            .body(attacker.body_id)
            .and_then(|body| attacker.pose(body))
        else {
            return vec![];
        };
        self.entities
            .iter()
            .filter(|e| {
                e.hp > 0
                    && e.body_id == attacker.body_id
                    && e.id != primary
                    && e.owner.is_some()
                    && e.owner != attacker.owner
            })
            .filter(|e| {
                e.pose(here.body())
                    .and_then(|p| here.distance(p))
                    .is_some_and(|d| crate::stable::trample_reaches(TRAMPLE, 0., 0., d, 0.))
            })
            .map(|e| e.id)
            .collect()
    }

    /// The next site a computer player still lacks at home.
    pub(super) fn missing_arsenal(&self, seat: u8) -> Option<EntityKind> {
        let player = &self.players[seat as usize];
        if !player.arsenal {
            return None;
        }
        [
            EntityKind::Archery,
            EntityKind::Stable,
            EntityKind::Hospital,
            EntityKind::Workshop,
            EntityKind::University,
            EntityKind::Temple,
        ]
            .into_iter()
            // Nobody quarries for these three, so they wait for spare stone.
            .filter(|kind| {
                match kind {
                    EntityKind::Hospital | EntityKind::University | EntityKind::Temple => {
                        player.knows(*kind) && player.stock.stone >= kind.cost().stone
                    }
                    EntityKind::Workshop => player.workshop,
                    _ => true,
                }
            })
            .find(|&kind| {
                let (from, to) = site_ages(kind);
                (from..=to).contains(&player.epoch)
                    && !self.entities.iter().any(|e| {
                        e.owner == Some(seat)
                            && e.hp > 0
                            && e.body_id == 0
                            && (e.kind == kind
                                || matches!(e.order, EntityOrder::FoundBuilding { kind: k, .. } if k == kind))
                    })
            })
    }

    /// Fill one squad per site. The next age stays affordable.
    pub(super) fn drill_squads(&mut self, seat: u8) {
        let sites: Vec<_> = self
            .entities
            .iter()
            .filter(|e| {
                e.owner == Some(seat)
                    && e.hp > 0
                    && e.queue.is_empty()
                    && matches!(
                        e.kind,
                        EntityKind::Archery | EntityKind::Stable | EntityKind::Workshop
                    )
            })
            .map(|e| (e.id, e.kind, e.body_id))
            .collect();
        for (id, kind, body) in sites {
            let player = &self.players[seat as usize];
            let mut spare = player.stock;
            if let Some(age) = self.advancement(seat)
                && age.remaining.is_none()
                && !spare.deduct(age.price)
            {
                continue;
            }
            let ours = |object: Option<u32>| object.is_some_and(|o| home(o) == kind);
            let ready = self
                .entities
                .iter()
                .filter(|e| e.owner == Some(seat) && e.hp > 0 && e.body_id == body)
                .map(|e| {
                    usize::from(ours(e.troop))
                        + e.queue
                            .iter()
                            .filter(|j| j.kind == JobKind::Soldier && ours(j.troop))
                            .count()
                })
                .sum::<usize>();
            let offers = player.offers();
            let affordable = |cost: Stock| spare.can_afford(cost);
            if ready < AI_SQUAD {
                let best = player.finest(kind);
                if offers
                    .iter()
                    .any(|o| Some(o.object) == best && !o.upgrade && affordable(o.cost))
                {
                    let _ = self.command(
                        seat,
                        Command::Train {
                            building_id: id,
                            kind: EntityKind::Soldier,
                        },
                    );
                }
            } else if let Some(offer) = offers.iter().find(|o| {
                o.upgrade
                    && home(o.object) == kind
                    && affordable(o.cost)
                    && !self.upgrade_pending(seat, o.object)
            }) {
                let _ = self.order_infantry(seat, id, offer.object, true, false);
            }
        }
    }
}
