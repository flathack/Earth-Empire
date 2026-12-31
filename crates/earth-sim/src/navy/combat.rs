//! One authoritative naval attack tick. The host resolves live hostile contacts
//! in entity order. Never supply the remembered location of a lost contact.
use super::{
    frigate_armour, frigate_attack, frigate_civ_action, frigate_class, frigate_count,
    frigate_family, frigate_object, frigate_range, frigate_reload, frigate_weapon, raft_remaining,
};
use crate::{
    civilization::civ_frigate,
    damage::{Hit, Rounding, damage_percent},
    submarine::{self, HULLS},
};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Vessel {
    Civilian,
    Frigate(u32),
    Hunter(u32),
}

impl Vessel {
    pub(super) fn valid(self) -> bool {
        match self {
            Self::Civilian => true,
            Self::Frigate(i) => i < frigate_count(),
            Self::Hunter(i) => (i as usize) < HULLS.len(),
        }
    }

    fn family(self) -> u32 {
        match self {
            Self::Civilian => 9,
            Self::Frigate(i) => frigate_family(i),
            Self::Hunter(_) => 7,
        }
    }

    fn armor(self, weapon: u32) -> u32 {
        match self {
            Self::Frigate(i) => frigate_armour(i, weapon),
            Self::Hunter(i) if matches!(weapon, 1 | 2) => HULLS[i as usize].arrow_pierce,
            _ => 0,
        }
    }

    pub(super) fn frigate_damage(self, level: u32, third: u32) -> f64 {
        // Fishing and transport refits always use combat object 108.
        let (object, target_weapon) = match self {
            Self::Civilian => (108, 5),
            Self::Frigate(i) => (frigate_object(i), frigate_weapon(i)),
            Self::Hunter(i) => (HULLS[i as usize].object, 5),
        };
        let weapon = frigate_weapon(level);
        Hit {
            attack: civ_frigate(third, 3, frigate_attack(level)),
            armor: self.armor(weapon).into(),
            weapon: weapon as u8,
            target_weapon: target_weapon as u8,
            // Frigates use class 1 in both editions.
            family_percent: damage_percent(
                frigate_class(level),
                self.family(),
                object,
                false,
                false,
            ),
            morale: 0.,
            morale_limit: 10.,
            rounding: Rounding::Nearest,
            height_probe: None,
            status_probe: false,
            computer_percent: 100,
        }
        .damage()
    }
}

#[derive(Clone, Copy, Debug)]
pub struct Contact {
    pub vessel: Vessel,
    pub offset: [f64; 2],
    pub hp: f64,
}

#[derive(Debug, PartialEq)]
pub enum Action {
    Drop,
    Pursue(f64),
    Reload,
    Fire { remaining: f64 },
}

#[derive(Debug, PartialEq)]
pub struct Step {
    pub cooldown: u32,
    pub action: Action,
}

/// A closing ship cannot shoot until the following tick. Preserve the
/// diagonal approach margin used by saved matches on both kinds of map.
pub fn tick(
    revision: u32,
    boat: Vessel,
    third: u32,
    cooldown: u32,
    target: Option<Contact>,
) -> Step {
    tick_at_bow(revision, boat, third, cooldown, target, false)
}
fn tick_at_bow(
    revision: u32,
    boat: Vessel,
    third: u32,
    cooldown: u32,
    target: Option<Contact>,
    ocean: bool,
) -> Step {
    let cooldown = cooldown.saturating_sub(1);
    let hold = |action| Step { cooldown, action };
    let Some(Contact {
        vessel,
        offset: [dx, dz],
        hp,
    }) = target
    else {
        return hold(Action::Drop);
    };
    if !dx.is_finite()
        || !dz.is_finite()
        || !matches!(revision, 1..=3)
        || !boat.valid()
        || !vessel.valid()
        || !hp.is_finite()
        || hp <= 0.
    {
        return hold(Action::Drop);
    }
    let pursue = |range: f64| hold(Action::Pursue(range - 1e-8));
    let (reload, remaining) = match boat {
        Vessel::Civilian => return hold(Action::Drop),
        Vessel::Frigate(i) => {
            let range = frigate_range(i) as u32;
            match frigate_civ_action(i, dx, dz, true, cooldown, third) {
                1 => return pursue(civ_frigate(third, 4, range)),
                2 => return hold(Action::Reload),
                3 => {}
                _ => return hold(Action::Drop),
            }
            let left = if revision == 1 {
                raft_remaining(hp)
            } else {
                (hp - vessel.frigate_damage(i, third)).max(0.)
            };
            (frigate_reload(i), left)
        }
        Vessel::Hunter(i) => {
            let hull = HULLS[i as usize];
            let bow = if ocean { submarine::hunter_bow(i) } else { 0. };
            match hull.action(
                true,
                vessel.family(),
                (dx * dx + dz * dz).sqrt().max(bow) - bow,
                cooldown,
                vessel.armor(5).into(),
            ) {
                submarine::Action::Drop => return hold(Action::Drop),
                submarine::Action::Approach => return pursue(f64::from(hull.range) + bow),
                submarine::Action::Reload => return hold(Action::Reload),
                submarine::Action::Fire(points) => {
                    (submarine::sub_field(i, 7), (hp - points).max(0.))
                }
            }
        }
    };
    Step {
        cooldown: reload,
        action: Action::Fire { remaining },
    }
}

