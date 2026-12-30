//! Resolve a command against the current world, before mutating any object.
//! Keep the submitted list intact for commands requiring one explicit ID.
use crate::march::formation::MAX_GROUP;

#[derive(Debug, PartialEq)]
pub struct Selection {
    pub indices: Vec<usize>,
    pub target: Option<usize>,
}

#[derive(Debug, PartialEq)]
pub enum Reject {
    Invalid,
    Ownership,
}

/// Wildlife uses negative IDs. The target may be hostile or neutral. Its visibility and suitability
/// are checked separately by the order handler.
pub fn resolve(
    seat: u32,
    requested: &[i64],
    target: Option<i64>,
    world: impl IntoIterator<Item = (i64, i32)>,
) -> Result<Selection, Reject> {
    if seat >= 8 || !(1..=MAX_GROUP).contains(&requested.len()) {
        return Err(Reject::Invalid);
    }
    let mut ids = requested.to_vec();
    ids.sort_unstable();
    ids.dedup();
    if ids[0] <= 0 {
        return Err(Reject::Ownership);
    }
    let mut seen = [false; MAX_GROUP];
    let mut indices = Vec::with_capacity(ids.len());
    let mut found = None;
    for (i, (id, owner)) in world.into_iter().enumerate() {
        if target == Some(id) && found.is_none() {
            found = Some(i);
        }
        if id < ids[0] || id > ids[ids.len() - 1] {
            continue;
        }
        if let Ok(slot) = ids.binary_search(&id) {
            if owner != seat as i32 || seen[slot] {
                return Err(Reject::Ownership);
            }
            seen[slot] = true;
            indices.push(i);
        }
    }
    if indices.len() != ids.len() {
        return Err(Reject::Ownership);
    }
    Ok(Selection {
        indices,
        target: found,
    })
}

// Class bits supplied by the entity adapter. Return the permissions for the
// entire group so one ineligible unit cannot be silently dropped.
const CITIZEN: u32 = 1;
const SOLDIER: u32 = 2;
const PRIEST: u32 = 4;
const PROPHET: u32 = 8;
const BOAT: u32 = 16;
const TRANSPORT: u32 = 32;
const WARSHIP: u32 = 64;

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn selection_roles(classes: u32) -> u32 {
    let land = classes != 0 && classes & !(CITIZEN | SOLDIER | PRIEST | PROPHET) == 0;
    let board = land && classes & (PRIEST | PROPHET) == 0;
    u32::from(land)
        | (u32::from(board) << 1)
        | (u32::from(classes == CITIZEN) << 2)
        | (u32::from(classes == SOLDIER) << 3)
        | (u32::from(classes & BOAT != 0) << 4)
        | (u32::from(classes & (TRANSPORT | WARSHIP) != 0) << 5)
        | (u32::from(classes & WARSHIP != 0) << 6)
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::RefCell;
    thread_local! {
        static INPUT:RefCell<Vec<f64>>=const{RefCell::new(Vec::new())};
    }

    // One contiguous buffer: requested IDs followed by (ID, owner) rows.
    // On success the prefix holds the selected world indices. Return the
    // target index through a separate field even with an empty world.
    #[unsafe(no_mangle)]
    pub extern "C" fn selection_buffer(count: usize, world: usize) -> *mut f64 {
        INPUT.with_borrow_mut(|values| {
            values.clear();
            if !(1..=MAX_GROUP).contains(&count) {
                return std::ptr::null_mut();
            }
            values.resize(count + 1 + world * 2, 0.);
            values.as_mut_ptr()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn selection_resolve(seat: u32, count: usize, target: f64) -> i32 {
        INPUT.with_borrow_mut(|values| {
            if count == 0 || count > MAX_GROUP || count >= values.len() {
                return -1;
            }
            let mut ids = [0; MAX_GROUP];
            for (dst, id) in ids.iter_mut().zip(&values[..count]) {
                *dst = *id as i64;
            }
            let world = values[count + 1..]
                .as_chunks::<2>()
                .0
                .iter()
                .map(|r| (r[0] as i64, r[1] as i32));
            match resolve(
                seat,
                &ids[..count],
                (target != 0.).then_some(target as i64),
                world,
            ) {
                Err(Reject::Invalid) => -1,
                Err(Reject::Ownership) => -2,
                Ok(selected) => {
                    values[0] = selected.target.map_or(-1., |i| i as f64);
                    for (dst, &index) in values[1..].iter_mut().zip(&selected.indices) {
                        *dst = index as f64;
                    }
                    selected.indices.len() as i32
                }
            }
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn stable_unique_selection_and_foreign_target() {
        let world = [(15, 7), (8, -1), (7, 7), (2, 0)];
        assert_eq!(
            resolve(7, &[7, 15, 7], Some(2), world),
            Ok(Selection {
                indices: vec![0, 2],
                target: Some(3)
            })
        );
        assert_eq!(resolve(7, &[7; 200], None, world).unwrap().indices, [2]);
        assert_eq!(resolve(7, &[7; 201], None, world), Err(Reject::Invalid));
        assert_eq!(resolve(7, &[], None, world), Err(Reject::Invalid));
        for other in [0, 2, 8, 19] {
            assert_eq!(
                resolve(7, &[15, other], None, world),
                Err(Reject::Ownership)
            );
        }
    }
    #[test]
    fn negative_wildlife_ids_are_targets_only() {
        let world = [(-4, -1), (4, 1), (-2, -1)];
        assert_eq!(resolve(1, &[4], Some(-4), world).unwrap().target, Some(0));
        assert_eq!(resolve(1, &[4], Some(-2), world).unwrap().target, Some(2));
        assert_eq!(resolve(1, &[-4], None, world), Err(Reject::Ownership));
    }
    #[test]
    fn duplicated_world_rows_cannot_hide_a_missing_member() {
        assert_eq!(
            resolve(0, &[1, 2], None, [(1, 0), (1, 0)]),
            Err(Reject::Ownership)
        );
    }
    #[test]
    fn mixed_groups_keep_only_shared_permissions() {
        assert_eq!(selection_roles(CITIZEN | SOLDIER), 3);
        assert_eq!(selection_roles(SOLDIER | PRIEST), 1);
        assert_eq!(selection_roles(CITIZEN | 128), 0);
        assert_eq!(selection_roles(BOAT | WARSHIP), 112);
    }
}
