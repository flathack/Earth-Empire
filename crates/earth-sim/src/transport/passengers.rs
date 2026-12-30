//! Decide the complete transfer before the host moves any entity.
use super::{ferry_room, shore_transfer, transport_can_land, transport_room, transport_slots};
use crate::{navigation::Point, siege::siege_tower_capacity, terrain::Terrain};

#[derive(Debug, PartialEq, Eq)]
#[repr(u32)]
pub enum Refusal {
    Afflicted = 1,
    Target,
    Hold,
    Unit,
    TowerReach,
    Beach,
}

#[derive(Clone, Copy)]
pub enum Carrier {
    Ferry { revision: u32, level: u32 },
    Tower { object: u32, siege: u32 },
}

#[derive(Clone, Copy)]
pub struct Hold {
    pub carrier: Carrier,
    pub position: Point,
    pub alive: bool,
    pub busy: bool,
}

pub struct Passenger {
    pub point: Point,
    pub object: u32,
    pub alive: bool,
    pub afflicted: bool,
    pub loaded_tower: bool,
    pub tower_eligible: bool,
}

pub struct Field<'a> {
    pub terrain: Option<&'a Terrain>,
    pub river: bool,
    pub blocks: &'a [[f64; 3]],
}

impl Field<'_> {
    pub fn tower(&self, from: Point, to: Point, count: u32) -> Option<Vec<Point>> {
        crate::tower_transfer::transfer(from, to, count, self.blocks, |a, b| {
            if let Some(t) = self.terrain {
                return t.segment(a, b, false);
            }
            (0..=16).all(|i| {
                let t = f64::from(i) / 16.;
                let x = a[0] + (b[0] - a[0]) * t;
                let z = a[1] + (b[1] - a[1]) * t;
                x.abs().max(z.abs()) <= 50. && (!self.river || z.abs() >= 4. || x.abs() < 5.)
            })
        })
    }

    fn beach(&self, from: Point, p: Point) -> bool {
        shore_transfer(from[0], from[1], p[0], p[1], self.river)
            && self.terrain.map_or_else(
                || p[0].abs() <= 50. && p[1].abs() <= 50.,
                |t| t.surface(p, 0.35, false),
            )
    }
}

impl Hold {
    pub fn board(
        &self,
        field: &Field,
        owned: bool,
        aboard: &[u32],
        group: &[Passenger],
    ) -> Result<(), Refusal> {
        use Refusal::*;
        if group.iter().any(|u| u.afflicted) {
            return Err(Afflicted);
        }
        match self.carrier {
            Carrier::Tower { object, siege } => {
                if siege != 5 || !self.alive || !owned {
                    return Err(Target);
                }
                if self.busy
                    || group.is_empty()
                    || aboard.len() + group.len() > siege_tower_capacity(object) as usize
                {
                    return Err(Hold);
                }
                if group.iter().any(|u| !u.alive || !u.tower_eligible) {
                    return Err(Unit);
                }
                if group
                    .iter()
                    .any(|u| field.tower(self.position, u.point, 0).is_none())
                {
                    return Err(TowerReach);
                }
            }
            Carrier::Ferry { revision, level } => {
                if group.iter().any(|u| u.loaded_tower) {
                    return Err(Hold);
                }
                if revision == 0 || !self.alive || !owned {
                    return Err(Target);
                }
                let slots = |object| transport_slots(revision, object);
                let used = aboard.iter().copied().map(slots).sum();
                let needed = group.iter().map(|u| slots(u.object)).sum();
                let fits = match revision {
                    4 | 5 => ferry_room(level, used, needed),
                    _ => transport_room(revision, used, needed),
                };
                if self.busy || !fits {
                    return Err(Hold);
                }
                if group
                    .iter()
                    .any(|u| !u.alive || !field.beach(self.position, u.point))
                {
                    return Err(Beach);
                }
            }
        }
        Ok(())
    }

    pub fn unload(&self, selected: u32, count: u32) -> Result<(), Refusal> {
        if selected != 1 || !transport_can_land(count, self.busy) {
            return Err(Refusal::Hold);
        }
        match self.carrier {
            Carrier::Tower { object, siege } => {
                if siege != 5 || !self.alive {
                    return Err(Refusal::Hold);
                }
                if count > siege_tower_capacity(object) {
                    return Err(Refusal::TowerReach);
                }
            }
            Carrier::Ferry { revision: 0, .. } => return Err(Refusal::Hold),
            _ => {}
        }
        Ok(())
    }
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::RefCell;
    thread_local! { static ROWS:RefCell<Vec<[f64;4]>>=const{RefCell::new(Vec::new())}; }
    #[unsafe(no_mangle)]
    pub extern "C" fn passenger_rows(count: usize) -> *mut f64 {
        ROWS.with_borrow_mut(|rows| {
            rows.resize(count, [0.; 4]);
            rows.as_mut_ptr().cast()
        })
    }

