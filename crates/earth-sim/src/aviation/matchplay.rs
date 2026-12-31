//! Stateless match ABI. Each match owns its snapshot, with stable command IDs.
//! An invalid snapshot or command returns no output; the caller retains its state.
use super::*;

const TIMING: Timing = Timing {
    endurance: 240,
    repair: 20,
    refuel: 10,
};

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "lowercase", deny_unknown_fields)]
enum Command {
    Sync {
        bases: Vec<Option<Point>>,
    },
    Check {},
    Compact {},
    Start {},
    Order {
        base: usize,
        epoch: u32,
        upgrade: bool,
        stock: [u32; 2],
    },
    Cancel {
        base: usize,
        upgrade: bool,
        remaining: u32,
    },
    Dispatch {
        id: usize,
        point: Point,
    },
    Recall {
        id: usize,
    },
    Step {
        contacts: Vec<Contact>,
    },
    Damage {
        id: usize,
        amount: u32,
    },
}

// The host checks the active map. No map extends beyond the largest terrain.
fn valid(point: Point) -> bool {
    point.into_iter().all(|n| n.abs() <= 1024.)
}

impl Wing {
    fn valid_match(&self, expansion: bool) -> bool {
        let Some(model) = MODELS.get(self.level) else {
            return false;
        };
        if self.expansion != expansion || self.timing != TIMING || self.tick >= (1 << 53) {
            return false;
        }
        let mut occupied = vec![0; self.bases.len()];
        let mut upgrading = false;
        let mut pending = 0;
        for (i, b) in self.bases.iter().enumerate() {
            if !valid(b.position) {
                return false;
            }
            if let Some(job) = b.job {
                if !b.alive || job.remaining == 0 {
                    return false;
                }
                if job.upgrade {
                    if upgrading || self.level + 1 >= MODELS.len() || job.remaining > UPGRADE_TICKS
                    {
                        return false;
                    }
                    upgrading = true;
                } else {
                    if job.remaining > TRAIN_TICKS {
                        return false;
                    }
                    occupied[i] += 1;
                    pending += 1;
                }
            }
        }
        if self
            .next_id
            .is_some_and(|n| n.checked_add(pending).is_none())
        {
            return false;
        }
        let mut previous = None;
        for p in &self.planes {
            match (self.next_id, p.id) {
                (None, None) => {}
                (Some(next), Some(id)) if id < next && previous.is_none_or(|last| last < id) => {
                    previous = Some(id)
                }
                _ => return false,
            }
            if !valid(p.position)
                || !valid(p.destination)
                || p.hp > model.hp
                || p.fuel > TIMING.endurance
                || p.cooldown > model.reload
                || (p.hp == 0) != (p.phase == Phase::Lost)
            {
                return false;
            }
            let Some(i) = p.home else {
                if !matches!(p.phase, Phase::Return | Phase::Lost) {
                    return false;
                }
                continue;
            };
            let Some(base) = self.bases.get(i) else {
                return false;
            };
            occupied[i] += 1;
            if !base.alive || occupied[i] > CAPACITY {
                return false;
            }
            let at_base = p.position == base.position;
            let ok = match p.phase {
                Phase::Lost => false,
                Phase::Hangar => at_base && p.cooldown == 0,
                Phase::Queued(t) => {
                    at_base
                        && p.cooldown == 0
                        && t <= self.tick
                        && p.hp == model.hp
                        && p.fuel == TIMING.endurance
                }
                Phase::Waiting(t) => at_base && t > 0 && t <= self.tick,
                Phase::Patrol(goal) => goal == p.destination,
                Phase::Return => true,
            };
            if !ok {
                return false;
            }
        }
        true
    }

    // Keep survivor order for landing and target tie breaks. Only the host's
    // building IDs and the monotonic fighter IDs cross the command boundary.
    fn compact(&mut self) -> bool {
        if self.next_id.is_none() {
            return false;
        }
        let mut slots = vec![0; self.bases.len()];
        let mut next = 0;
        for (i, b) in self.bases.iter().enumerate() {
            if b.alive {
                slots[i] = next;
                next += 1;
            }
        }
        self.bases.retain(|b| b.alive);
        self.planes.retain_mut(|p| {
            if let Some(home) = p.home {
                p.home = Some(slots[home]);
            }
            p.hp > 0
        });
        true
    }

    fn plane_slot(&self, id: usize) -> Option<usize> {
        if self.next_id.is_none() {
            return Some(id);
        }
        let key = Some(u32::try_from(id).ok()?);
        self.planes.binary_search_by_key(&key, |p| p.id).ok()
    }

    fn sync_match(&mut self, bases: Vec<Option<Point>>) -> bool {
        if bases.len() < self.bases.len() {
            return false;
        }
        for (i, position) in bases.into_iter().enumerate() {
            match (self.bases.get(i), position) {
                (Some(b), Some(p)) if b.alive && b.position == p => {}
                (Some(b), None) => {
                    if b.alive {
                        self.destroy(i);
                    }
                }
                (None, Some(p)) if valid(p) => {
                    self.open(airfield_stat(1), p);
                }
                _ => return false,
            }
        }
        true
    }
}

