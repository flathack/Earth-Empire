//! Interceptors at land bases and experimental carrier decks. One wing per owner. The host supplies visible
//! enemies and applies returned hits in stable order. No terrain pathfinding.
#[cfg(any(test, target_arch = "wasm32"))]
mod matchplay;

use crate::{
    damage::{Hit, Rounding, damage_percent},
    host_length,
    navigation::Point,
};
use serde::{Deserialize, Serialize};

const CAPACITY: u32 = 15;
const TRAIN_TICKS: u32 = 100;
const UPGRADE_TICKS: u32 = 120;
const TRAIN_COST: u32 = 100;

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn airfield_stat(field: usize) -> u32 {
    [66, 10, 11000, 425, 140, 3, CAPACITY]
        .get(field)
        .copied()
        .unwrap_or(0)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn airfield_available(revision: u32, epoch: u32, expansion: bool) -> bool {
    matches!(revision, 1..=4) && (airfield_stat(1)..=14 + u32::from(expansion)).contains(&epoch)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn airfield_hp(codes: bool) -> u32 {
    let base = airfield_stat(2);
    if codes { base + base / 2 } else { base }
}

// Provisional ground clearance for the hangar and grass strip, in world metres.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn airfield_radius() -> f64 {
    3.2
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn airfield_site(x: f64, z: f64, river: bool) -> bool {
    let r = airfield_radius();
    x.abs() <= 50. - r && z.abs() <= 50. - r && (!river || z.abs() >= 4. + r)
}

#[derive(Clone, Copy)]
struct Model {
    object: u32,
    epoch: u32,
    hp: u32,
    attack: u32,
    reload: u32,
    speed: u32,
    armor: u32,
    upgrade: u32,
}
const MODELS: [Model; 6] = [
    Model {
        object: 72,
        epoch: 10,
        hp: 425,
        attack: 17,
        reload: 1,
        speed: 100,
        armor: 0,
        upgrade: 0,
    },
    Model {
        object: 5,
        epoch: 11,
        hp: 502,
        attack: 23,
        reload: 1,
        speed: 100,
        armor: 0,
        upgrade: 60,
    },
    Model {
        object: 77,
        epoch: 11,
        hp: 550,
        attack: 26,
        reload: 1,
        speed: 105,
        armor: 0,
        upgrade: 60,
    },
    Model {
        object: 8,
        epoch: 12,
        hp: 660,
        attack: 236,
        reload: 8,
        speed: 110,
        armor: 0,
        upgrade: 65,
    },
    Model {
        object: 210,
        epoch: 13,
        hp: 796,
        attack: 285,
        reload: 8,
        speed: 115,
        armor: 50,
        upgrade: 70,
    },
    Model {
        object: 330,
        epoch: 14,
        hp: 941,
        attack: 338,
        reload: 8,
        speed: 120,
        armor: 50,
        upgrade: 75,
    },
];
const RANGE: u32 = 6;
const SIGHT: u32 = 7;

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn fighter_stat(level: usize, field: usize) -> u32 {
    let Some(m) = MODELS.get(level) else { return 0 };
    [
        m.object,
        m.epoch,
        m.hp,
        m.attack,
        RANGE,
        SIGHT,
        m.reload,
        m.speed,
        m.armor,
        TRAIN_COST,
        TRAIN_TICKS,
        m.upgrade,
        if level == 0 { 0 } else { UPGRADE_TICKS },
    ]
    .get(field)
    .copied()
    .unwrap_or(0)
}

/// Flight endurance and servicing rates must be supplied by the scenario
/// until measured. Endurance includes the return leg and runway wait.
#[derive(Clone, Copy, Serialize, Deserialize, PartialEq)]
#[serde(deny_unknown_fields)]
pub struct Timing {
    pub endurance: u32,
    pub repair: u32,
    pub refuel: u32,
}

#[derive(Clone, Copy, Serialize, Debug, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub enum Phase {
    Hangar,
    Queued(u64),
    Patrol(Point),
    Return,
    Waiting(u64),
    Lost,
}
#[derive(Clone, Serialize, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Fighter {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub id: Option<u32>,
    pub position: Point,
    #[serde(deserialize_with = "Deserialize::deserialize")]
    pub home: Option<usize>,
    pub phase: Phase,
    pub hp: u32,
    pub fuel: u32,
    pub cooldown: u32,
    destination: Point,
}
#[derive(Clone, Copy, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Project {
    remaining: u32,
    upgrade: bool,
}
#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Base {
    // Decks are exclusive to the isolated harness. Match snapshots deny
    // unknown fields, so no saved land base can acquire a mobile runway.
    #[serde(skip_deserializing, skip_serializing_if = "Option::is_none")]
    deck_slots: Option<u32>,
    position: Point,
    alive: bool,
    #[serde(deserialize_with = "Deserialize::deserialize")]
    job: Option<Project>,
}

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Wing {
    expansion: bool,
    timing: Timing,
    level: usize,
    tick: u64,
    bases: Vec<Base>,
    planes: Vec<Fighter>,
    // Revision 2 used permanent vector slots. Omit both new fields there
    // so old saves and replay checksums retain their exact representation.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    next_id: Option<u32>,
}