    fn hold(
        object: u32,
        revision: u32,
        level: u32,
        alive: bool,
        busy: bool,
        position: Point,
    ) -> Hold {
        let carrier = if object != 0 {
            Carrier::Tower {
                object,
                siege: revision,
            }
        } else {
            Carrier::Ferry { revision, level }
        };
        Hold {
            carrier,
            alive,
            busy,
            position,
        }
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn passenger_board(
        object: u32,
        revision: u32,
        level: u32,
        alive: bool,
        busy: bool,
        owned: bool,
        x: f64,
        z: f64,
        aboard: usize,
        generated: bool,
        river: bool,
        blocks: usize,
    ) -> u32 {
        let ship = hold(object, revision, level, alive, busy, [x, z]);
        ROWS.with_borrow(|rows| {
            let Some((old, new)) = rows.split_at_checked(aboard) else {
                return Refusal::Hold as u32;
            };
            let cargo: Vec<_> = old.iter().map(|r| r[2] as u32).collect();
            let group: Vec<_> = new
                .iter()
                .map(|&[x, z, id, bits]| {
                    let flags = bits as u32;
                    Passenger {
                        point: [x, z],
                        object: id as u32,
                        alive: flags & 1 != 0,
                        afflicted: flags & 2 != 0,
                        loaded_tower: flags & 4 != 0,
                        tower_eligible: flags & 8 != 0,
                    }
                })
                .collect();
            crate::terrain::wasm::with_field(generated, river, blocks, |field| {
                ship.board(&field, owned, &cargo, &group)
                    .map_or_else(|e| e as u32, |()| 0)
            })
            .unwrap_or(Refusal::Hold as u32)
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn passenger_unload(
        object: u32,
        revision: u32,
        alive: bool,
        busy: bool,
        selected: u32,
        count: u32,
    ) -> u32 {
        hold(object, revision, 0, alive, busy, [0.; 2])
            .unload(selected, count)
            .map_or_else(|e| e as u32, |()| 0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn unit() -> Passenger {
        Passenger {
            point: [15., 4.],
            object: 32,
            alive: true,
            afflicted: false,
            loaded_tower: false,
            tower_eligible: true,
        }
    }
    #[test]
    fn refits_change_room_but_never_allow_the_opposite_bank() {
        let field = Field {
            river: true,
            terrain: None,
            blocks: &[],
        };
        let mut ship = Hold {
            carrier: Carrier::Ferry {
                revision: 5,
                level: 0,
            },
            position: [15., 1.],
            alive: true,
            busy: false,
        };
        let cargo = [32; 9];
        let mut rider = Passenger {
            object: 2,
            ..unit()
        };
        assert_eq!(
            ship.board(&field, true, &cargo, std::slice::from_ref(&rider)),
            Err(Refusal::Hold)
        );
        ship.carrier = Carrier::Ferry {
            revision: 5,
            level: 5,
        };
        assert_eq!(
            ship.board(&field, true, &cargo, std::slice::from_ref(&rider)),
            Ok(())
        );
        rider.point[1] = -4.;
        assert_eq!(
            ship.board(&field, true, &cargo, &[unit(), rider]),
            Err(Refusal::Beach)
        );
        assert_eq!(ship.unload(2, 1), Err(Refusal::Hold));
    }
    #[test]
    fn a_wall_blocks_entry_for_the_entire_group() {
        let field = Field {
            river: false,
            terrain: None,
            blocks: &[[16., 4., -0.4]],
        };
        let tower = Hold {
            carrier: Carrier::Tower {
                object: 103,
                siege: 5,
            },
            position: [14., 4.],
            alive: true,
            busy: false,
        };
        let far = Passenger {
            point: [17., 4.],
            ..unit()
        };
        assert_eq!(tower.board(&field, true, &[], &[unit()]), Ok(()));
        assert_eq!(
            tower.board(&field, true, &[], &[unit(), far]),
            Err(Refusal::TowerReach)
        );
        assert_eq!(tower.unload(1, 9), Err(Refusal::TowerReach));
        assert_eq!(tower.unload(1, 8), Ok(()));
    }
}
