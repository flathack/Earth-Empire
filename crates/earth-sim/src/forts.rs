//! Free fortifications. Distances are world metres.
//! Revision 1 preserves the values first shipped in #176. Revision 2 keeps
//! those provisional balance values and makes the complete rule table
//! (prices, refunds, tower fire, upgrades, sight and Ishtar) explicit in the
//! deterministic core. A wall chain leaves less than a pedestrian diameter
//! between neighbours.
pub mod gate;
pub mod joint;
pub mod modernization;
pub mod targeting;
use crate::construction::building_refund;
use crate::vision::vision_radius;
use crate::wonder_effects::{wonder_ishtar, wonder_scale};

/// Revision 3 also allows turning the centre of a straight wall into a gate.
/// Revision 4 adds independently researched fort ranks.
pub const LATEST: u32 = 4;
pub const KIND_WALL: u32 = 1;
pub const KIND_GATE: u32 = 2;
pub const KIND_TOWER: u32 = 3;
pub const FAMILY: u8 = 3;
pub const WALL_OBJECT: u32 = 0x10001;
pub const TOWER_OBJECT: u32 = 0x10002;
pub const GATE_OBJECT: u32 = 0x10003;

#[derive(Clone, Copy)]
struct Fort {
    wood: u32,
    stone: u32,
    ticks: u32,
    hp: u32,
}

// Project values until the local comparison matches are available.
const PROJECT: [Fort; 3] = [
    Fort {
        wood: 0,
        stone: 15,
        ticks: 35,
        hp: 450,
    },
    Fort {
        wood: 30,
        stone: 60,
        ticks: 90,
        hp: 750,
    },
    Fort {
        wood: 75,
        stone: 100,
        ticks: 140,
        hp: 900,
    },
];

