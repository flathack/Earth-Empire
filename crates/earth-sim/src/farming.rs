//! Allocate at most one farmer from the current player's visible economy.
use crate::workforce::worker_available;
use serde::{Deserialize, Serialize};

#[derive(Default, Deserialize)]
struct Worker {
    id: u32,
    target: Option<u32>,
    idle: bool,
    loaded: bool,
    delivered: bool,
}

#[derive(Default, Deserialize)]
struct Berries {
    id: u32,
    distance: f64,
    remaining: f64,
}

#[derive(Default, Deserialize)]
pub struct FarmPlan {
    granary: bool,
    wood: f64,
    pair_price: f64,
    fields: Vec<u32>,
    workers: Vec<Worker>,
    berries: Vec<Berries>,
}

#[derive(Debug, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Assignment {
    Gather { worker: u32, target: u32 },
    Farm { worker: u32 },
    Granary { worker: u32 },
}

impl FarmPlan {
    pub fn plan(&self) -> Option<Assignment> {
        let local = || self.berries.iter().filter(|b| b.distance <= 15.);
        if !self.granary && (self.wood < self.pair_price || local().any(|b| b.remaining > 500.)) {
            return None;
        }
        let limit = (self.workers.len() / 2).clamp(1, 3);
        let mut growers = 0;
        let mut best = None;
        let mut rank = 3;
        for w in &self.workers {
            // Even a farmer on the way back still occupies the field.
            if w.target.is_some_and(|id| self.fields.contains(&id)) {
                growers += 1;
                if growers >= limit {
                    return None;
                }
                continue;
            }
            if !worker_available(w.loaded, w.idle, w.delivered) {
                continue;
            }
            let priority = if w.idle {
                0
            } else if local().any(|b| Some(b.id) == w.target) {
                1
            } else {
                2
            };
            // Equal priorities retain the filtered entity order.
            if priority < rank {
                best = Some(w.id);
                rank = priority;
            }
        }
        let worker = best?;
        if !self.granary {
            return Some(Assignment::Granary { worker });
        }
        for &target in &self.fields {
            if !self.workers.iter().any(|w| w.target == Some(target)) {
                return Some(Assignment::Gather { worker, target });
            }
        }
        Some(Assignment::Farm { worker })
    }
}

#[cfg(test)]
mod tests {
    use super::{Assignment::*, *};

    fn idle(id: u32) -> Worker {
        Worker {
            id,
            idle: true,
            ..Default::default()
        }
    }

    fn gather(id: u32, target: u32) -> Worker {
        Worker {
            id,
            target: Some(target),
            delivered: true,
            ..Default::default()
        }
    }

    fn village() -> FarmPlan {
        FarmPlan {
            workers: vec![gather(9, 11), gather(7, 12), idle(6), idle(5)],
            berries: vec![Berries {
                id: 12,
                distance: 15.,
                remaining: 500.,
            }],
            wood: 149.,
            pair_price: 149.,
            ..Default::default()
        }
    }

    #[test]
    fn reserve_field_and_exhaust_nearby_berries_first() {
        let mut v = village();
        assert_eq!(v.plan(), Some(Granary { worker: 6 }));
        v.berries[0].remaining += 1.;
        assert_eq!(v.plan(), None);
        v.berries[0].distance += 0.001;
        assert_eq!(v.plan(), Some(Granary { worker: 6 }));
        v.wood -= 1.;
        assert_eq!(v.plan(), None);
    }

    #[test]
    fn protect_cargo_and_new_orders_and_prefer_local_gatherer() {
        let mut v = village();
        v.workers[2].loaded = true;
        v.workers[3] = Worker {
            delivered: false,
            ..gather(5, 12)
        };
        assert_eq!(v.plan(), Some(Granary { worker: 7 }));
        v.workers[1].loaded = true;
        assert_eq!(v.plan(), Some(Granary { worker: 9 }));
        v.workers[0].delivered = false;
        assert_eq!(v.plan(), None);
    }

    #[test]
    fn fill_existing_fields_without_wood_and_respect_staffing_limit() {
        let mut v = village();
        v.wood = 0.;
        v.granary = true;
        v.fields = vec![40, 41];
        v.workers[3] = Worker {
            loaded: true,
            ..gather(5, 40)
        };
        assert_eq!(
            v.plan(),
            Some(Gather {
                worker: 6,
                target: 41
            })
        );
        v.workers[2] = gather(6, 41);
        assert_eq!(v.plan(), None);
        v.workers.extend([idle(2), idle(1)]);
        assert_eq!(v.plan(), Some(Farm { worker: 2 }));
        v.fields.push(42);
        v.workers[4] = gather(2, 42);
        v.workers.extend([idle(3), idle(4)]);
        assert_eq!(v.plan(), None);
    }
}