/// Contacts must be hostile, alive and visible to this player.
#[derive(Clone, Copy, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Contact {
    pub id: u32,
    pub position: Point,
    pub family: u32,
    pub armor: u32,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Shot {
    pub plane: usize,
    pub target: u32,
    pub damage: u32,
}

/// Air contacts arrive in owner and permanent aircraft ID order. Keep
/// the first at equal distance and require both direct sight and range.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn stinger_lock(dx: f64, dz: f64, range: f64, sight: f64, best: f64) -> f64 {
    let squared = dx * dx + dz * dz;
    if range > 0. && sight > 0. && squared <= range.min(sight).powi(2) && squared < best {
        squared
    } else {
        -1.
    }
}

fn distance(a: Point, b: Point) -> f64 {
    host_length(a[0] - b[0], a[1] - b[1])
}
fn fly(p: &mut Point, to: Point, speed: f64) -> bool {
    let d = distance(*p, to);
    // A diagonal round trip can end a few ulps past the last full step.
    // Snap to the exact destination before fuel expires on the next tick.
    if d <= speed + 1e-9 {
        *p = to;
        return true;
    }
    for i in 0..2 {
        p[i] += (to[i] - p[i]) * (speed / d)
    }
    false
}

impl Wing {
    pub fn new(expansion: bool, timing: Timing) -> Option<Self> {
        if timing.endurance < 2 || timing.repair == 0 || timing.refuel == 0 {
            return None;
        }
        Some(Self {
            expansion,
            timing,
            level: 0,
            tick: 0,
            bases: vec![],
            planes: vec![],
            next_id: None,
        })
    }
    pub fn planes(&self) -> &[Fighter] {
        &self.planes
    }
    pub fn level(&self) -> usize {
        self.level
    }
    fn available(&self, epoch: u32) -> bool {
        airfield_available(1, epoch, self.expansion)
    }
    /// Register a completed field at the exact position accepted by the host.
    pub fn open(&mut self, epoch: u32, position: Point) -> Option<usize> {
        if !self.available(epoch) || !position.into_iter().all(f64::is_finite) {
            return None;
        }
        let id = self.bases.len();
        self.bases.push(Base {
            deck_slots: None,
            position,
            alive: true,
            job: None,
        });
        Some(id)
    }
    /// Scenario-supplied capacity and position. The host owns sea movement.
    pub fn open_deck_v1(&mut self, epoch: u32, position: Point, slots: u32) -> Option<usize> {
        if !(1..=CAPACITY).contains(&slots) {
            return None;
        }
        let id = self.open(epoch, position)?;
        self.bases[id].deck_slots = Some(slots);
        Some(id)
    }

    pub fn move_deck_v1(&mut self, id: usize, position: Point) -> bool {
        let Some(base) = self.bases.get_mut(id) else {
            return false;
        };
        if !base.alive || base.deck_slots.is_none() || !position.into_iter().all(f64::is_finite) {
            return false;
        }
        if base.position == position {
            return true;
        }
        base.position = position;
        for plane in self.planes.iter_mut().filter(|p| p.home == Some(id)) {
            match plane.phase {
                Phase::Hangar | Phase::Queued(_) => plane.position = position,
                // Waiting aircraft are still airborne at the previous stop.
                Phase::Waiting(_) => plane.phase = Phase::Return,
                _ => {}
            }
        }
        true
    }

