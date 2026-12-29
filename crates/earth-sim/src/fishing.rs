//! Both profiles use the same dock and ordered fishing upgrades.
//! Timings are source milliseconds, independent of the host's game speed.

pub const SCHOOL_FOOD: u32 = 450;
pub const DOCK_HP: u32 = 2000;
pub const DOCK_WOOD: u32 = 175;
pub const DOCK_MS: u32 = 45000;
pub const BOAT_WOOD: u32 = 50;
pub const BOAT_MS: u32 = 30000;
pub const UPGRADE_MS: u32 = 45000;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Boat {
    pub object: u32,
    pub first_epoch: u32,
    pub hp: u32,
    pub speed_hundredths: u32,
}

pub const BOATS: [Boat; 5] = [
    Boat {
        object: 108,
        first_epoch: 2,
        hp: 120,
        speed_hundredths: 65,
    },
    Boat {
        object: 109,
        first_epoch: 4,
        hp: 280,
        speed_hundredths: 70,
    },
    Boat {
        object: 365,
        first_epoch: 8,
        hp: 420,
        speed_hundredths: 75,
    },
    Boat {
        object: 211,
        first_epoch: 11,
        hp: 700,
        speed_hundredths: 80,
    },
    Boat {
        object: 332,
        first_epoch: 13,
        hp: 900,
        speed_hundredths: 80,
    },
];

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Upgrade {
    pub to: Boat,
    pub food: u32,
    pub wood: u32,
}

/// The host supplies the number of completed consecutive upgrades, never the
/// highest epoch reached. A late start does not imply free research here.
pub fn available(epoch: u32, expansion: bool, completed: u32) -> Option<Boat> {
    let boat = *BOATS.get(completed as usize)?;
    (boat.first_epoch..=if expansion { 15 } else { 14 })
        .contains(&epoch)
        .then_some(boat)
}

pub fn next_upgrade(epoch: u32, expansion: bool, completed: u32) -> Option<Upgrade> {
    let cost = *[50, 105, 150, 130].get(completed as usize)?;
    let to = available(epoch, expansion, completed + 1)?;
    Some(Upgrade {
        to,
        food: cost,
        wood: cost,
    })
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn fishing_boat(epoch: u32, expansion: bool, completed: u32) -> u32 {
    available(epoch, expansion, completed).map_or(0, |b| b.object)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn epoch_alone_never_skips_an_upgrade() {
        for expansion in [false, true] {
            assert_eq!(fishing_boat(1, expansion, 0), 0);
            assert_eq!(fishing_boat(14, expansion, 0), 108);
            for (i, (epoch, object, cost)) in
                [(4, 109, 50), (8, 365, 105), (11, 211, 150), (13, 332, 130)]
                    .into_iter()
                    .enumerate()
            {
                let level = i as u32;
                assert_eq!(next_upgrade(epoch - 1, expansion, level), None);
                assert_eq!(fishing_boat(epoch - 1, expansion, level + 1), 0);
                let u = next_upgrade(epoch, expansion, level).unwrap();
                assert_eq!((u.to.object, u.food, u.wood), (object, cost, cost));
                assert_eq!(fishing_boat(epoch, expansion, level + 1), object);
            }
            assert_eq!(next_upgrade(14, expansion, 4), None);
            assert_eq!(next_upgrade(14, expansion, u32::MAX), None);
            assert_eq!(
                fishing_boat(15, expansion, 4),
                if expansion { 332 } else { 0 }
            );
            assert_eq!(fishing_boat(16, expansion, 4), 0);
        }
    }
}