fn fort(revision: u32, kind: u32) -> Option<Fort> {
    let table: &[Fort; 3] = match revision {
        1..=LATEST => &PROJECT,
        _ => return None,
    };
    let index = match kind {
        KIND_WALL => 0,
        KIND_GATE => 1,
        KIND_TOWER => 2,
        _ => return None,
    };
    Some(table[index])
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn fort_latest() -> u32 {
    LATEST
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn fort_supported(revision: u32) -> bool {
    matches!(revision, 1..=LATEST)
}

/// Project identifiers stay outside the edition object families.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn fort_object(kind: u32) -> u32 {
    match kind {
        KIND_WALL => WALL_OBJECT,
        KIND_GATE => GATE_OBJECT,
        KIND_TOWER => TOWER_OBJECT,
        _ => 0,
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn fort_available(revision: u32, kind: u32, epoch: u32) -> bool {
    match revision {
        1..=LATEST => match kind {
            KIND_WALL | KIND_GATE => (3..=15).contains(&epoch),
            KIND_TOWER => (1..=15).contains(&epoch),
            _ => false,
        },
        _ => false,
    }
}

/// Resource fields follow the shared tribute order: 0 food, 1 wood, 2 stone,
/// 3 gold, 4 iron.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn fort_price(revision: u32, kind: u32, resource: u32) -> u32 {
    let Some(f) = fort(revision, kind) else {
        return 0;
    };
    match resource {
        1 => f.wood,
        2 => f.stone,
        _ => 0,
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn fort_ticks(revision: u32, kind: u32) -> u32 {
    fort(revision, kind).map_or(0, |f| f.ticks)
}

/// Generic university stability research never upgrades fortifications.
/// Fort-specific modernization is a separate rule and still open.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn fort_hp(revision: u32, kind: u32, building_bonus: u32) -> u32 {
    let _ = building_bonus;
    fort(revision, kind).map_or(0, |f| f.hp)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn fort_sight(revision: u32, kind: u32, extra: u32) -> u32 {
    if fort(revision, kind).is_none() {
        return 0;
    }
    vision_radius(true, false, extra)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn fort_refund(revision: u32, cost: f64, left: f64, total: f64) -> f64 {
    if !fort_supported(revision) {
        return 0.;
    }
    building_refund(cost, left, total)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn gate_passable(revision: u32, remaining: u32, mutual: bool) -> bool {
    fort_supported(revision) && remaining == 0 && mutual
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn wall_count(dx: f64, dz: f64) -> u32 {
    let length = dx.hypot(dz);
    if !(1.0..=48.).contains(&length) {
        return 0;
    }
    (length / 2.).ceil() as u32 + 1
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn wall_axis(a: f64, b: f64, index: u32, count: u32) -> f64 {
    if !(2..=25).contains(&count) || index >= count {
        return f64::NAN;
    }
    if index == count - 1 {
        return b;
    }
    a + (b - a) * f64::from(index) / f64::from(count - 1)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn tower_range(revision: u32) -> f64 {
    if fort_supported(revision) { 9. } else { 0. }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn tower_damage(revision: u32, distance: f64, hostile: bool) -> u32 {
    if hostile && (0.0..=tower_range(revision)).contains(&distance) && fort_supported(revision) {
        12
    } else {
        0
    }
}

/// Select the nearest eligible target, breaking ties by stable entity ID.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn tower_prefer(
    revision: u32,
    distance: f64,
    id: u32,
    best: f64,
    previous: u32,
) -> bool {
    fort_supported(revision) && (distance < best || (distance == best && id < previous))
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn tower_reload(revision: u32) -> u32 {
    if fort_supported(revision) { 10 } else { 0 }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn fort_ishtar(revision: u32, base: u32, tournament: bool) -> u32 {
    if fort_supported(revision) {
        wonder_ishtar(base, tournament)
    } else {
        base
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn fort_scale(revision: u32, hp: u32, previous: u32, next: u32) -> u32 {
    if fort_supported(revision) {
        wonder_scale(hp, previous, next)
    } else {
        hp
    }
}

/// A candidate's displacement is measured from the selected wall, in
/// multiples of one freely oriented step. No rounding to a map grid.
/// Each side must supply its immediate neighbour and one more section.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn gate_slot(revision: u32, dx: f64, dz: f64, x: f64, z: f64) -> u32 {
    const EPS: f64 = 1e-6;
    if !(3..=LATEST).contains(&revision) || !(1.5 - EPS..=2. + EPS).contains(&dx.hypot(dz)) {
        return 0;
    }
    for (i, factor) in [-2., -1., 1., 2.].into_iter().enumerate() {
        if (x - dx * factor).hypot(z - dz * factor) <= EPS {
            return 1 << i;
        }
    }
    0
}

/// Persisted construction and health fields. The host resolves the owner,
/// world position and neighbours before applying a transition.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct FortState {
    pub kind: u32,
    pub total: u32,
    pub left: u32,
    pub hp: u32,
    pub maximum: u32,
    pub ishtar_base: Option<u32>,
}

/// Keep the live game's initial HP and weapon balance. Scale by each
/// family's relative improvement, rounding once from the original base.
fn ranked(revision: u32, kind: u32, rank: u32, third: u32) -> Option<Fort> {
    let mut spec = fort(revision, kind)?;
    if rank != 0 {
        if revision != 4 {
            return None;
        }
        let base = modernization::level(true, 0)?.health(kind)?;
        let current = modernization::level(true, rank)?.health(kind)?;
        spec.hp = (spec.hp * current).div_ceil(base);
    }
    spec.ticks = crate::civilization::civ_build_time(third, spec.ticks);
    spec.hp = crate::civilization::civ_building_health(third, spec.hp);
    Some(spec)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn fort_rank_hp(revision: u32, kind: u32, rank: u32) -> u32 {
    ranked(revision, kind, rank, 0).map_or(0, |f| f.hp)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn tower_bonus(revision: u32, rank: u32) -> u32 {
    if revision != 4 {
        return 0;
    }
    modernization::level(true, rank).map_or(0, |row| row.range - 4)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn tower_rank_damage(revision: u32, rank: u32, distance: f64, hostile: bool) -> u32 {
    if rank == 0 {
        return tower_damage(revision, distance, hostile);
    }
    let Some(row) = modernization::level(true, rank) else {
        return 0;
    };
    let range = tower_range(revision) + f64::from(tower_bonus(revision, rank));
    if revision != 4 || !hostile || !(0.0..=range).contains(&distance) {
        return 0;
    }
    (tower_damage(revision, 0., true) * row.attack).div_ceil(50)
}

impl FortState {
    pub fn valid(self, revision: u32, epoch: u32, tournament: bool, rank: u32) -> bool {
        self.valid_with_bonus(revision, epoch, tournament, rank, 0)
    }

    pub fn valid_with_bonus(
        self,
        revision: u32,
        epoch: u32,
        tournament: bool,
        rank: u32,
        third: u32,
    ) -> bool {
        let Some(spec) = ranked(revision, self.kind, rank, third) else {
            return false;
        };
        fort_available(revision, self.kind, epoch)
            && self.total == spec.ticks
            && self.left <= self.total
            && (1..=self.maximum).contains(&self.hp)
            && match self.ishtar_base {
                None => self.maximum == spec.hp,
                Some(base) => {
                    self.left == 0
                        && base == spec.hp
                        && self.maximum == fort_ishtar(revision, base, tournament)
                }
            }
    }

    pub fn convert(self, revision: u32, epoch: u32, tournament: bool, rank: u32) -> Option<Self> {
        self.convert_with_bonus(revision, epoch, tournament, rank, 0)
    }

    pub fn convert_with_bonus(
        self,
        revision: u32,
        epoch: u32,
        tournament: bool,
        rank: u32,
        third: u32,
    ) -> Option<Self> {
        if !(3..=LATEST).contains(&revision)
            || self.kind != KIND_WALL
            || self.left != 0
            || !self.valid_with_bonus(revision, epoch, tournament, rank, third)
            || !fort_available(revision, KIND_GATE, epoch)
        {
            return None;
        }
        let gate = ranked(revision, KIND_GATE, rank, third)?;
        let ishtar_base = self.ishtar_base.map(|_| gate.hp);
        let maximum = ishtar_base.map_or(gate.hp, |base| fort_ishtar(revision, base, tournament));
        Some(Self {
            kind: KIND_GATE,
            total: gate.ticks,
            left: 0,
            hp: fort_scale(revision, self.hp, self.maximum, maximum),
            maximum,
            ishtar_base,
        })
    }
}

#[cfg(target_arch = "wasm32")]
mod state_adapter {
    use super::*;
    use std::cell::Cell;

    thread_local! {
        static RESULT: Cell<[u32; 4]> = const { Cell::new([0; 4]) };
    }

    // Zero means rejected. The result is consumed synchronously by the host.
    #[unsafe(no_mangle)]
    pub extern "C" fn fort_state(
        revision: u32,
        epoch: u32,
        tournament: bool,
        kind: u32,
        total: u32,
        left: u32,
        hp: u32,
        maximum: u32,
        base: u32,
        convert: bool,
        rank: u32,
        third: u32,
    ) -> *const u32 {
        let state = FortState {
            kind,
            total,
            left,
            hp,
            maximum,
            ishtar_base: (base != 0).then_some(base),
        };
        let next = if convert {
            state.convert_with_bonus(revision, epoch, tournament, rank, third)
        } else {
            state
                .valid_with_bonus(revision, epoch, tournament, rank, third)
                .then_some(state)
        };
        let Some(next) = next else {
            return std::ptr::null();
        };
        RESULT.with(|out| {
            out.set([
                next.total,
                next.hp,
                next.maximum,
                next.ishtar_base.unwrap_or(0),
            ]);
            out.as_ptr().cast()
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_damage_level_survives_conversion_and_reload() {
        for tournament in [false, true] {
            for ishtar_base in [None, Some(450)] {
                let maximum = ishtar_base.map_or(450, |base| fort_ishtar(3, base, tournament));
                for hp in 1..=maximum {
                    let wall = FortState {
                        kind: KIND_WALL,
                        total: 35,
                        left: 0,
                        hp,
                        maximum,
                        ishtar_base,
                    };
                    let gate = wall.convert(3, 3, tournament, 0).unwrap();
                    assert!(gate.valid(3, 3, tournament, 0));
                    assert_eq!(gate.kind, KIND_GATE);
                    assert_eq!(gate.ishtar_base, ishtar_base.map(|_| 750));
                    assert_eq!(gate.hp, (hp * gate.maximum).div_ceil(maximum));
                    assert!(gate.convert(3, 3, tournament, 0).is_none());
                    for rev in [1, 2] {
                        assert!(wall.valid(rev, 3, tournament, 0));
                        assert!(wall.convert(rev, 3, tournament, 0).is_none());
                    }
                }
            }
        }
    }

    #[test]
    fn civilization_health_stacks_after_ranks_before_ishtar_and_survives_conversion() {
        let third = 1 << 20;
        for rank in 0..=7 {
            let boosted = |kind| (fort_rank_hp(4, kind, rank) * 3).div_ceil(2);
            for (kind, total) in [(KIND_WALL, 35), (KIND_TOWER, 140), (KIND_GATE, 90)] {
                let unfinished = FortState {
                    kind,
                    total,
                    left: total,
                    hp: 1,
                    maximum: boosted(kind),
                    ishtar_base: None,
                };
                assert!(unfinished.valid_with_bonus(4, 15, false, rank, third));
                assert!(!unfinished.valid(4, 15, false, rank));
                assert!(
                    unfinished
                        .convert_with_bonus(4, 15, false, rank, third)
                        .is_none()
                );
            }
            for tournament in [false, true] {
                for active in [false, true] {
                    let maximum = |kind| {
                        if active {
                            fort_ishtar(4, boosted(kind), tournament)
                        } else {
                            boosted(kind)
                        }
                    };
                    let wall = FortState {
                        kind: KIND_WALL,
                        total: 35,
                        left: 0,
                        hp: 307,
                        maximum: maximum(KIND_WALL),
                        ishtar_base: active.then(|| boosted(KIND_WALL)),
                    };
                    assert!(wall.convert(4, 15, tournament, rank).is_none());
                    let gate = wall
                        .convert_with_bonus(4, 15, tournament, rank, third)
                        .unwrap();
                    assert_eq!(gate.maximum, maximum(KIND_GATE));
                    assert_eq!(gate.ishtar_base, active.then(|| boosted(KIND_GATE)));
                    assert_eq!(gate.hp, (wall.hp * gate.maximum).div_ceil(wall.maximum));
                    assert!(gate.valid_with_bonus(4, 15, tournament, rank, third));
                    assert!(!gate.valid(4, 15, tournament, rank));
                    let forged = FortState {
                        maximum: gate.maximum + 1,
                        ..gate
                    };
                    assert!(!forged.valid_with_bonus(4, 15, tournament, rank, third));
                }
            }
        }
    }

    #[test]
    fn upgraded_towers_keep_base_scale_and_fail_closed() {
        for rank in 0..=7 {
            let range = tower_range(4) + f64::from(tower_bonus(4, rank));
            assert!(tower_rank_damage(4, rank, range, true) >= 12);
            assert_eq!(tower_rank_damage(4, rank, range + 0.001, true), 0);
            assert_eq!(tower_rank_damage(4, rank, range, false), 0);
        }
        assert_eq!(fort_rank_hp(4, KIND_TOWER, 1), 1305);
        assert_eq!(fort_rank_hp(4, KIND_GATE, 2), 858);
        assert_eq!(fort_rank_hp(4, KIND_WALL, 2), 499);
        for (rev, rank) in [(3, 1), (4, 8), (5, 0)] {
            assert_eq!(fort_rank_hp(rev, KIND_GATE, rank), 0);
            assert_eq!(tower_rank_damage(rev, rank, 1., true), 0);
        }
    }

    #[test]
    fn exact_endpoints_and_no_walkable_gaps() {
        for i in 100..=4800 {
            let length = f64::from(i) / 100.;
            let n = wall_count(length, 0.);
            let spacing = length / f64::from(n - 1);
            assert!((1.0..=2.).contains(&spacing));
            assert_eq!(wall_axis(0.123, length, 0, n), 0.123);
            assert_eq!(wall_axis(0.123, length, n - 1, n), length);
        }
        for d in [0., 0.99, 48.01, f64::NAN, f64::INFINITY] {
            assert_eq!(wall_count(d, 0.), 0);
        }
    }

    #[test]
    fn revisions_preserve_the_table_and_version_every_rule() {
        assert_eq!(fort_latest(), 4);
        assert_eq!(fort_object(KIND_WALL), 0x10001);
        assert_eq!(fort_object(KIND_GATE), 0x10003);
        assert_eq!(fort_object(KIND_TOWER), 0x10002);
        assert_eq!(fort_object(99), 0);
        for revision in [1, 2, 3, 4] {
            assert!(fort_supported(revision));
            for kind in [KIND_WALL, KIND_GATE, KIND_TOWER] {
                assert!(!fort_available(revision, kind, 0));
            }
            assert!(fort_available(revision, KIND_WALL, 3));
            assert!(!fort_available(revision, KIND_WALL, 2));
            assert!(fort_available(revision, KIND_GATE, 3));
            assert!(fort_available(revision, KIND_TOWER, 1));
            assert_eq!(
                [
                    fort_price(revision, KIND_WALL, 2),
                    fort_price(revision, KIND_WALL, 1),
                    fort_ticks(revision, KIND_WALL),
                    fort_hp(revision, KIND_WALL, 0),
                ],
                [15, 0, 35, 450]
            );
            assert_eq!(
                [
                    fort_price(revision, KIND_GATE, 2),
                    fort_price(revision, KIND_GATE, 1),
                    fort_ticks(revision, KIND_GATE),
                    fort_hp(revision, KIND_GATE, 150),
                ],
                [60, 30, 90, 750]
            );
            assert_eq!(
                [
                    fort_price(revision, KIND_TOWER, 2),
                    fort_price(revision, KIND_TOWER, 1),
                    fort_ticks(revision, KIND_TOWER),
                    fort_hp(revision, KIND_TOWER, 150),
                ],
                [100, 75, 140, 900]
            );
            assert_eq!(fort_sight(revision, KIND_WALL, 0), 12);
            assert_eq!(fort_sight(revision, KIND_TOWER, 3), 15);
            assert_eq!(fort_refund(revision, 150., 1., 3.), 50.);
            assert_eq!(fort_refund(revision, 100., 2., 3.), 66.);
            assert!(gate_passable(revision, 0, true));
            assert!(!gate_passable(revision, 1, true));
            assert!(!gate_passable(revision, 0, false));
            assert_eq!(tower_range(revision), 9.);
            assert_eq!(tower_damage(revision, 9., true), 12);
            assert_eq!(tower_damage(revision, 9.001, true), 0);
            assert_eq!(tower_damage(revision, 1., false), 0);
            assert!(tower_prefer(revision, 8., 2, 8., 3));
            assert!(!tower_prefer(revision, 8., 3, 8., 2));
            assert_eq!(tower_reload(revision), 10);
            assert_eq!(fort_ishtar(revision, 450, false), 675);
            assert_eq!(fort_ishtar(revision, 450, true), 900);
            assert_eq!(fort_scale(revision, 101, 450, 675), 152);
            assert_eq!(fort_scale(revision, 300, 900, 450), 150);
        }
    }

    #[test]
    fn gate_requires_two_complete_flanks_without_snapping() {
        let mask = [-2., -1., 1., 2.].into_iter().fold(0, |mask, k| {
            mask | gate_slot(3, 1.2, -1.6, k * 1.2, k * -1.6)
        });
        assert_eq!(mask, 15);
        assert_eq!(gate_slot(3, 1.5, 0., -3., 0.), 1);
        assert_eq!(gate_slot(3, 1.5, 0., -3., 0.001), 0);
        assert_eq!(gate_slot(3, 2.1, 0., -2.1, 0.), 0);
        assert_eq!(gate_slot(3, f64::NAN, 0., 0., 0.), 0);
        for old in [1, 2, 5] {
            assert_eq!(gate_slot(old, 2., 0., -2., 0.), 0);
        }
    }

    #[test]
    fn unsupported_revisions_fail_closed() {
        for revision in [0, 5, u32::MAX] {
            assert!(!fort_supported(revision));
            assert!(!fort_available(revision, KIND_WALL, 3));
            assert_eq!(fort_price(revision, KIND_WALL, 2), 0);
            assert_eq!(fort_ticks(revision, KIND_WALL), 0);
            assert_eq!(fort_hp(revision, KIND_WALL, 0), 0);
            assert_eq!(fort_sight(revision, KIND_WALL, 0), 0);
            assert_eq!(fort_refund(revision, 15., 1., 2.), 0.);
            assert!(!gate_passable(revision, 0, true));
            assert_eq!(tower_range(revision), 0.);
            assert_eq!(tower_damage(revision, 1., true), 0);
            assert!(!tower_prefer(revision, 1., 1, 2., 2));
            assert_eq!(tower_reload(revision), 0);
            assert_eq!(fort_ishtar(revision, 450, true), 450);
            assert_eq!(fort_scale(revision, 101, 450, 675), 101);
        }
        assert_eq!(fort_price(1, 99, 2), 0);
        assert_eq!(fort_ticks(1, 0), 0);
    }
}