    fn room(&self, id: usize) -> bool {
        let reserved = usize::from(self.bases[id].job.is_some_and(|j| !j.upgrade));
        reserved
            + self
                .planes
                .iter()
                .filter(|p| p.home == Some(id) && p.hp > 0)
                .count()
            < self.bases[id].deck_slots.unwrap_or(CAPACITY) as usize
    }
    /// Debit gold and iron together only after validation. A training order
    /// reserves a berth. Research advances the entire wing one step at a time.
    pub fn order(&mut self, base: usize, epoch: u32, upgrade: bool, stock: &mut [u32; 2]) -> bool {
        if !self.available(epoch)
            || !self
                .bases
                .get(base)
                .is_some_and(|b| b.alive && b.job.is_none())
        {
            return false;
        }
        let (price, remaining) = if upgrade {
            let Some(next) = MODELS.get(self.level + 1) else {
                return false;
            };
            if next.epoch > epoch || self.bases.iter().any(|b| b.job.is_some_and(|j| j.upgrade)) {
                return false;
            }
            (next.upgrade, UPGRADE_TICKS)
        } else {
            if !self.room(base) || epoch < MODELS[self.level].epoch {
                return false;
            }
            (TRAIN_COST, TRAIN_TICKS)
        };
        if stock.iter().any(|&v| v < price) {
            return false;
        }
        for v in stock {
            *v -= price
        }
        self.bases[base].job = Some(Project { remaining, upgrade });
        true
    }
    pub fn dispatch(&mut self, id: usize, to: Point) -> bool {
        let Some(p) = self.planes.get_mut(id) else {
            return false;
        };
        if !to.into_iter().all(f64::is_finite) {
            return false;
        }
        p.phase = match p.phase {
            Phase::Hangar if p.hp == MODELS[self.level].hp && p.fuel == self.timing.endurance => {
                Phase::Queued(self.tick)
            }
            Phase::Patrol(_) => Phase::Patrol(to),
            _ => return false,
        };
        p.destination = to;
        true
    }
    pub fn recall(&mut self, id: usize) -> bool {
        let Some(p) = self.planes.get_mut(id) else {
            return false;
        };
        p.phase = match p.phase {
            Phase::Queued(_) => Phase::Hangar,
            Phase::Patrol(_) => Phase::Return,
            _ => return false,
        };
        true
    }
    pub fn damage(&mut self, id: usize, amount: u32) -> bool {
        let Some(p) = self.planes.get_mut(id) else {
            return false;
        };
        if matches!(p.phase, Phase::Hangar | Phase::Queued(_) | Phase::Lost) {
            return false;
        }
        p.hp = p.hp.saturating_sub(amount);
        if p.hp == 0 {
            p.phase = Phase::Lost;
            p.home = None
        }
        true
    }
    pub fn destroy(&mut self, base: usize) -> bool {
        let Some(b) = self.bases.get_mut(base) else {
            return false;
        };
        if !b.alive {
            return false;
        }
        b.alive = false;
        b.job = None;
        for p in self.planes.iter_mut().filter(|p| p.home == Some(base)) {
            p.home = None;
            if matches!(p.phase, Phase::Hangar | Phase::Queued(_)) {
                p.phase = Phase::Lost;
                p.hp = 0;
            } else {
                p.phase = Phase::Return
            }
        }
        true
    }
    fn produce(&mut self) {
        for (id, b) in self.bases.iter_mut().enumerate() {
            let Some(job) = &mut b.job else { continue };
            job.remaining -= 1;
            if job.remaining > 0 {
                continue;
            }
            if job.upgrade {
                let old = MODELS[self.level].hp;
                self.level += 1;
                for p in self.planes.iter_mut().filter(|p| p.hp > 0) {
                    p.hp += MODELS[self.level].hp - old;
                }
            } else {
                self.planes.push(Fighter {
                    id: self.next_id,
                    position: b.position,
                    home: Some(id),
                    phase: Phase::Hangar,
                    hp: MODELS[self.level].hp,
                    fuel: self.timing.endurance,
                    cooldown: 0,
                    destination: b.position,
                });
                if let Some(next) = &mut self.next_id {
                    *next += 1;
                }
            }
            b.job = None;
        }
    }

