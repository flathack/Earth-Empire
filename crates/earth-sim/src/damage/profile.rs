//! Combat objects use a different namespace from training commands.
//! Power comes from the current roster or an explicit scenario override.
use super::{Hit, Rounding, damage_percent};
use crate::{
    attributes::attribute_value,
    civilization::civ_troop_stat_full,
    forts::{GATE_OBJECT, TOWER_OBJECT, WALL_OBJECT},
    gunnery, navy, stable,
    strategists::strategist_stat,
    submarine::sub_field,
    warriors,
};

const SHOCK: u8 = 0;
const ARROW: u8 = 1;
const PIERCE: u8 = 2;
const GUN: u8 = 3;
const LASER: u8 = 4;
const MISSILE: u8 = 5;

struct Profile {
    power: u32,
    class: Option<u32>,
    family: u32,
    weapon: u8,
    armor: [u32; 6],
    field_gun: bool,
}

fn profile(object: u32) -> Option<Profile> {
    // Armor order follows the six weapon codes above. A target-only
    // profile is distinct from the valid attack class zero.
    let (class, family, weapon, armor) = match object {
        102 | 287 => (Some(19), 30, SHOCK, [0; 6]),
        103 | 308 => (None, 30, SHOCK, [0; 6]),
        14 => (Some(10), 39, MISSILE, [0, 5, 4, 0, 0, 0]),
        144 => (Some(10), 39, MISSILE, [0, 5, 4, 12, 0, 0]),
        104 => (Some(6), 31, GUN, [0, 8, 6, 0, 0, 4]),
        105 => (Some(6), 31, GUN, [0, 13, 4, 17, 0, 4]),
        32 => (Some(38), 36, MISSILE, [0; 6]),
        1 => (None, 6, MISSILE, [0; 6]),
        216 => (None, 23, MISSILE, [0; 6]),
        108 => (None, 9, MISSILE, [0; 6]),
        34 | 35 | 36 | 37 | 39 | 41 | 42 | 43 | 52 | 54 | 58 | 59 | 60 | 62 | 63 | 64 | 65 | 66
        | 245 | 266 | 275 | 658 | WALL_OBJECT | TOWER_OBJECT | GATE_OBJECT => {
            (None, 3, GUN, [0; 6])
        }
        170 => (Some(0), 23, SHOCK, [0, 2, 2, 0, 0, 0]),
        20 => (Some(48), 13, SHOCK, [0, 1, 0, 0, 0, 0]),
        21 => (Some(48), 13, SHOCK, [0, 4, 0, 0, 0, 0]),
        22 | 23 => (Some(48), 13, SHOCK, [0, 6, 0, 0, 0, 0]),
        24 => (Some(53), 40, PIERCE, [2, 0, 0, 0, 0, 0]),
        25 => (Some(53), 40, PIERCE, [3, 0, 0, 0, 0, 0]),
        26 => (Some(53), 40, PIERCE, [6, 0, 4, 0, 0, 0]),
        368 => (Some(17), 40, PIERCE, [4, 0, 0, 0, 0, 0]),
        262 => (Some(19), 31, GUN, [0; 6]),
        677 => (Some(46), 45, MISSILE, [0; 6]),
        678 => (Some(43), 13, SHOCK, [2, 4, 2, 0, 0, 0]),
        28..=30 => (Some(14), 12, GUN, [0, 0, 10, 0, 0, 0]),
        676 => (Some(56), 23, GUN, [0; 6]),
        673 | 674 => (Some(39), 23, GUN, [0; 6]),
        512 => (Some(25), 52, GUN, [0, 0, 0, 10, 0, 0]),
        679 => (Some(50), 23, GUN, [0, 0, 10, 0, 0, 0]),
        152 | 219 => (Some(57), 23, GUN, [0; 6]),
        92 | 657 => (Some(52), 23, MISSILE, [0; 6]),
        121 => (Some(2), 38, GUN, [0, 0, 0, 9, 0, 0]),
        31 | 204 => (Some(32), 12, GUN, [0; 6]),
        149 => (Some(45), 23, GUN, [0; 6]),
        19 => (Some(7), 32, MISSILE, [0, 0, 0, 8, 0, 0]),
        150 | 151 => (Some(32), 12, LASER, [0; 6]),
        788 => (Some(32), 12, LASER, [0, 0, 0, 5, 5, 5]),
        207 => (Some(21), 29, ARROW, [0, 0, 2, 0, 0, 0]),
        10 => (Some(21), 29, ARROW, [0, 1, 3, 0, 0, 0]),
        15 => (Some(21), 29, ARROW, [0, 2, 7, 0, 0, 0]),
        17 => (Some(21), 29, ARROW, [0, 3, 7, 0, 0, 0]),
        296 => (Some(21), 10, PIERCE, [4, 0, 0, 0, 0, 0]),
        96 => (Some(21), 10, PIERCE, [5, 0, 0, 0, 0, 0]),
        12 => (Some(54), 54, ARROW, [0, 1, 4, 0, 0, 0]),
        11 => (Some(54), 54, ARROW, [6, 0, 4, 0, 0, 0]),
        277 => (Some(21), 49, ARROW, [0, 3, 5, 0, 0, 0]),
        16 => (Some(39), 29, ARROW, [0; 6]),
        261 => (None, 17, SHOCK, [0; 6]),
        5 | 8 | 72 | 77 | 210 | 330 => (None, 5, MISSILE, [0; 6]),
        _ => return line_profile(object),
    };
    Some(Profile {
        power: match object {
            32 => 5,
            _ => crate::troops::troop(object, true)
                .map_or_else(|| crate::siege::siege_attack(object), |t| t.attack),
        },
        class,
        family,
        weapon,
        armor,
        field_gun: false,
    })
}

