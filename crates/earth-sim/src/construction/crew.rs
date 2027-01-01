//! Crew-level construction, repair and build-queue transitions.
//! The host keeps entity references and object maps; earth-sim executes the
//! full per-worker work loop, resource debits, completion handoff and queue edits.
use super::{Phase, build, quote, work_clock};
use crate::production::metallurgy_shift;

pub type Stock = [f64; 5];

#[derive(Debug, Clone, PartialEq)]
pub struct BuildSite {
    pub hp: f64,
    pub max_hp: f64,
    pub build_total: f64,
    pub completed_hp: f64,
    pub build_left: f64,
    pub is_farm: bool,
}

#[derive(Debug, Clone, PartialEq)]
pub struct BuildWorker {
    pub elapsed: u32,
    pub phase: Phase,
    pub has_pending: bool,
}

#[derive(Debug, Clone, PartialEq)]
pub enum BuildAction {
    Keep {
        elapsed: u32,
        phase: Phase,
        pulsed: bool,
    },
    ResumePending,
    GatherFarm,
    Clear,
}

#[derive(Debug, Clone, PartialEq)]
pub struct BuildStep {
    pub completed: bool,
    pub touched: bool,
    pub actions: Vec<BuildAction>,
}

/// Run one simulation tick for all workers currently in reach of `site`.
/// Earlier workers keep priority; once `build_left` reaches zero, remaining
/// workers do not pulse and every crew member receives its post-build action.
pub fn construct_crew(site: &mut BuildSite, workers: &[BuildWorker]) -> BuildStep {
    construct_with_speed(site, workers, false)
}