    pub fn step(&mut self, contacts: &[Contact]) -> Vec<Shot> {
        self.tick += 1;
        self.produce();
        let model = MODELS[self.level];
        let speed = f64::from(model.speed) / 200.;
        let mut shots = vec![];
        // Reserve replacement berths in stable plane order, even while in flight.
        if self
            .planes
            .iter()
            .any(|p| p.phase == Phase::Return && p.home.is_none())
        {
            let mut used: Vec<_> = self
                .bases
                .iter()
                .map(|b| u32::from(b.job.is_some_and(|j| !j.upgrade)))
                .collect();
            for base in self.planes.iter().filter_map(|p| p.home) {
                used[base] += 1
            }
            for p in self
                .planes
                .iter_mut()
                .filter(|p| p.phase == Phase::Return && p.home.is_none())
            {
                let home = self
                    .bases
                    .iter()
                    .enumerate()
                    .filter(|(i, b)| b.alive && used[*i] < b.deck_slots.unwrap_or(CAPACITY))
                    .map(|(i, b)| (i, distance(p.position, b.position)))
                    .filter(|&(_, d)| d <= speed * f64::from(p.fuel))
                    .min_by(|a, b| a.1.total_cmp(&b.1));
                if let Some((i, _)) = home {
                    p.home = Some(i);
                    used[i] += 1
                }
            }
        }
        for (id, p) in self.planes.iter_mut().enumerate() {
            p.cooldown = p.cooldown.saturating_sub(1);
            if p.phase == Phase::Hangar {
                p.hp = p.hp.saturating_add(self.timing.repair).min(model.hp);
                p.fuel = p
                    .fuel
                    .saturating_add(self.timing.refuel)
                    .min(self.timing.endurance);
                continue;
            }
            if matches!(p.phase, Phase::Lost | Phase::Queued(_)) {
                continue;
            }
            if p.fuel == 0 {
                p.phase = Phase::Lost;
                p.hp = 0;
                p.home = None;
                continue;
            }
            p.fuel -= 1;
            let Some(home) = p.home.map(|i| self.bases[i].position) else {
                continue;
            };
            // Leave enough fuel for a complete outward step and the return.
            if let Phase::Patrol(goal) = p.phase {
                if distance(p.position, home) + speed > f64::from(p.fuel) * speed {
                    p.phase = Phase::Return;
                } else {
                    let contact = contacts
                        .iter()
                        .filter(|c| damage_percent(12, c.family, 0, false, self.expansion) > 0)
                        .map(|c| (c, distance(p.position, c.position)))
                        .filter(|(_, d)| *d <= f64::from(SIGHT))
                        .min_by(|a, b| a.1.total_cmp(&b.1).then(a.0.id.cmp(&b.0.id)));
                    if let Some((c, d)) = contact {
                        if d > f64::from(RANGE) {
                            fly(&mut p.position, c.position, speed);
                        } else if p.cooldown == 0 {
                            let damage = Hit {
                                attack: model.attack.into(),
                                armor: c.armor.into(),
                                weapon: 5,
                                target_weapon: 5,
                                family_percent: damage_percent(
                                    12,
                                    c.family,
                                    0,
                                    false,
                                    self.expansion,
                                ),
                                morale: 0.,
                                morale_limit: 10.,
                                rounding: Rounding::Nearest,
                                height_probe: None,
                                status_probe: false,
                                computer_percent: 100,
                            }
                            .damage();
                            shots.push(Shot {
                                plane: id,
                                target: c.id,
                                damage: damage as u32,
                            });
                            p.cooldown = model.reload;
                        }
                    } else {
                        fly(&mut p.position, goal, speed);
                    }
                }
            }
            if p.phase == Phase::Return && fly(&mut p.position, home, speed) {
                p.phase = Phase::Waiting(self.tick)
            }
        }
        // One clearance per runway, landings before launches. FIFO, then plane ID.
        for (base, b) in self.bases.iter().enumerate() {
            if !b.alive {
                continue;
            }
            let next = self
                .planes
                .iter_mut()
                .filter(|p| p.home == Some(base))
                .filter_map(|p| match p.phase {
                    Phase::Waiting(t) => Some(((0, t), p)),
                    Phase::Queued(t) => Some(((1, t), p)),
                    _ => None,
                })
                .min_by_key(|(key, _)| *key);
            if let Some((_, p)) = next {
                if matches!(p.phase, Phase::Waiting(_)) {
                    p.phase = Phase::Hangar;
                    p.cooldown = 0;
                } else {
                    p.phase = Phase::Patrol(p.destination)
                }
            }
        }
        shots
    }
}

