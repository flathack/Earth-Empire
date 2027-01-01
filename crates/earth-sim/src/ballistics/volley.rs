//! Simultaneous direct land hits (volley revision 1). Indices refer to
//! participants in one step, never persistent entity IDs.
use super::volley_hp;

#[derive(Clone, Copy)]
pub struct Fighter {
    pub hp: f64,
    pub owner: u32,
    pub idle: bool,
}

#[derive(Clone, Copy)]
pub struct Hit {
    pub target: usize,
    pub source: usize,
    pub points: f64,
    /// Directed relation as seen by the target, including asymmetric diplomacy.
    pub hostile: bool,
}

pub struct Report {
    pub fallen: u32,
    pub replies: Vec<Option<usize>>,
}

/// Sum in strike order and subtract once, preserving fractional health.
/// A dying attacker still lands its blow but cannot become a reply target.
pub fn resolve(fighters: &mut [Fighter], hits: &[Hit]) -> Report {
    let mut damage = vec![0.; fighters.len()];
    for hit in hits {
        damage[hit.target] += hit.points;
    }
    let mut fallen = 0;
    for (unit, points) in fighters.iter_mut().zip(damage) {
        if unit.hp <= 0. {
            continue;
        }
        unit.hp = volley_hp(unit.hp, points);
        if unit.hp == 0. && unit.owner < 8 {
            fallen |= 1 << unit.owner;
        }
    }
    let mut replies = vec![None; fighters.len()];
    for hit in hits {
        let target = &fighters[hit.target];
        if target.idle && target.hp > 0. && hit.hostile && fighters[hit.source].hp > 0. {
            replies[hit.target].get_or_insert(hit.source);
        }
    }
    Report { fallen, replies }
}

#[cfg(target_arch = "wasm32")]
mod adapter {
    use super::*;
    use std::cell::RefCell;

    thread_local! {
        static ROWS: RefCell<Vec<[f64; 4]>> = const { RefCell::new(Vec::new()) };
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn volley_buffer(count: usize) -> *mut f64 {
        ROWS.with_borrow_mut(|rows| {
            rows.resize(count, [0.; 4]);
            rows.as_mut_ptr().cast()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn volley_run(count: usize) -> u32 {
        ROWS.with_borrow_mut(|rows| {
            if count > rows.len() {
                return 0;
            }
            let (actors, strikes) = rows.split_at_mut(count);
            let mut fighters: Vec<_> = actors
                .iter()
                .map(|&[hp, owner, idle, _]| Fighter {
                    hp,
                    owner: owner as u32,
                    idle: idle != 0.,
                })
                .collect();
            let hits: Vec<_> = strikes
                .iter()
                .map(|&[target, source, points, hostile]| Hit {
                    target: target as usize,
                    source: source as usize,
                    points,
                    hostile: hostile != 0.,
                })
                .collect();
            if hits.iter().any(|h| h.target >= count || h.source >= count) {
                return 0;
            }
            let report = resolve(&mut fighters, &hits);
            for ((row, unit), reply) in actors.iter_mut().zip(fighters).zip(report.replies) {
                row[0] = unit.hp;
                row[3] = reply.map_or(0., |i| (i + 1) as f64);
            }
            report.fallen
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fighter(owner: u32, hp: f64) -> Fighter {
        Fighter {
            hp,
            owner,
            idle: true,
        }
    }
    fn hit(target: usize, source: usize, points: f64) -> Hit {
        Hit {
            target,
            source,
            points,
            hostile: true,
        }
    }

    #[test]
    fn dying_source_deals_damage_but_next_living_enemy_is_selected() {
        let mut units = [
            fighter(0, 20.5),
            fighter(7, 3.),
            fighter(2, 9.),
            fighter(3, 8.),
            fighter(4, 4.),
        ];
        let ally = Hit {
            hostile: false,
            ..hit(0, 2, 1.)
        };
        let result = resolve(
            &mut units,
            &[
                hit(0, 1, 6.),
                ally,
                hit(0, 3, 3.),
                hit(0, 4, 1.),
                hit(1, 4, 3.),
            ],
        );
        assert_eq!(units[0].hp, 9.5);
        assert_eq!(result.fallen, 128);
        assert_eq!(result.replies, [Some(3), None, None, None, None]);
    }

    #[test]
    fn simultaneous_falls_exclude_earlier_deaths_and_busy_targets() {
        let mut units = [
            fighter(0, 1.),
            fighter(1, 1.),
            fighter(2, 0.),
            fighter(3, 12.),
            fighter(4, 8.),
        ];
        units[3].idle = false;
        let result = resolve(
            &mut units,
            &[hit(0, 1, 3.), hit(1, 0, 2.), hit(2, 4, 1.), hit(3, 4, 4.)],
        );
        assert_eq!(result.fallen, 3);
        assert_eq!(result.replies, [None; 5]);
        assert_eq!(units.map(|u| u.hp), [0., 0., 0., 8., 8.]);
    }

    #[test]
    fn accumulate_before_subtracting_and_keep_order_for_ties() {
        let mut units = [fighter(0, 0.1 + 0.2), fighter(1, 4.), fighter(2, 1.)];
        let result = resolve(
            &mut units,
            &[hit(0, 1, 0.2), hit(0, 2, 0.1), hit(1, 2, 1.), hit(1, 0, 1.)],
        );
        assert_eq!(result.fallen, 1);
        assert_eq!(result.replies, [None, Some(2), None]);
    }
}