fn construct_with_speed(site: &mut BuildSite, workers: &[BuildWorker], instant: bool) -> BuildStep {
    let mut actions: Vec<BuildAction> = workers
        .iter()
        .map(|w| BuildAction::Keep {
            elapsed: w.elapsed,
            phase: w.phase,
            pulsed: false,
        })
        .collect();
    if site.hp.is_nan() || site.hp <= 0. || workers.is_empty() {
        return BuildStep {
            completed: false,
            touched: false,
            actions,
        };
    }
    let crew = workers.len() as u32;
    let mut touched = false;
    let mut completed = false;
    for (worker, action) in workers.iter().zip(actions.iter_mut()) {
        let elapsed = work_clock(worker.elapsed);
        if !instant && elapsed != 0 {
            if let BuildAction::Keep { elapsed: out, .. } = action {
                *out = elapsed;
            }
            continue;
        }
        let work = build(
            site.max_hp,
            site.build_total,
            site.completed_hp,
            crew,
            worker.phase,
        );
        if instant {
            site.hp += site.max_hp - site.completed_hp;
            site.completed_hp = site.max_hp;
            site.build_left = 0.;
        } else {
            site.hp += work.added;
            site.completed_hp += work.added;
            site.build_left = work.remaining;
        }
        touched = true;
        *action = BuildAction::Keep {
            elapsed: 0,
            phase: work.next,
            pulsed: true,
        };
        if site.build_left == 0. {
            completed = true;
            let mut farmer = site.is_farm;
            for (unit, out) in workers.iter().zip(actions.iter_mut()) {
                *out = if unit.has_pending {
                    BuildAction::ResumePending
                } else if farmer {
                    farmer = false;
                    BuildAction::GatherFarm
                } else {
                    BuildAction::Clear
                };
            }
            break;
        }
    }
    BuildStep {
        completed,
        touched,
        actions,
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct RepairWorker {
    pub alive: bool,
    pub elapsed: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RepairAction {
    Keep { elapsed: u32 },
    Clear,
}

#[derive(Debug, Clone, PartialEq)]
pub struct RepairStep {
    pub hp: f64,
    pub stock: Stock,
    pub debited_mask: u32,
    pub changed: bool,
    pub actions: Vec<RepairAction>,
}

/// Run one simulation tick for all repair workers in reach of a building.
/// The crew size stays fixed for the whole tick even if an earlier worker
/// cancels on missing material or finishes the repair.
pub fn repair_crew(
    mut hp: f64,
    max_hp: f64,
    mut stock: Stock,
    cost: Stock,
    metallurgy: bool,
    workers: &[RepairWorker],
) -> RepairStep {
    let crew = workers.len() as u32;
    let mut actions = Vec::with_capacity(workers.len());
    let mut debited_mask = 0u32;
    let mut changed = false;

    for worker in workers {
        if !worker.alive || hp.is_nan() || hp <= 0. || hp >= max_hp {
            actions.push(RepairAction::Clear);
            continue;
        }
        let elapsed = work_clock(worker.elapsed);
        if elapsed != 0 {
            actions.push(RepairAction::Keep { elapsed });
            continue;
        }
        let missing = max_hp - hp;
        let hp_gain = quote(max_hp, missing, crew, 0.).hp;
        let mut req = [0.; 5];
        let mut chg = [0.; 5];
        for k in 0..5 {
            if cost[k] > 0. {
                let q = quote(max_hp, missing, crew, cost[k]);
                req[k] = q.required;
                chg[k] = q.charge;
            }
        }
        if metallurgy && (req[3] != 0. || req[4] != 0.) {
            let shift = metallurgy_shift(stock[3], stock[4], req[3], req[4]);
            req[3] += shift;
            req[4] -= shift;
        }
        if metallurgy && (chg[3] != 0. || chg[4] != 0.) {
            let shift = metallurgy_shift(stock[3], stock[4], chg[3], chg[4]);
            chg[3] += shift;
            chg[4] -= shift;
        }
        if (0..5).any(|k| req[k] > stock[k]) {
            actions.push(RepairAction::Clear);
            continue;
        }
        for k in 0..5 {
            if chg[k] != 0. {
                stock[k] -= chg[k];
                debited_mask |= 1 << k;
            }
        }
        hp += hp_gain;
        changed = true;
        actions.push(RepairAction::Keep { elapsed: 0 });
    }

    if hp == max_hp {
        actions.fill(RepairAction::Clear);
    }

    RepairStep {
        hp,
        stock,
        debited_mask,
        changed,
        actions,
    }
}

/// Update a worker's construction queue on a normal or Shift-appended order.
pub fn schedule_queue(
    current: Option<u32>,
    pending: &[u32],
    site: u32,
    append: bool,
) -> (u32, Vec<u32>) {
    let Some(active) = current else {
        return (site, Vec::new());
    };
    let mut queue = Vec::with_capacity(pending.len() + 2);
    if active != site {
        queue.push(active);
    }
    for &id in pending {
        if id != site {
            queue.push(id);
        }
    }
    if append {
        queue.push(site);
    } else {
        queue.insert(0, site);
    }
    let target = queue.remove(0);
    (target, queue)
}

/// Remove a destroyed or abandoned site from a worker's build order.
/// Returns `None` when no targets remain.
pub fn remove_from_queue(target: u32, pending: &[u32], removed: u32) -> Option<(u32, Vec<u32>)> {
    if target == removed {
        let mut iter = pending.iter().copied();
        let next = iter.next()?;
        return Some((next, iter.collect()));
    }
    let next: Vec<u32> = pending
        .iter()
        .copied()
        .filter(|&id| id != removed)
        .collect();
    Some((target, next))
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::RefCell;

    const HEADER: usize = 16;

    thread_local! {
        static CREW: RefCell<Vec<f64>> = const { RefCell::new(Vec::new()) };
        static QUEUE: RefCell<Vec<u32>> = const { RefCell::new(Vec::new()) };
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn crew_buffer(workers: u32) -> *mut f64 {
        CREW.with_borrow_mut(|buf| {
            let need = HEADER + 3 * workers as usize;
            if buf.len() < need {
                buf.resize(need, 0.);
            }
            buf.as_mut_ptr()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn construct_step(workers: u32, is_farm: bool, instant: bool) -> u32 {
        CREW.with_borrow_mut(|buf| {
            let count = workers as usize;
            if buf.len() < HEADER + 3 * count {
                return 0;
            }
            let mut site = BuildSite {
                hp: buf[0],
                max_hp: buf[1],
                build_total: buf[2],
                completed_hp: buf[3],
                build_left: buf[4],
                is_farm,
            };
            let list: Vec<BuildWorker> = (0..count)
                .map(|i| {
                    let base = HEADER + 3 * i;
                    let raw_first = buf[base + 1];
                    let phase = if raw_first < 0. {
                        Phase::New
                    } else if raw_first == 0. {
                        Phase::Steady
                    } else {
                        Phase::Correct(raw_first)
                    };
                    BuildWorker {
                        elapsed: buf[base] as u32,
                        phase,
                        has_pending: buf[base + 2] != 0.,
                    }
                })
                .collect();
            let result = construct_with_speed(&mut site, &list, instant);
            buf[0] = site.hp;
            buf[3] = site.completed_hp;
            buf[4] = site.build_left;
            buf[5] = if result.touched { 1. } else { 0. };
            for (i, action) in result.actions.into_iter().enumerate() {
                let base = HEADER + 3 * i;
                match action {
                    BuildAction::Keep {
                        elapsed,
                        phase,
                        pulsed,
                    } => {
                        buf[base] = f64::from(elapsed);
                        buf[base + 1] = if !pulsed {
                            -1.
                        } else {
                            match phase {
                                Phase::Correct(rate) => rate,
                                _ => 0.,
                            }
                        };
                        buf[base + 2] = 0.;
                    }
                    BuildAction::ResumePending => {
                        buf[base + 2] = 1.;
                    }
                    BuildAction::GatherFarm => {
                        buf[base + 2] = 2.;
                    }
                    BuildAction::Clear => {
                        buf[base + 2] = 3.;
                    }
                }
            }
            u32::from(result.completed)
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn repair_step(workers: u32, metallurgy: bool) -> u32 {
        CREW.with_borrow_mut(|buf| {
            let count = workers as usize;
            if buf.len() < HEADER + 3 * count {
                return 0;
            }
            let hp = buf[0];
            let max_hp = buf[1];
            let stock: Stock = [buf[2], buf[3], buf[4], buf[5], buf[6]];
            let cost: Stock = [buf[7], buf[8], buf[9], buf[10], buf[11]];
            let list: Vec<RepairWorker> = (0..count)
                .map(|i| {
                    let base = HEADER + 3 * i;
                    RepairWorker {
                        alive: buf[base] != 0.,
                        elapsed: buf[base + 1] as u32,
                    }
                })
                .collect();
            let result = repair_crew(hp, max_hp, stock, cost, metallurgy, &list);
            buf[0] = result.hp;
            buf[2..7].copy_from_slice(&result.stock);
            buf[12] = f64::from(result.debited_mask);
            for (i, action) in result.actions.into_iter().enumerate() {
                let base = HEADER + 3 * i;
                match action {
                    RepairAction::Keep { elapsed } => {
                        buf[base] = 0.;
                        buf[base + 1] = f64::from(elapsed);
                    }
                    RepairAction::Clear => {
                        buf[base] = 1.;
                        buf[base + 1] = 0.;
                    }
                }
            }
            u32::from(result.changed)
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn build_queue_buffer(len: u32) -> *mut u32 {
        QUEUE.with_borrow_mut(|buf| {
            let need = (len as usize).saturating_add(2);
            if buf.len() < need {
                buf.resize(need, 0);
            }
            buf.as_mut_ptr()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn build_queue_schedule(
        has_current: bool,
        current: u32,
        len: u32,
        site: u32,
        append: bool,
    ) -> u32 {
        QUEUE.with_borrow_mut(|buf| {
            let n = len as usize;
            if buf.len() < n {
                return 0;
            }
            let pending = buf[..n].to_vec();
            let (target, rest) =
                schedule_queue(has_current.then_some(current), &pending, site, append);
            let total = 1 + rest.len();
            if buf.len() < total {
                buf.resize(total, 0);
            }
            buf[0] = target;
            buf[1..total].copy_from_slice(&rest);
            total as u32
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn build_queue_remove(target: u32, len: u32, removed: u32) -> u32 {
        QUEUE.with_borrow_mut(|buf| {
            let n = len as usize;
            if buf.len() < n {
                return 0;
            }
            let pending = buf[..n].to_vec();
            let Some((next, rest)) = remove_from_queue(target, &pending, removed) else {
                return 0;
            };
            let total = 1 + rest.len();
            if buf.len() < total {
                buf.resize(total, 0);
            }
            buf[0] = next;
            buf[1..total].copy_from_slice(&rest);
            total as u32
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn farm_completion_assigns_first_idle_worker_and_resumes_queued_builders() {
        let mut site = BuildSite {
            hp: 98.,
            max_hp: 100.,
            build_total: 60.,
            completed_hp: 98.,
            build_left: 2.,
            is_farm: true,
        };
        let workers = [
            BuildWorker {
                elapsed: 1,
                phase: Phase::Steady,
                has_pending: true,
            },
            BuildWorker {
                elapsed: 1,
                phase: Phase::Steady,
                has_pending: false,
            },
            BuildWorker {
                elapsed: 0,
                phase: Phase::New,
                has_pending: false,
            },
        ];
        let step = construct_crew(&mut site, &workers);
        assert!(step.completed);
        assert!(step.touched);
        assert_eq!(site.hp, 100.);
        assert_eq!(site.build_left, 0.);
        assert_eq!(
            step.actions,
            vec![
                BuildAction::ResumePending,
                BuildAction::GatherFarm,
                BuildAction::Clear,
            ]
        );
    }

    #[test]
    fn odd_tick_leaves_site_untouched_and_preserves_phase() {
        let mut site = BuildSite {
            hp: 1.,
            max_hp: 1500.,
            build_total: 90.,
            completed_hp: 1.,
            build_left: 90.,
            is_farm: false,
        };
        let workers = [BuildWorker {
            elapsed: 0,
            phase: Phase::New,
            has_pending: false,
        }];
        let first = construct_crew(&mut site, &workers);
        assert!(!first.completed);
        assert!(!first.touched);
        assert_eq!(site.hp, 1.);
        assert_eq!(
            first.actions,
            vec![BuildAction::Keep {
                elapsed: 1,
                phase: Phase::New,
                pulsed: false,
            }]
        );
    }

    #[test]
    fn crew_change_correction_and_damage_separation() {
        let mut site = BuildSite {
            hp: 1.,
            max_hp: 1500.,
            build_total: 90.,
            completed_hp: 1.,
            build_left: 90.,
            is_farm: false,
        };
        let w1 = construct_crew(
            &mut site,
            &[BuildWorker {
                elapsed: 1,
                phase: Phase::New,
                has_pending: false,
            }],
        );
        assert_eq!(site.hp, 35.);
        assert_eq!(site.completed_hp, 35.);
        let p1 = match &w1.actions[0] {
            BuildAction::Keep { phase, .. } => match phase {
                Phase::Correct(r) => Phase::Correct(*r),
                _ => panic!("expected correction phase"),
            },
            _ => panic!("expected keep"),
        };
        // Simulate 10 HP combat damage before second pulse with 2 workers.
        site.hp -= 10.;
        let w2 = construct_crew(
            &mut site,
            &[
                BuildWorker {
                    elapsed: 1,
                    phase: p1,
                    has_pending: false,
                },
                BuildWorker {
                    elapsed: 1,
                    phase: Phase::New,
                    has_pending: false,
                },
            ],
        );
        assert_eq!(site.hp, 25. + 12. + 23.);
        assert_eq!(site.completed_hp, 35. + 12. + 23.);
        assert_eq!(
            w2.actions,
            vec![
                BuildAction::Keep {
                    elapsed: 0,
                    phase: Phase::Steady,
                    pulsed: true,
                },
                BuildAction::Keep {
                    elapsed: 0,
                    phase: Phase::Correct(23.),
                    pulsed: true,
                },
            ]
        );
    }

    #[test]
    fn repair_uses_metallurgy_cancels_on_shortfall_and_clears_at_full_hp() {
        // Wonder with iron cost repaired by a Scythian player holding gold instead of iron.
        let cost = [0., 500., 500., 0., 500.];
        let stock = [0., 10., 10., 10., 0.];
        let step = repair_crew(
            3450.,
            3500.,
            stock,
            cost,
            true,
            &[
                RepairWorker {
                    alive: true,
                    elapsed: 1,
                },
                RepairWorker {
                    alive: true,
                    elapsed: 0,
                },
            ],
        );
        assert!(step.changed);
        assert_eq!(step.hp, 3477.);
        // Per-worker HP = ceil(ceil(35) * 3 / 4) = 27.
        // raw = 500 * f32(27 / 3500) = 3.857... -> required=3, charge=3 for wood, stone, iron->gold.
        assert_eq!(step.stock, [0., 7., 7., 7., 0.]);
        assert_eq!(step.debited_mask, (1 << 1) | (1 << 2) | (1 << 3));
        assert_eq!(
            step.actions,
            vec![
                RepairAction::Keep { elapsed: 0 },
                RepairAction::Keep { elapsed: 1 },
            ]
        );

        // Next pulse finishes repair -> both workers cleared even though second did not pulse.
        let finish = repair_crew(
            3477.,
            3500.,
            step.stock,
            cost,
            true,
            &[
                RepairWorker {
                    alive: true,
                    elapsed: 1,
                },
                RepairWorker {
                    alive: true,
                    elapsed: 0,
                },
            ],
        );
        assert_eq!(finish.hp, 3500.);
        assert_eq!(
            finish.actions,
            vec![RepairAction::Clear, RepairAction::Clear]
        );

        // Insufficient gold/iron cancels only the pulsing worker, not the waiting worker.
        let short = repair_crew(
            3450.,
            3500.,
            [0., 10., 10., 2., 0.],
            cost,
            true,
            &[
                RepairWorker {
                    alive: true,
                    elapsed: 1,
                },
                RepairWorker {
                    alive: true,
                    elapsed: 0,
                },
            ],
        );
        assert!(!short.changed);
        assert_eq!(short.hp, 3450.);
        assert_eq!(short.debited_mask, 0);
        assert_eq!(
            short.actions,
            vec![RepairAction::Clear, RepairAction::Keep { elapsed: 1 }]
        );
    }

    #[test]
    fn repair_requires_minimum_stock_even_when_charge_is_zero() {
        // Town 4000 HP, cost 100 wood, 1 worker: hp=40, required=1, charge=0.
        let blocked = repair_crew(
            3900.,
            4000.,
            [0., 0., 0., 0., 0.],
            [0., 100., 0., 0., 0.],
            false,
            &[RepairWorker {
                alive: true,
                elapsed: 1,
            }],
        );
        assert!(!blocked.changed);
        assert_eq!(blocked.hp, 3900.);
        assert_eq!(blocked.actions, vec![RepairAction::Clear]);

        let allowed = repair_crew(
            3900.,
            4000.,
            [0., 1., 0., 0., 0.],
            [0., 100., 0., 0., 0.],
            false,
            &[RepairWorker {
                alive: true,
                elapsed: 1,
            }],
        );
        assert!(allowed.changed);
        assert_eq!(allowed.hp, 3940.);
        assert_eq!(allowed.stock, [0., 1., 0., 0., 0.]);
        assert_eq!(allowed.debited_mask, 0);
        assert_eq!(allowed.actions, vec![RepairAction::Keep { elapsed: 0 }]);
    }

    #[test]
    fn build_queue_schedule_and_remove_preserve_order() {
        assert_eq!(schedule_queue(None, &[], 10, false), (10, vec![]));
        assert_eq!(schedule_queue(Some(10), &[], 20, true), (10, vec![20]));
        assert_eq!(
            schedule_queue(Some(10), &[20], 30, false),
            (30, vec![10, 20])
        );
        // Re-scheduling an existing queued target moves it without duplicating.
        assert_eq!(
            schedule_queue(Some(30), &[10, 20], 10, true),
            (30, vec![20, 10])
        );
        assert_eq!(
            schedule_queue(Some(30), &[10, 20], 20, false),
            (20, vec![30, 10])
        );
        assert_eq!(remove_from_queue(30, &[10, 20], 10), Some((30, vec![20])));
        assert_eq!(remove_from_queue(30, &[10, 20], 30), Some((10, vec![20])));
        assert_eq!(remove_from_queue(30, &[], 30), None);
    }
}
