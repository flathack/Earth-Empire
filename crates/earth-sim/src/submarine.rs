//! Attack submarines only. Ballistic missile boats use a separate weapon and tech line.
pub(crate) const SPEED: u32 = 65;
const RELOAD_SECONDS: f64 = 6.;
use crate::{
    ballistics,
    civilization::civ_ferry,
    damage::{Hit, Rounding},
    fishing, forts, navy,
};

/// Free matches only. Terrain checks use the same unrounded bank point
/// and navigable water exit as a fishing dock.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn yard_available(revision: u32, epoch: u32, expansion: bool) -> bool {
    matches!(revision, 1 | 2) && (10..=14 + u32::from(expansion)).contains(&epoch)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn yard_wood() -> u32 {
    225
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn yard_ticks() -> u32 {
    45_000 / 500
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn yard_hp(building_codes: bool) -> u32 {
    // Group 50 only. The earlier group 8 upgrades never affect object 65.
    if building_codes { 15_000 } else { 10_000 }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn yard_sight() -> u32 {
    3
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Hull {
    pub object: u32,
    pub epoch: u32,
    pub hp: u32,
    pub attack: u32,
    pub range: u32,
    pub sight: u32,
    pub arrow_pierce: u32,
    upgrade_cost: u32,
}

#[rustfmt::skip]
const HULLS:[Hull;3]=[
    Hull{object:250,epoch:10,hp:1000,attack:130,range:7,sight:8,arrow_pierce:0,upgrade_cost:0},
    Hull{object:131,epoch:12,hp:1350,attack:200,range:8,sight:9,arrow_pierce:0,upgrade_cost:75},
    Hull{object:132,epoch:14,hp:1900,attack:250,range:8,sight:9,arrow_pierce:50,upgrade_cost:80},
];

#[derive(Debug, PartialEq)]
pub struct Order {
    pub hull: Hull,
    /// Equal amounts of wood and iron.
    pub each: u32,
    pub ticks: u32,
}

/// Training keeps the researched hull even after crossing an age boundary.
/// A refit may only advance one tier. No discount on research orders.
pub fn order(epoch: u32, expansion: bool, level: u32, refit: bool, third: u32) -> Option<Order> {
    let index = level.checked_add(u32::from(refit))?;
    let mut hull = *HULLS.get(index as usize)?;
    if !(hull.epoch..=14 + u32::from(expansion)).contains(&epoch) {
        return None;
    }
    hull.hp = civ_ferry(third, 3, hull.hp);
    let (each, ticks) = if refit {
        (hull.upgrade_cost, 180)
    } else {
        (civ_ferry(third, 1, 190), civ_ferry(third, 0, 160))
    };
    Some(Order { hull, each, ticks })
}

/// Incoming attacks on family 7 and outgoing torpedoes (class 18).
/// Class 64 is only present in the expansion roster.
pub(crate) fn percent(class: u32, family: u32, expansion: bool) -> u32 {
    match (class, family) {
        (64, 7) if expansion => 100,
        (1 | 9 | 18 | 44, 7) | (18, 9 | 47 | 50) => 100,
        (18, 21 | 43) => 350,
        (26, 7) => 20,
        _ => 0,
    }
}

/// Provisional scenario rule: eligible observers use their own sight radius.
/// The caller supplies only living, completed, friendly observers. No terrain
/// exploration bit or surface scout alone can expose a submerged target.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn sub_detects(observer: u32, sight: f64, dx: f64, dz: f64) -> bool {
    let eligible = matches!(observer, 51 | 290 | forts::TOWER_OBJECT)
        || HULLS.iter().any(|h| h.object == observer)
        || (0..navy::frigate_count()).any(|i| navy::frigate_object(i) == observer);
    eligible
        && sight.is_finite()
        && sight > 0.
        && dx.is_finite()
        && dz.is_finite()
        && (dx * dx + dz * dz).is_finite()
        && dx * dx + dz * dz <= sight * sight
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Action {
    Drop,
    Approach,
    Reload,
    Fire(f64),
}

/// A lost contact clears pursuit immediately. Reloading does not prevent
/// closing the distance to a visible hostile vessel.
impl Hull {
    pub fn action(
        self,
        contact: bool,
        family: u32,
        distance: f64,
        cooldown: u32,
        missile_armor: f64,
    ) -> Action {
        let scale = percent(18, family, false);
        if !contact
            || scale == 0
            || !distance.is_finite()
            || distance < 0.
            || !missile_armor.is_finite()
            || missile_armor < 0.
        {
            return Action::Drop;
        }
        if distance > f64::from(self.range) {
            return Action::Approach;
        }
        if cooldown > 0 {
            return Action::Reload;
        }
        Action::Fire(
            Hit {
                attack: self.attack.into(),
                armor: missile_armor,
                weapon: 5,
                target_weapon: 5,
                family_percent: scale,
                morale: 0.,
                morale_limit: 10.,
                rounding: Rounding::Nearest,
                height_probe: None,
                status_probe: false,
                computer_percent: 100,
            }
            .damage(),
        )
    }

    pub fn approach(self, from: [f64; 2], to: [f64; 2], third: u32) -> [f64; 3] {
        fishing::river_step(
            from[0],
            from[1],
            to[0],
            to[1],
            self.range.into(),
            civ_ferry(third, 2, SPEED),
        )
    }
}

/// Stable WASM fields for the host's object catalogue and private rule audit.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn sub_field(level: u32, field: u32) -> u32 {
    let Some(h) = HULLS.get(level as usize) else {
        return 0;
    };
    match field {
        0 => h.object,
        1 => h.epoch,
        2 => h.hp,
        3 => h.attack,
        4 => h.range,
        5 => h.sight,
        6 => h.arrow_pierce,
        7 => ballistics::reload_ticks(RELOAD_SECONDS),
        8 => SPEED,
        _ => 0,
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn sub_quote(
    epoch: u32,
    expansion: bool,
    level: u32,
    refit: bool,
    third: u32,
    field: u32,
) -> u32 {
    let Some(job) = order(epoch, expansion, level, refit, third) else {
        return 0;
    };
    match field {
        0 => job.hull.object,
        1 => job.each,
        2 => job.ticks,
        3 => job.hull.hp,
        _ => 0,
    }
}

/// Live server state for a pursuit on the fixed river. A caller must clear
/// its attack order on Drop, and owns damage application and wreck handling.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Hunter {
    pub hull: Hull,
    pub position: [f64; 2],
    pub cooldown: u32,
    pub third: u32,
}

#[derive(Clone, Copy, Debug)]
pub struct Contact {
    pub position: [f64; 2],
    pub family: u32,
    pub missile_armor: f64,
}

impl Hunter {
    pub fn step(&mut self, hostile: Option<Contact>) -> Action {
        self.cooldown = self.cooldown.saturating_sub(1);
        let Some(target) = hostile else {
            return Action::Drop;
        };
        let [x, z] = self.position;
        let [tx, tz] = target.position;
        if !fishing::boat_water(x, z) || !fishing::boat_water(tx, tz) || x.signum() != tx.signum() {
            return Action::Drop;
        }
        let (dx, dz) = (tx - x, tz - z);
        let visible =
            target.family != 7 || sub_detects(self.hull.object, self.hull.sight.into(), dx, dz);
        let action = self.hull.action(
            visible,
            target.family,
            (dx * dx + dz * dz).sqrt(),
            self.cooldown,
            target.missile_armor,
        );
        match action {
            Action::Fire(_) => self.cooldown = ballistics::reload_ticks(RELOAD_SECONDS),
            Action::Approach => {
                let [x, z, _] = self
                    .hull
                    .approach(self.position, target.position, self.third);
                self.position = [x, z];
            }
            _ => {}
        }
        action
    }
}

/// One fixed-river tick for a known hostile contact. Family zero clears
/// the target. Results are consumed synchronously, before the next call.
#[cfg(target_arch = "wasm32")]
#[unsafe(no_mangle)]
pub extern "C" fn hunter_step(
    level: u32,
    third: u32,
    x: f64,
    z: f64,
    cooldown: u32,
    family: u32,
    tx: f64,
    tz: f64,
    armor: f64,
) -> *const f64 {
    use std::cell::Cell;
    thread_local! {static OUTPUT: Cell<[f64;5]>=const {Cell::new([0.;5])};}
    let Some(&hull) = HULLS.get(level as usize) else {
        return std::ptr::null();
    };
    let mut hunter = Hunter {
        hull,
        position: [x, z],
        cooldown,
        third,
    };
    let contact = (family != 0).then_some(Contact {
        position: [tx, tz],
        family,
        missile_armor: armor,
    });
    let (action, damage) = match hunter.step(contact) {
        Action::Drop => (0., 0.),
        Action::Approach => (1., 0.),
        Action::Reload => (2., 0.),
        Action::Fire(points) => (3., points),
    };
    OUTPUT.with(|buf| {
        buf.set([
            hunter.position[0],
            hunter.position[1],
            hunter.cooldown.into(),
            action,
            damage,
        ]);
        buf.as_ptr().cast()
    })
}

/// Same action tags as surface ships. Route planning uses the active map,
/// hit resolution uses the common damage table including target armour.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn hunter_action(
    level: u32,
    dx: f64,
    dz: f64,
    visible: bool,
    cooldown: u32,
    family: u32,
) -> u32 {
    let Some(hull) = HULLS.get(level as usize) else {
        return 0;
    };
    match hull.action(visible, family, (dx * dx + dz * dz).sqrt(), cooldown, 0.) {
        Action::Drop => 0,
        Action::Approach => 1,
        Action::Reload => 2,
        Action::Fire(_) => 3,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn yard_needs_a_supported_age_and_cannot_hold_a_defeated_seat() {
        for expansion in [false, true] {
            for epoch in 0..=16 {
                assert_eq!(
                    yard_available(1, epoch, expansion),
                    (10..=14).contains(&epoch) || epoch == 15 && expansion
                );
                assert!(!yard_available(0, epoch, expansion));
                assert!(!yard_available(3, epoch, expansion));
            }
        }
        assert!(!crate::victory::sustains_side(65, false));
    }

    #[test]
    fn yard_orders_require_consecutive_research() {
        for expansion in [false, true] {
            assert!(order(9, expansion, 0, false, 0).is_none());
            assert!(order(11, expansion, 0, true, 0).is_none());
            assert!(order(13, expansion, 1, true, 0).is_none());
            assert!(order(14, expansion, 2, true, 0).is_none());
            assert!(order(14, expansion, u32::MAX, true, 0).is_none());
            assert_eq!(order(15, expansion, 2, false, 0).is_some(), expansion);
            let base = order(14, expansion, 0, false, 0).unwrap();
            assert_eq!((base.hull.object, base.each, base.ticks), (250, 190, 160));
            let bonus = order(14, expansion, 0, false, 15 << 14).unwrap();
            assert!(
                bonus.each < base.each && bonus.ticks < base.ticks && bonus.hull.hp > base.hull.hp
            );
            for (tier, cost) in [(0, 75), (1, 80)] {
                let upgrade = order(14, expansion, tier, true, 15 << 14).unwrap();
                assert_eq!((upgrade.each, upgrade.ticks), (cost, 180));
                assert_eq!(
                    upgrade.hull,
                    order(14, expansion, tier + 1, false, 15 << 14)
                        .unwrap()
                        .hull
                );
            }
        }
    }

    #[test]
    fn contact_is_lost_outside_sight_or_across_the_ford() {
        let mut hunter = Hunter {
            hull: HULLS[0],
            position: [10., 0.],
            third: 0,
            cooldown: 0,
        };
        let mut sub = Contact {
            position: [18., 0.],
            family: 7,
            missile_armor: 0.,
        };
        assert_eq!(hunter.step(Some(sub)), Action::Approach);
        assert!(hunter.position[0] > 10.);
        let last = hunter.position;
        sub.position = [19., 0.];
        assert_eq!(hunter.step(Some(sub)), Action::Drop);
        sub.position = [-10., 0.];
        sub.family = 9;
        assert_eq!(hunter.step(Some(sub)), Action::Drop);
        assert_eq!(hunter.position, last);
        assert!(!sub_detects(108, 20., 0., 0.));
        assert!(sub_detects(forts::TOWER_OBJECT, 5., 3., 4.));
        assert!(!sub_detects(290, 5., 3., 4.001));
        assert!(!sub_detects(51, 6., f64::NAN, 0.));
    }

    #[test]
    fn closing_reload_and_sinking_are_deterministic() {
        let mut hunter = Hunter {
            hull: HULLS[0],
            position: [10., 0.],
            third: 0,
            cooldown: 0,
        };
        let target = Contact {
            position: [18., 0.],
            family: 9,
            missile_armor: 0.,
        };
        let mut shots = vec![];
        let mut hp = 220_f64;
        for tick in 1..=30 {
            if let Action::Fire(points) = hunter.step(Some(target)) {
                hp = (hp - points).max(0.);
                shots.push((tick, hp));
                if hp == 0. {
                    break;
                }
            }
        }
        assert_eq!(shots, [(5, 90.), (17, 0.)]);
        assert_eq!(hunter.step(None), Action::Drop);
        assert_eq!(hunter.cooldown, 11);
        assert_eq!(hunter.hull.action(true, 21, 7., 0, 5.), Action::Fire(450.));
        assert_eq!(hunter.hull.action(true, 3, 7., 0, 0.), Action::Drop);
    }
}
