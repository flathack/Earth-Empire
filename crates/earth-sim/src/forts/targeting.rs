//! Automatic tower fire. Resolve one ready tower at a time: an earlier
//! attack, movement or training completion can change the next target.
use super::{tower_prefer, tower_reload};

pub struct Contact {
    pub id: u32,
    pub owner: u32,
    pub distance: f64,
    pub hp: f64,
}

#[derive(Debug, PartialEq)]
pub struct Shot {
    pub index: usize,
    pub remaining: f64,
    pub cooldown: u32,
}

/// The hostility mask is directed from the tower owner to the other seats.
pub fn acquire(
    revision: u32,
    rank: u32,
    enemies: u32,
    contacts: impl IntoIterator<Item = Contact>,
) -> Option<Shot> {
    acquire_with_bonus(revision, rank, enemies, 0, contacts)
}

pub fn acquire_with_bonus(
    revision: u32,
    rank: u32,
    enemies: u32,
    third: u32,
    contacts: impl IntoIterator<Item = Contact>,
) -> Option<Shot> {
    let damage = crate::civilization::civ_tower_attack(third, revision, rank);
    let range = crate::civilization::civ_tower_range(third, revision, rank);
    if damage == 0 {
        return None;
    }
    let mut best = None;
    let mut nearest = f64::INFINITY;
    let mut previous = 0;
    for (index, c) in contacts.into_iter().enumerate() {
        if c.owner >= 8
            || enemies & (1 << c.owner) == 0
            || !c.hp.is_finite()
            || c.hp <= 0.
            || !tower_prefer(revision, c.distance, c.id, nearest, previous)
            || !(0.0..=range).contains(&c.distance)
        {
            continue;
        }
        nearest = c.distance;
        previous = c.id;
        best = Some(Shot {
            index,
            remaining: (c.hp - f64::from(damage)).max(0.),
            cooldown: tower_reload(revision),
        });
    }
    best
}

#[cfg(target_arch = "wasm32")]
mod adapter {
    use super::*;
    use std::cell::RefCell;
    thread_local! {
        static ROWS: RefCell<Vec<[f64; 4]>> = const { RefCell::new(Vec::new()) };
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn tower_buffer(size: usize) -> *mut f64 {
        ROWS.with_borrow_mut(|rows| {
            rows.resize(size, [0.; 4]);
            rows.as_mut_ptr().cast()
        })
    }

    // Consume only the populated prefix. The winning row returns remaining
    // health and cooldown, retaining its slot in the host's candidate list.
    #[unsafe(no_mangle)]
    pub extern "C" fn tower_fire(
        revision: u32,
        rank: u32,
        enemies: u32,
        count: usize,
        third: u32,
    ) -> i32 {
        ROWS.with_borrow_mut(|rows| {
            let Some(input) = rows.get(..count) else {
                return -1;
            };
            let contacts = input.iter().map(|&[id, owner, distance, hp]| Contact {
                id: id as u32,
                owner: owner as u32,
                distance,
                hp,
            });
            let Some(shot) = acquire_with_bonus(revision, rank, enemies, third, contacts) else {
                return -1;
            };
            rows[shot.index][0] = shot.remaining;
            rows[shot.index][1] = shot.cooldown as f64;
            shot.index as i32
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn unit(id: u32, owner: u32, distance: f64, hp: f64) -> Contact {
        Contact {
            id,
            owner,
            distance,
            hp,
        }
    }
    #[test]
    fn only_living_enemies_in_range_compete_by_distance_and_id() {
        let contacts = || {
            [
                unit(1, 0, 1., 30.),
                unit(2, 1, 1., 0.),
                unit(3, 1, 9.001, 15.),
                unit(5, 1, 9., 20.),
                unit(4, 7, 9., 13.5),
                unit(6, 1, 9., 100.),
                unit(7, 1, -1., 30.),
                unit(8, 1, f64::NAN, 30.),
                unit(9, 8, 2., 5.),
            ]
        };
        for revision in 1..=4 {
            assert_eq!(
                acquire(revision, 0, 0x82, contacts()),
                Some(Shot {
                    index: 4,
                    remaining: 1.5,
                    cooldown: 10
                })
            );
            assert_eq!(acquire(revision, 0, 2, contacts()).unwrap().index, 3);
            assert_eq!(acquire(revision, 0, 0, contacts()), None);
        }
    }
    #[test]
    fn rank_controls_both_reach_and_damage() {
        let contacts = || [unit(1, 1, 10., 12.)];
        assert_eq!(acquire(4, 1, 2, contacts()), None);
        assert_eq!(
            acquire(4, 2, 2, contacts()),
            Some(Shot {
                index: 0,
                remaining: 0.,
                cooldown: 10
            })
        );
        assert_eq!(
            acquire(4, 1, 2, [unit(2, 1, 8., 30.)]).unwrap().remaining,
            13.
        );
        for (revision, rank) in [(0, 0), (3, 2), (4, 8), (5, 0)] {
            assert_eq!(acquire(revision, rank, 2, [unit(2, 1, 8., 30.)]), None);
        }
    }

    #[test]
    fn bonuses_preserve_hostility_and_fractional_limits() {
        let both = 3 << 18;
        assert_eq!(crate::civilization::civ_points_extended(0, 0, both), 10);
        for (rank, reach) in [9., 9., 10., 10., 11., 12., 13., 14.]
            .into_iter()
            .enumerate()
        {
            let edge = reach * 6. / 5.;
            let shot = acquire_with_bonus(
                4,
                rank as u32,
                2,
                both,
                [
                    unit(1, 0, 1., 200.),
                    unit(2, 1, edge + 0.001, 200.),
                    unit(3, 1, edge, 200.),
                ],
            )
            .unwrap();
            assert_eq!(shot.index, 2);
            assert_eq!(
                shot.remaining,
                200. - [14., 20., 22., 41., 53., 65., 101., 101.][rank]
            );
            assert_eq!(
                acquire_with_bonus(4, rank as u32, 2, both, [unit(2, 1, edge + 0.001, 200.)]),
                None
            );
        }
    }
}