// Use the existing unit lines as the authoritative source of their stats.
fn line_profile(object: u32) -> Option<Profile> {
    let class = gunnery::gun_class(object);
    if class != 0 {
        return Some(Profile {
            power: crate::siege::siege_attack(object),
            class: Some(class),
            family: gunnery::gun_family(object),
            weapon: GUN,
            armor: std::array::from_fn(|w| gunnery::gun_armour(object, w as u32)),
            field_gun: true,
        });
    }
    let family = stable::stable_field(object, 14) as u32;
    if family != 0 {
        return Some(Profile {
            power: stable::stable_field(object, 6) as u32,
            class: Some(stable::stable_field(object, 13) as u32),
            family,
            weapon: stable::stable_field(object, 15) as u8,
            armor: std::array::from_fn(|w| stable::stable_armour(object, w as u32)),
            field_gun: false,
        });
    }
    if let Some(level) = (0..navy::frigate_count()).find(|&l| navy::frigate_object(l) == object) {
        return Some(Profile {
            power: navy::frigate_attack(level),
            class: Some(navy::frigate_class(level)),
            family: navy::frigate_family(level),
            weapon: navy::frigate_weapon(level) as u8,
            armor: std::array::from_fn(|w| navy::frigate_armour(level, w as u32)),
            field_gun: false,
        });
    }
    if let Some(level) = (0..3).find(|&l| sub_field(l, 0) == object) {
        let armor = sub_field(level, 6);
        return Some(Profile {
            power: sub_field(level, 3),
            class: Some(18),
            family: 7,
            weapon: MISSILE,
            armor: [0, armor, armor, 0, 0, 0],
            field_gun: false,
        });
    }
    for epoch in 3..=15 {
        let (power, shock, pierce) = if warriors::warrior_object(epoch) == object {
            (
                warriors::warrior_attack(epoch),
                warriors::warrior_shock(epoch),
                warriors::warrior_pierce(epoch),
            )
        } else if strategist_stat(epoch, 0) == object {
            (
                strategist_stat(epoch, 2),
                strategist_stat(epoch, 3),
                strategist_stat(epoch, 4),
            )
        } else {
            continue;
        };
        return Some(Profile {
            power,
            class: Some(55),
            family: 8,
            weapon: MISSILE,
            armor: [shock, 0, pierce, 0, 0, 0],
            field_gun: false,
        });
    }
    None
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn combat_family(object: u32) -> u32 {
    profile(object).map_or(0, |p| p.family)
}

#[derive(Clone, Copy, Default)]
pub struct Combatant {
    pub object: u32,
    pub levels: u32,
    pub bonuses: [u32; 4],
}

impl Combatant {
    fn stat(self, stat: u32, value: f64) -> f64 {
        if self.bonuses == [0; 4] {
            return value;
        }
        let [a, b, c, d] = self.bonuses;
        civ_troop_stat_full(a, b, c, d, self.object, stat, value)
    }
}

pub struct Matchup {
    pub attacker: Combatant,
    pub target: Combatant,
    pub expansion: bool,
    pub attack_override: Option<f64>,
    pub armor_override: Option<f64>,
    pub extra_armor: f64,
    pub morale: f64,
    pub morale_limit: f64,
    pub rounding: Rounding,
    pub height_probe: Option<f64>,
    pub status_probe: bool,
    pub computer_percent: u32,
}

impl Matchup {
    pub fn damage(&self) -> f64 {
        let a = self.attacker;
        let b = self.target;
        if !self.expansion && (matches!(a.object, 788 | 818) || matches!(b.object, 788 | 818)) {
            return 0.;
        }
        let (Some(source), Some(victim)) = (profile(a.object), profile(b.object)) else {
            return 0.;
        };
        let Some(class) = source.class else { return 0. };
        let percent = damage_percent(
            class,
            victim.family,
            b.object,
            source.field_gun,
            self.expansion,
        );
        let base = self
            .attack_override
            .unwrap_or_else(|| f64::from(source.power));
        if percent == 0 || !base.is_finite() || base <= 0. {
            return 0.;
        }
        let improved = if a.levels == 0 {
            base
        } else {
            attribute_value(a.object, a.levels, 0, base)
        };
        let attack = a.stat(0, improved);
        let mut armor = self
            .armor_override
            .unwrap_or_else(|| f64::from(victim.armor[source.weapon as usize]));
        if !armor.is_finite() {
            return 0.;
        }
        // Ranks only exist for the first three defenses. Civilization
        // bonuses also apply to gun, laser and missile protection.
        if b.levels != 0 && source.weapon <= PIERCE {
            armor = attribute_value(b.object, b.levels, 4 + u32::from(source.weapon), armor);
        }
        Hit {
            attack,
            armor: b.stat(4, armor) + self.extra_armor,
            weapon: source.weapon,
            target_weapon: victim.weapon,
            family_percent: percent,
            morale: self.morale,
            morale_limit: self.morale_limit,
            rounding: self.rounding,
            height_probe: self.height_probe,
            status_probe: self.expansion && self.status_probe,
            computer_percent: if self.expansion {
                self.computer_percent
            } else {
                100
            },
        }
        .damage()
    }
}

#[cfg(target_arch = "wasm32")]
#[unsafe(no_mangle)]
pub extern "C" fn combat_damage(
    expansion: bool,
    source: u32,
    target: u32,
    attack: f64,
    armor: f64,
    extra_armor: f64,
    attack_levels: u32,
    defense_levels: u32,
    a0: u32,
    a1: u32,
    a2: u32,
    a3: u32,
    b0: u32,
    b1: u32,
    b2: u32,
    b3: u32,
    morale: f64,
    morale_limit: f64,
    rounding: u32,
    height: f64,
    status_probe: bool,
    computer_percent: u32,
) -> f64 {
    Matchup {
        attacker: Combatant {
            object: source,
            levels: attack_levels,
            bonuses: [a0, a1, a2, a3],
        },
        target: Combatant {
            object: target,
            levels: defense_levels,
            bonuses: [b0, b1, b2, b3],
        },
        expansion,
        attack_override: (!attack.is_nan()).then_some(attack),
        armor_override: (!armor.is_nan()).then_some(armor),
        extra_armor,
        morale,
        morale_limit,
        rounding: super::mode(rounding),
        height_probe: height.is_finite().then_some(height),
        status_probe,
        computer_percent,
    }
    .damage()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pair(source: u32, target: u32) -> Matchup {
        Matchup {
            attacker: Combatant {
                object: source,
                ..Default::default()
            },
            target: Combatant {
                object: target,
                ..Default::default()
            },
            expansion: false,
            attack_override: Some(15.),
            armor_override: None,
            extra_armor: 0.,
            morale: 0.,
            morale_limit: 10.,
            rounding: Rounding::Nearest,
            height_probe: None,
            status_probe: false,
            computer_percent: 100,
        }
    }

    #[test]
    fn default_power_and_explicit_zero_are_distinct() {
        let mut hit = pair(788, 24);
        hit.expansion = true;
        hit.attack_override = None;
        assert_eq!(hit.damage(), 85.);
        hit.attack_override = Some(0.);
        assert_eq!(hit.damage(), 0.);
    }

    #[test]
    fn class_zero_can_attack_but_passive_and_unknown_objects_cannot() {
        assert_eq!(pair(170, 34).damage(), 8.);
        assert_eq!(pair(34, 170).damage(), 0.);
        assert_eq!(pair(170, 9999).damage(), 0.);
        assert_eq!(pair(9999, 34).damage(), 0.);
        for object in [788, 818] {
            assert_eq!(pair(object, 24).damage(), 0.);
            let mut expansion = pair(object, 24);
            expansion.expansion = true;
            assert_eq!(expansion.damage(), 15.);
        }
    }

    #[test]
    fn ranks_and_bonuses_precede_extra_armor_and_morale() {
        for (attacker, target, expected) in [
            (24, 20, 25.),
            (137, 136, 25.),
            (141, 34, 25.),
            (152, 34, 7.),
            (10, 25, 24.),
        ] {
            let mut hit = pair(attacker, target);
            hit.attacker.levels = 2;
            hit.target.levels = 0x3900;
            hit.attacker.bonuses = [u32::MAX, u32::MAX, u32::MAX, 15];
            hit.target.bonuses = hit.attacker.bonuses;
            hit.extra_armor = 2.;
            hit.morale = 3.;
            assert_eq!(hit.damage(), expected);
        }
    }

    #[test]
    fn expansion_probes_do_not_change_base_profile() {
        let mut hit = pair(24, 20);
        hit.status_probe = true;
        hit.computer_percent = 150;
        assert_eq!(hit.damage(), 22.);
        hit.expansion = true;
        assert_eq!(hit.damage(), 51.);
    }
}
