//! Stateless match ABI. Each match owns its snapshot, including retired slots.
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
    Order {
        base: usize,
        epoch: u32,
        upgrade: bool,
        stock: [u32; 2],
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
    point.into_iter().all(|n| n.abs() <= 512.)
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
                }
            }
        }
        for p in &self.planes {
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
        None if matches!(cmd, Command::Sync { .. }) => Wing::new(expansion, TIMING).unwrap(),
        _ => return 0,
    };
    let mut payment = None;
    let mut shots = vec![];
    let ok = match cmd {
        Command::Check {} => true,
        Command::Sync { bases } => wing.sync_match(bases),
        Command::Order {
            base,
            epoch,
            upgrade,
            mut stock,
        } => {
            let accepted = wing.order(base, epoch, upgrade, &mut stock);
            payment = Some(stock);
            accepted
        }
        Command::Dispatch { id, point } => valid(point) && wing.dispatch(id, point),
        Command::Recall { id } => wing.recall(id),
        Command::Damage { id, amount } => amount > 0 && wing.damage(id, amount),
        Command::Step { contacts } => {
            if wing.tick == (1 << 53) - 1 || contacts.iter().any(|c| !valid(c.position)) {
                return 0;
            }
            shots = wing.step(&contacts);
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