pub(super) fn apply(input: &[u8], output: &mut Vec<u8>) -> usize {
    let Ok((snapshot, expansion, cmd)) =
        serde_json::from_slice::<(Option<Wing>, bool, Command)>(input)
    else {
        return 0;
    };
    let mut wing = match snapshot {
        Some(w) if w.valid_match(expansion) => w,
        None if matches!(cmd, Command::Start {}) => {
            let mut w = Wing::new(expansion, TIMING).unwrap();
            w.next_id = Some(0);
            w
        }
        None if matches!(cmd, Command::Sync { .. }) => Wing::new(expansion, TIMING).unwrap(),
        _ => return 0,
    };
    let mut payment = None;
    let mut shots = vec![];
    let ok = match cmd {
        Command::Start {} => wing.next_id == Some(0) && wing.bases.is_empty(),
        Command::Compact {} => wing.compact(),
        Command::Check {} => true,
        Command::Sync { bases } => wing.sync_match(bases),
        Command::Order {
            base,
            epoch,
            upgrade,
            mut stock,
        } => {
            if !upgrade && let Some(next) = wing.next_id {
                let pending = wing
                    .bases
                    .iter()
                    .filter(|b| b.job.is_some_and(|j| !j.upgrade))
                    .count();
                if pending >= (u32::MAX - next) as usize {
                    return 0;
                }
            }
            let accepted = wing.order(base, epoch, upgrade, &mut stock);
            payment = Some(stock);
            accepted
        }
        Command::Cancel {
            base,
            upgrade,
            remaining,
        } => {
            let Some(b) = wing.bases.get_mut(base) else {
                return 0;
            };
            let Some(job) = b.job else { return 0 };
            if !b.alive || job.upgrade != upgrade || job.remaining != remaining {
                return 0;
            }
            // Only one upgrade can exist in a wing. Its target cannot change
            // while pending, and training has one fixed price across tiers.
            let refund = if upgrade {
                MODELS[wing.level + 1].upgrade
            } else {
                TRAIN_COST
            };
            b.job = None;
            payment = Some([refund; 2]);
            true
        }
        Command::Dispatch { id, point } => {
            valid(point)
                && wing
                    .plane_slot(id)
                    .is_some_and(|slot| wing.dispatch(slot, point))
        }
        Command::Recall { id } => wing.plane_slot(id).is_some_and(|slot| wing.recall(slot)),
        Command::Damage { id, amount } => {
            amount > 0
                && wing
                    .plane_slot(id)
                    .is_some_and(|slot| wing.damage(slot, amount))
        }
        Command::Step { contacts } => {
            if wing.tick == (1 << 53) - 1 || contacts.iter().any(|c| !valid(c.position)) {
                return 0;
            }
            shots = wing.step(&contacts);
            for shot in &mut shots {
                if let Some(id) = wing.planes[shot.plane].id {
                    shot.plane = id as usize;
                }
            }
            true
        }
    };
    if !ok {
        return 0;
    }
    output.clear();
    if serde_json::to_writer(&mut *output, &(wing, payment, shots)).is_err() {
        return 0;
    }
    output.len()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{Value, json};

    #[test]
    fn cancellation_matches_the_pending_project_and_pays_only_once() {
        let run = |wing: &Value, cmd: Value| {
            let mut out = vec![];
            let req = serde_json::to_vec(&json!([wing, false, cmd])).unwrap();
            (apply(&req, &mut out) > 0).then(|| serde_json::from_slice::<Value>(&out).unwrap())
        };
        let empty = run(&Value::Null, json!({"type":"sync","bases":[[0,0],[1,1]]})).unwrap();
        for upgrade in [false, true] {
            let order =
                json!({"type":"order","base":0,"epoch":11,"stock":[500,500],"upgrade":upgrade});
            let paid = run(&empty[0], order).unwrap();
            let stepped = run(&paid[0], json!({"type":"step","contacts":[]})).unwrap();
            let left = stepped[0]["bases"][0]["job"]["remaining"].as_u64().unwrap();
            let cancel = |base, kind, remaining| json!({"type":"cancel","base":base,"upgrade":kind,"remaining":remaining});
            for bad in [
                cancel(1, upgrade, left),
                cancel(0, !upgrade, left),
                cancel(0, upgrade, left + 1),
            ] {
                assert!(run(&stepped[0], bad).is_none());
            }
            let result = run(&stepped[0], cancel(0, upgrade, left)).unwrap();
            assert_eq!(result[0]["bases"][0]["job"], Value::Null);
            for resource in 0..2 {
                assert_eq!(
                    paid[1][resource].as_u64().unwrap() + result[1][resource].as_u64().unwrap(),
                    500
                );
            }
            assert!(run(&result[0], cancel(0, upgrade, left)).is_none());
        }
    }

    #[test]
    fn rejects_tampered_jobs_before_the_production_step() {
        let mut out = vec![];
        assert_ne!(
            apply(
                br#"[null,false,{"type":"sync","bases":[[0,0],[1,1]]}]"#,
                &mut out
            ),
            0
        );
        let mut state: Value = serde_json::from_slice(&out).unwrap();
        let wing = &mut state[0];
        let step = |w: &Value| {
            let req = json!([w,false,{"type":"step","contacts":[]}]);
            apply(&serde_json::to_vec(&req).unwrap(), &mut vec![])
        };
        assert_ne!(step(wing), 0);
        wing["bases"][0]["deck_slots"] = json!(2);
        assert_eq!(step(wing), 0);
        wing["bases"][0]
            .as_object_mut()
            .unwrap()
            .remove("deck_slots");
        wing["bases"][0]["job"] = json!({"remaining":0,"upgrade":false});
        assert_eq!(step(wing), 0);
        wing["bases"][0]["job"] = json!({"remaining":1,"upgrade":true});
        assert_ne!(step(wing), 0);
        wing["bases"][1]["job"] = wing["bases"][0]["job"].clone();
        assert_eq!(step(wing), 0);
        wing["bases"][1]["job"] = Value::Null;
        wing["level"] = json!(MODELS.len() - 1);
        assert_eq!(step(wing), 0);
    }
}
