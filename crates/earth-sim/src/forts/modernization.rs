//! Standard fort upgrade chain. The first purchase replaces only early
//! towers. Raw attack, range and HP are reference units, not resolved hits
//! or world metres. Do not mix them with the revision 1–3 project table.
use super::{KIND_GATE, KIND_TOWER, KIND_WALL};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Upgrade {
    pub epoch: u32,
    pub stone: u32,
    pub raw_time: u32,
    pub wall: u32,
    pub gate: u32,
    pub tower: u32,
    pub attack: u32,
    pub range: u32,
}

impl Upgrade {
    pub fn health(self, kind: u32) -> Option<u32> {
        match kind {
            KIND_WALL => Some(self.wall),
            KIND_GATE => Some(self.gate),
            KIND_TOWER => Some(self.tower),
            _ => None,
        }
    }

    /// The project uses the same accelerated clock as hospital research.
    pub fn ticks(self) -> u32 {
        self.raw_time / 500
    }
}

// Level zero is the initial stock. Wall and gate are buildable from epoch
// III independently of the first tower purchase.
const LEVELS: [Upgrade; 8] = [
    Upgrade {
        epoch: 1,
        stone: 0,
        raw_time: 0,
        wall: 7000,
        gate: 14000,
        tower: 1000,
        attack: 50,
        range: 4,
    },
    Upgrade {
        epoch: 3,
        stone: 50,
        raw_time: 45000,
        wall: 7000,
        gate: 14000,
        tower: 1450,
        attack: 68,
        range: 4,
    },
    Upgrade {
        epoch: 4,
        stone: 100,
        raw_time: 45000,
        wall: 7750,
        gate: 16000,
        tower: 1750,
        attack: 75,
        range: 5,
    },
    Upgrade {
        epoch: 6,
        stone: 150,
        raw_time: 45000,
        wall: 10000,
        gate: 20000,
        tower: 3125,
        attack: 140,
        range: 5,
    },
    Upgrade {
        epoch: 8,
        stone: 200,
        raw_time: 45000,
        wall: 12000,
        gate: 24000,
        tower: 4625,
        attack: 180,
        range: 6,
    },
    Upgrade {
        epoch: 10,
        stone: 250,
        raw_time: 45000,
        wall: 15000,
        gate: 30000,
        tower: 4875,
        attack: 225,
        range: 7,
    },
    Upgrade {
        epoch: 13,
        stone: 300,
        raw_time: 10000,
        wall: 18000,
        gate: 36000,
        tower: 5250,
        attack: 350,
        range: 8,
    },
    Upgrade {
        epoch: 15,
        stone: 100,
        raw_time: 45000,
        wall: 18000,
        gate: 36000,
        tower: 5500,
        attack: 350,
        range: 9,
    },
];

pub fn level(expansion: bool, rank: u32) -> Option<Upgrade> {
    LEVELS
        .get(rank as usize)
        .copied()
        .filter(|row| expansion || row.epoch <= 14)
}

/// Return the only legal next rank. Starting in a later epoch does not
/// implicitly satisfy prerequisites.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn fort_upgrade_next(expansion: bool, epoch: u32, current: u32) -> u32 {
    if epoch > if expansion { 15 } else { 14 } {
        return 0;
    }
    let next = current.saturating_add(1);
    if level(expansion, next).is_some_and(|row| row.epoch <= epoch) {
        next
    } else {
        0
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn fort_upgrade_field(expansion: bool, rank: u32, field: u32) -> u32 {
    let Some(row) = level(expansion, rank) else {
        return 0;
    };
    match field {
        0 => row.epoch,
        KIND_WALL | KIND_GATE | KIND_TOWER => row.health(field).unwrap_or_default(),
        4 => row.stone,
        5 => row.ticks(),
        6 => row.attack,
        7 => row.range,
        8 => row.range + 1,
        _ => 0,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn sequential_and_profile_limited() {
        for (expansion, last, cap) in [(false, 6, 14), (true, 7, 15)] {
            let mut paid = 0;
            for rank in 1..=last {
                let row = level(expansion, rank).unwrap();
                assert_eq!(fort_upgrade_next(expansion, row.epoch - 1, rank - 1), 0);
                assert_eq!(fort_upgrade_next(expansion, row.epoch, rank - 1), rank);
                assert_eq!(fort_upgrade_next(expansion, cap, rank - 1), rank);
                assert_eq!(row.ticks(), if rank == 6 { 20 } else { 90 });
                paid += row.stone;
            }
            assert_eq!(paid, if expansion { 1150 } else { 1050 });
            for rank in [last, last + 1, u32::MAX] {
                assert_eq!(fort_upgrade_next(expansion, cap, rank), 0);
            }
            assert_eq!(fort_upgrade_next(expansion, cap + 1, 0), 0);
        }
        assert_eq!(fort_upgrade_field(false, 7, 0), 0);
        assert_eq!(fort_upgrade_field(true, 7, 0), 15);
        assert_eq!(fort_upgrade_field(true, 1, 99), 0);
    }

    #[test]
    fn tower_changes_before_wall_and_gate() {
        let start = level(false, 0).unwrap();
        let first = level(false, 1).unwrap();
        assert_ne!(first.tower, start.tower);
        for kind in [KIND_GATE, KIND_WALL] {
            assert_eq!(first.health(kind), start.health(kind));
            assert_ne!(first.health(kind), level(false, 2).unwrap().health(kind));
        }
    }
}