// A dedicated WASM instance owns one wing. Keep command inputs separate
// from the read-only snapshot so a caller cannot inject internal indices.
#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::RefCell;
    #[derive(Deserialize)]
    enum Command {
        Start(bool, Timing, [u32; 2]),
        Open(u32, Point),
        OpenDeckV1(u32, Point, u32),
        MoveDeckV1(usize, Point),
        Order(usize, u32, bool),
        Dispatch(usize, Point),
        Recall(usize),
        Damage(usize, u32),
        Destroy(usize),
        Step(Vec<Contact>),
    }
    thread_local! {
        static INPUT:RefCell<Vec<u8>>=const{RefCell::new(Vec::new())};
        static OUTPUT:RefCell<Vec<u8>>=const{RefCell::new(Vec::new())};
        static STATE:RefCell<Option<(Wing,[u32;2])>>=const{RefCell::new(None)};
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn aviation_input(len: usize) -> *mut u8 {
        if len > 524288 {
            return std::ptr::null_mut();
        }
        INPUT.with_borrow_mut(|b| {
            b.resize(len, 0);
            b.as_mut_ptr()
        })
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn aviation_apply() -> usize {
        let Ok(cmd) = INPUT.with_borrow(|b| serde_json::from_slice::<Command>(b)) else {
            return 0;
        };
        STATE.with_borrow_mut(|state| {
            if let Command::Start(expansion, timing, stock) = cmd {
                let Some(wing) = Wing::new(expansion, timing) else {
                    return 0;
                };
                *state = Some((wing, stock));
            }
            let Some((wing, stock)) = state else { return 0 };
            let mut shots = vec![];
            let ok = match cmd {
                Command::Start(..) => true,
                Command::Open(e, p) => wing.open(e, p).is_some(),
                Command::OpenDeckV1(e, p, n) => wing.open_deck_v1(e, p, n).is_some(),
                Command::MoveDeckV1(i, p) => wing.move_deck_v1(i, p),
                Command::Order(b, e, u) => wing.order(b, e, u, stock),
                Command::Dispatch(i, p) => wing.dispatch(i, p),
                Command::Recall(i) => wing.recall(i),
                Command::Damage(i, h) => wing.damage(i, h),
                Command::Destroy(i) => wing.destroy(i),
                Command::Step(c) => {
                    shots = wing.step(&c);
                    true
                }
            };
            if !ok {
                return 0;
            }
            OUTPUT.with_borrow_mut(|out| {
                out.clear();
                serde_json::to_writer(&mut *out, &(wing, stock, shots)).unwrap();
                out.len()
            })
        })
    }
    // Stateless match commands reuse the byte buffers but never touch STATE.
    #[unsafe(no_mangle)]
    pub extern "C" fn aviation_match() -> usize {
        INPUT.with_borrow(|input| OUTPUT.with_borrow_mut(|out| matchplay::apply(input, out)))
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn aviation_result() -> *const u8 {
        OUTPUT.with_borrow(|out| out.as_ptr())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn stinger_needs_direct_sight_and_a_strictly_closer_target() {
        assert_eq!(stinger_lock(0., 6., 6., 12., f64::INFINITY), 36.);
        assert_eq!(stinger_lock(0., 6.0001, 6., 12., f64::INFINITY), -1.);
        assert_eq!(stinger_lock(0., 6., 7., 5.9, f64::INFINITY), -1.);
        assert_eq!(stinger_lock(0., 6., 7., 12., 36.), -1.);
        assert_eq!(stinger_lock(f64::NAN, 0., 6., 12., 36.), -1.);
    }

    #[test]
    fn airfield_clearance_and_research() {
        assert!(!airfield_available(0, 10, false));
        assert!(airfield_available(1, 15, true));
        assert!(airfield_site(46.8, -7.2, true));
        assert!(!airfield_site(46.80001, 9., true));
        assert!(!airfield_site(21.3, 7.19999, true));
        assert!(airfield_site(21.3, 0., false));
        assert!(!airfield_site(f64::NAN, 0., false));
        assert_eq!(airfield_hp(true), 16500);
    }
    fn wing() -> Wing {
        let mut w = Wing::new(
            false,
            Timing {
                endurance: 20,
                repair: 5,
                refuel: 10,
            },
        )
        .unwrap();
        assert_eq!(w.open(9, [1., 2.]), None);
        assert_eq!(w.open(15, [1., 2.]), None);
        assert_eq!(w.open(10, [0., 0.]), Some(0));
        w
    }
    fn wait(w: &mut Wing, n: u32) {
        for _ in 0..n {
            w.step(&[]);
        }
    }
    fn train(w: &mut Wing, base: usize) {
        assert!(w.order(base, 14, false, &mut [100; 2]));
        wait(w, TRAIN_TICKS);
    }
    #[test]
    fn deck_motion_carries_queued_planes_but_not_airborne_arrivals() {
        let mut w = wing();
        for n in [0, CAPACITY + 1] {
            assert_eq!(w.open_deck_v1(11, [1., 1.], n), None);
        }
        assert!(!w.move_deck_v1(0, [2., 2.]));
        let deck = w.open_deck_v1(11, [1., 1.], 2).unwrap();
        train(&mut w, deck);
        train(&mut w, deck);
        let mut stock = [200; 2];
        assert!(!w.order(deck, 11, false, &mut stock));
        assert_eq!(stock, [200; 2]);
        for id in 0..2 {
            assert!(w.dispatch(id, [1., 1.]));
        }
        wait(&mut w, 2);
        for id in 0..2 {
            assert!(w.recall(id));
        }
        wait(&mut w, 1);
        assert_eq!(w.planes[0].phase, Phase::Hangar);
        let waiting = w.planes[1].phase;
        assert!(matches!(waiting, Phase::Waiting(_)));
        assert!(w.move_deck_v1(deck, [1., 1.]));
        assert_eq!(w.planes[1].phase, waiting);
        assert!(!w.move_deck_v1(deck, [f64::NAN, 0.]));
        assert!(w.move_deck_v1(deck, [2.125, 1.]));
        assert_eq!(w.planes[0].position, [2.125, 1.]);
        assert_eq!(w.planes[1].position, [1., 1.]);
        assert_eq!(w.planes[1].phase, Phase::Return);
        wait(&mut w, 1);
        assert_eq!(w.planes[1].position, [1.5, 1.]);
        assert!(w.dispatch(0, [5., 1.]));
        assert!(w.move_deck_v1(deck, [2.25, 1.]));
        assert_eq!(w.planes[0].position, [2.25, 1.]);
        assert!(w.destroy(deck));
        assert!(!w.move_deck_v1(deck, [3., 1.]));
        assert_eq!(w.planes[0].phase, Phase::Lost);
        wait(&mut w, 5);
        assert_eq!(w.planes[1].home, Some(0));
        assert_eq!(w.planes[1].phase, Phase::Hangar);
    }

    #[test]
    fn diverted_fighters_respect_the_last_reserved_deck_slot() {
        let mut w = wing();
        train(&mut w, 0);
        train(&mut w, 0);
        let deck = w.open_deck_v1(11, [1., 0.], 2).unwrap();
        assert!(w.order(deck, 11, false, &mut [100; 2]));
        for id in 0..2 {
            assert!(w.dispatch(id, [1., 0.]));
        }
        wait(&mut w, 2);
        assert!(w.destroy(0));
        wait(&mut w, TRAIN_TICKS);
        assert_eq!(w.planes[0].phase, Phase::Hangar);
        assert_eq!(w.planes[0].home, Some(deck));
        assert_eq!(w.planes[1].phase, Phase::Lost);
        assert_eq!(w.planes[2].home, Some(deck));
    }

    #[test]
    fn costs_and_both_epoch_eleven_steps_are_atomic() {
        let mut w = wing();
        w.open(10, [2., 3.]);
        let mut poor = [100, 99];
        assert!(!w.order(0, 10, false, &mut poor));
        assert_eq!(poor, [100, 99]);
        train(&mut w, 0);
        let mut stock = [120; 2];
        assert!(!w.order(0, 10, true, &mut stock));
        for (level, model) in MODELS.iter().enumerate().take(3).skip(1) {
            assert!(w.order(0, 11, true, &mut stock));
            assert!(!w.order(1, 11, true, &mut stock));
            wait(&mut w, 119);
            assert_eq!(w.level(), level - 1);
            w.step(&[]);
            assert_eq!(w.planes[0].hp, model.hp);
        }
        assert_eq!(stock, [0; 2]);
        assert!(!w.order(0, 11, true, &mut [100; 2]));
    }
    #[test]
    fn one_runway_takes_arrivals_before_departures() {
        let mut w = wing();
        for i in 0..3 {
            train(&mut w, 0);
            assert_eq!(w.planes.len(), i + 1)
        }
        for id in 0..2 {
            assert!(w.dispatch(id, [1., 0.]))
        }
        w.step(&[]);
        assert!(matches!(w.planes[1].phase, Phase::Queued(_)));
        w.step(&[]);
        assert!(w.dispatch(2, [3., 0.]));
        for i in 0..2 {
            assert!(w.recall(i))
        }
        w.step(&[]);
        assert_eq!(w.planes[0].phase, Phase::Hangar);
        assert!(matches!(w.planes[1].phase, Phase::Waiting(_)));
        w.step(&[]);
        assert_eq!(w.planes[1].phase, Phase::Hangar);
        assert!(matches!(w.planes[2].phase, Phase::Queued(_)));
        w.step(&[]);
        assert!(matches!(w.planes[2].phase, Phase::Patrol(_)));
    }
    #[test]
    fn loss_reserves_the_last_free_berth_only_once() {
        let mut w = wing();
        w.open(10, [1., 0.]);
        w.open(10, [2., 0.]);
        for _ in 0..14 {
            train(&mut w, 1)
        }
        for _ in 0..3 {
            train(&mut w, 0)
        }
        for id in 14..16 {
            assert!(w.dispatch(id, [0., 0.]))
        }
        wait(&mut w, 2);
        w.destroy(0);
        w.step(&[]);
        assert_eq!(w.planes[14].home, Some(1));
        assert_eq!(w.planes[15].home, Some(2));
        assert_eq!(w.planes[16].phase, Phase::Lost);
        assert!(!w.order(1, 10, false, &mut [100; 2]));
        wait(&mut w, 4);
        assert_eq!(w.planes[15].phase, Phase::Hangar);
    }
    #[test]
    fn return_ignores_contacts_and_relaunch_requires_full_repair() {
        let mut w = wing();
        train(&mut w, 0);
        w.dispatch(0, [100., 0.]);
        wait(&mut w, 11);
        assert_eq!(w.planes[0].position, [5., 0.]);
        assert!(w.damage(0, 25));
        let target = Contact {
            id: 2,
            position: [5., 0.],
            family: 5,
            armor: 0,
        };
        assert!(w.step(&[target]).is_empty());
        assert!(!w.dispatch(0, [5., 0.]));
        wait(&mut w, 9);
        assert_eq!(w.planes[0].phase, Phase::Hangar);
        wait(&mut w, 4);
        assert!(!w.dispatch(0, [5., 0.]));
        w.step(&[]);
        assert!(w.dispatch(0, [5., 0.]));
    }
    #[test]
    fn picks_nearest_air_target_then_id_and_drops_lost_contact() {
        let mut w = wing();
        train(&mut w, 0);
        w.dispatch(0, [2., 0.]);
        w.step(&[]);
        let a = Contact {
            id: 8,
            position: [6., 0.],
            family: 5,
            armor: 0,
        };
        let b = Contact { id: 4, ..a };
        let ground = Contact {
            id: 1,
            position: [0., 0.],
            family: 3,
            ..a
        };
        assert_eq!(
            w.step(&[ground, a, b]),
            [Shot {
                plane: 0,
                target: 4,
                damage: 21
            }]
        );
        assert!(w.step(&[]).is_empty());
        assert_eq!(w.planes[0].position, [0.5, 0.]);
        w.destroy(0);
        wait(&mut w, 20);
        assert_eq!(w.planes[0].phase, Phase::Lost);
    }
}
