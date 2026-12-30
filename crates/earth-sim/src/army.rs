//! Apply a completed upgrade to a player's troops and outstanding orders.
//! A tier change follows one edge. Health research covers the entire line.
use crate::{
    attributes::{attribute_next, attribute_value},
    civic::civic_health,
    civilization::civ_troop_stat_full,
};

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Location {
    Field,
    Barracks,
    Archery,
    Stable,
    Siege,
    Town,
    Passenger,
}

#[derive(Clone, Copy)]
pub struct Target {
    pub object: u32,
    pub root: u32,
    pub base: f64,
    pub hp: f64,
    pub maximum: f64,
    pub location: Location,
}

pub enum Change {
    Tier {
        previous: u32,
        object: u32,
        base: f64,
        hero: bool,
        artillery: bool,
    },
    Health {
        root: u32,
    },
}

pub struct Upgrade {
    pub change: Change,
    pub levels: u32,
    pub version: u32,
    pub bonuses: [u32; 4],
    pub insured: bool,
}

#[derive(Debug, PartialEq)]
pub enum Effect {
    None,
    Equip {
        hp: f64,
        maximum: f64,
        replace: bool,
    },
    Retarget {
        keep_price_tier: bool,
    },
}

impl Upgrade {
    pub fn apply(&self, target: Target) -> Effect {
        use Location::*;
        let troop = matches!(target.location, Field | Passenger);
        let (object, base, replace) = match self.change {
            Change::Tier {
                previous,
                object,
                base,
                hero,
                artillery,
            } => {
                if target.object != previous || previous == 0 || (target.location == Town && !hero)
                {
                    return Effect::None;
                }
                if !troop {
                    // Old saves only carry trainedAs for specific producers.
                    let keep_price_tier = self.insured
                        || hero
                        || artillery
                        || match target.location {
                            Stable => true,
                            Archery => self.version >= 3,
                            Barracks => self.version >= 8,
                            _ => false,
                        };
                    return Effect::Retarget { keep_price_tier };
                }
                (object, base, true)
            }
            Change::Health { root } => {
                if !troop || target.root != root || root == 0 || target.hp <= 0. {
                    return Effect::None;
                }
                (target.object, target.base, false)
            }
        };
        let maximum = army_health(object, base, self.levels, self.version, self.bonuses);
        Effect::Equip {
            hp: civic_health(target.hp, target.maximum, maximum),
            maximum,
            replace,
        }
    }
}

pub fn army_health(object: u32, base: f64, levels: u32, version: u32, bonuses: [u32; 4]) -> f64 {
    let improved = attribute_value(object, levels, 1, base);
    let [a, b, c, d] = bonuses;
    if version >= 4 {
        civ_troop_stat_full(a, b, c, d, object, 1, improved)
    } else {
        improved
    }
}

/// Negative values are remaining ticks. Nonnegative values are the new
/// two-bit ranks, ready to persist before any same-tick tier change.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn improvement_tick(left: u32, object: u32, levels: u32, stat: u32) -> i32 {
    if left > 1 {
        return -((left - 1) as i32);
    }
    if left == 0 {
        return levels as i32;
    }
    attribute_next(object, levels, stat) as i32
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::RefCell;
    // In: object, line root, base HP, current HP, maximum HP, location.
    // Out: effect tag, current HP, maximum HP. Rows keep their original order.
    thread_local! {static ROWS:RefCell<Vec<[f64;6]>>=const{RefCell::new(Vec::new())};}

    #[unsafe(no_mangle)]
    pub extern "C" fn army_targets(count: usize) -> *mut f64 {
        ROWS.with_borrow_mut(|rows| {
            rows.resize(count, [0.; 6]);
            rows.as_mut_ptr().cast()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn army_upgrade(
        source: u32,
        destination: u32,
        base: f64,
        hero: bool,
        artillery: bool,
        levels: u32,
        version: u32,
        insured: bool,
        a: u32,
        b: u32,
        c: u32,
        d: u32,
    ) {
        let change = if destination == 0 {
            Change::Health { root: source }
        } else {
            Change::Tier {
                previous: source,
                object: destination,
                base,
                hero,
                artillery,
            }
        };
        let upgrade = Upgrade {
            change,
            levels,
            version,
            insured,
            bonuses: [a, b, c, d],
        };
        ROWS.with_borrow_mut(|rows| {
            for row in rows {
                let [object, root, base, hp, maximum, location] = *row;
                let location = match location as u32 {
                    0 => Location::Field,
                    1 => Location::Barracks,
                    2 => Location::Archery,
                    3 => Location::Stable,
                    4 => Location::Siege,
                    5 => Location::Town,
                    6 => Location::Passenger,
                    _ => {
                        row[0] = 0.;
                        continue;
                    }
                };
                let target = Target {
                    object: object as u32,
                    root: root as u32,
                    base,
                    hp,
                    maximum,
                    location,
                };
                row[0] = match upgrade.apply(target) {
                    Effect::None => 0.,
                    Effect::Equip {
                        hp,
                        maximum,
                        replace,
                    } => {
                        row[1] = hp;
                        row[2] = maximum;
                        if replace { 2. } else { 1. }
                    }
                    Effect::Retarget { keep_price_tier } => {
                        if keep_price_tier {
                            4.
                        } else {
                            3.
                        }
                    }
                };
            }
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn tier() -> Upgrade {
        Upgrade {
            change: Change::Tier {
                previous: 10,
                object: 20,
                base: 101.,
                hero: false,
                artillery: false,
            },
            levels: 0,
            version: 0,
            insured: false,
            bonuses: [0; 4],
        }
    }
    fn target(location: Location) -> Target {
        Target {
            object: 10,
            root: 10,
            base: 80.,
            hp: 40.,
            maximum: 80.,
            location,
        }
    }
    #[test]
    fn only_a_direct_predecessor_changes_type() {
        for location in [Location::Field, Location::Passenger] {
            let mut t = target(location);
            assert_eq!(
                tier().apply(t),
                Effect::Equip {
                    hp: 51.,
                    maximum: 101.,
                    replace: true
                }
            );
            t.object = 20;
            assert_eq!(tier().apply(t), Effect::None);
            let health = Upgrade {
                change: Change::Health { root: 10 },
                ..tier()
            };
            assert_eq!(
                health.apply(t),
                Effect::Equip {
                    hp: 40.,
                    maximum: 80.,
                    replace: false
                }
            );
            t.hp = 0.;
            assert_eq!(health.apply(t), Effect::None);
        }
    }
    #[test]
    fn historical_receipts_are_versioned_by_site() {
        use Location::*;
        for (site, version, keep_price_tier) in [
            (Stable, 0, true),
            (Archery, 2, false),
            (Archery, 3, true),
            (Barracks, 7, false),
            (Barracks, 8, true),
            (Siege, 8, false),
        ] {
            let mut rule = Upgrade { version, ..tier() };
            assert_eq!(
                rule.apply(target(site)),
                Effect::Retarget { keep_price_tier }
            );
            rule.insured = true;
            assert_eq!(
                rule.apply(target(site)),
                Effect::Retarget {
                    keep_price_tier: true
                }
            );
        }
        assert_eq!(tier().apply(target(Town)), Effect::None);
    }
    #[test]
    fn rank_is_not_applied_early() {
        assert_eq!(improvement_tick(50, 20, 0, 1), -49);
        assert_eq!(improvement_tick(2, 20, 0, 1), -1);
        assert_eq!(improvement_tick(1, 20, 0, 1), 4);
        assert_eq!(improvement_tick(0, 20, 4, 1), 4);
    }
}