#[cfg(target_arch = "wasm32")]
#[unsafe(no_mangle)]
pub extern "C" fn naval_tick(
    revision: u32,
    hunter: bool,
    level: u32,
    third: u32,
    cooldown: u32,
    kind: u32,
    target_level: u32,
    dx: f64,
    dz: f64,
    hp: f64,
    ocean: bool,
) -> *const f64 {
    use std::cell::Cell;
    thread_local! {static OUTPUT: Cell<[f64;3]>=const{Cell::new([0.;3])};}
    let boat = if hunter {
        Vessel::Hunter(level)
    } else {
        Vessel::Frigate(level)
    };
    let target = match kind {
        1 => Some(Vessel::Civilian),
        2 => Some(Vessel::Frigate(target_level)),
        3 => Some(Vessel::Hunter(target_level)),
        _ => None,
    }
    .map(|vessel| Contact {
        vessel,
        offset: [dx, dz],
        hp,
    });
    let step = tick_at_bow(revision, boat, third, cooldown, target, ocean);
    let (tag, value) = match step.action {
        Action::Drop => (0., 0.),
        Action::Pursue(range) => (1., range),
        Action::Reload => (2., 0.),
        Action::Fire { remaining } => (if remaining == 0. { 4. } else { 3. }, remaining),
    };
    OUTPUT.with(|buf| {
        buf.set([step.cooldown.into(), tag, value]);
        buf.as_ptr().cast()
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use Vessel::{Civilian, Frigate, Hunter};

    fn contact(vessel: Vessel, x: f64, hp: f64) -> Option<Contact> {
        Some(Contact {
            vessel,
            offset: [x, 0.],
            hp,
        })
    }

    #[test]
    fn continental_range_is_measured_from_the_bow() {
        for i in 0..3 {
            let reach = submarine::hunter_bow(i) + f64::from(HULLS[i as usize].range);
            let fire =
                |x| tick_at_bow(3, Hunter(i), 0, 0, contact(Frigate(9), x, 1000.), true).action;
            assert!(matches!(fire(reach), Action::Fire { .. }));
            assert_eq!(fire(reach + 0.01), Action::Pursue(reach - 1e-8));
            assert_eq!(fire(f64::NAN), Action::Drop);
        }
    }

    #[test]
    fn exact_range_fires_after_decrement_and_preserves_partial_health() {
        let target = contact(Frigate(9), 8., 430.25);
        assert_eq!(
            tick(2, Hunter(1), 0, 1, target),
            Step {
                cooldown: 12,
                action: Action::Fire { remaining: 230.25 }
            }
        );
        assert_eq!(
            tick(2, Hunter(1), 0, 2, target),
            Step {
                cooldown: 1,
                action: Action::Reload
            }
        );
        assert_eq!(
            tick(2, Frigate(10), 0, 0, contact(Hunter(2), 8., 80.)).action,
            Action::Fire { remaining: 0. }
        );
    }

    #[test]
    fn range_bonus_and_diagonal_margin_apply_even_during_reload() {
        assert_eq!(
            tick(2, Frigate(0), 1 << 12, 3, contact(Civilian, 3.61, 100.)).action,
            Action::Pursue(3.6 - 1e-8)
        );
        assert_eq!(
            tick(2, Frigate(0), 1 << 12, 3, contact(Civilian, 3.6, 100.)).action,
            Action::Reload
        );
        assert_eq!(
            tick(2, Hunter(0), 0, 0, contact(Civilian, 7.0001, 100.)).action,
            Action::Pursue(7. - 1e-8)
        );
    }

    #[test]
    fn no_shot_after_contact_loss_or_invalid_hull() {
        for ship in [Frigate(0), Hunter(2)] {
            for target in [
                None,
                contact(Hunter(3), 1., 500.),
                contact(Frigate(11), 1., 500.),
                contact(Civilian, f64::NAN, 10.),
                contact(Civilian, 0., 0.),
                contact(Civilian, 0., f64::INFINITY),
            ] {
                assert_eq!(tick(2, ship, 0, 0, target).action, Action::Drop);
            }
            assert_eq!(tick(2, ship, 0, 3, None).cooldown, 2);
        }
        for ship in [Hunter(3), Frigate(11), Civilian] {
            assert_eq!(
                tick(2, ship, 0, 0, contact(Civilian, 1., 500.)).action,
                Action::Drop
            );
        }
    }

    #[test]
    fn original_raft_damage_precedes_civilization_bonuses() {
        let target = contact(Civilian, 1., 13.);
        assert_eq!(
            tick(1, Frigate(0), 1 << 11, 0, target).action,
            Action::Fire { remaining: 1. }
        );
        assert_eq!(
            tick(2, Frigate(0), 1 << 11, 0, target).action,
            Action::Fire { remaining: 0. }
        );
    }
}
