//! Deterministic map, building and production rules for native and WASM hosts.
pub mod abilities;
pub mod archer;
pub mod army;
pub mod attributes;
pub mod audio;
pub mod aviation;
pub mod ballistics;
pub mod bridge;
pub mod camouflage;
pub mod care;
pub mod civic;
pub mod civilization;
pub mod conscription;
pub mod construction;
pub mod cutaway;
pub mod damage;
pub mod deck;
pub mod defence;
pub mod deployment;
pub mod diplomacy;
pub mod emissaries;
pub mod faith;
pub mod farming;
pub mod figures;
pub mod fishing;
pub mod flaming;
pub mod fleet;
pub mod forts;
pub mod gait;
pub mod globe;
pub mod gunnery;
pub mod harvest;
pub mod haul;
pub mod hunting;
pub mod insurance;
pub mod limestone;
pub mod lobby;
pub mod march;
pub mod medicine;
pub mod navigation;
pub mod navy;
pub mod orbit;
pub mod palette;
pub mod palisades;
pub mod placement;
pub mod plains;
#[cfg(target_arch = "wasm32")]
mod planning;
pub mod player_orders;
pub mod production;
pub mod progression;
pub mod projects;
pub mod purchases;
pub mod recon;
pub mod save;
pub mod scenario;
pub mod selection;
pub mod settings;
pub mod shipyard;
pub mod siege;
pub mod simulation;
pub mod stable;
pub mod strategic;
pub mod submarine;
mod surface;
pub mod terrain;
pub mod traffic;
pub mod transport;
pub mod tribute;
pub mod troops;
pub mod victory;
pub mod vision;
pub mod warriors;
pub mod wildlife;
pub mod wonder_clock;
pub mod wonder_effects;
pub mod workforce;
pub mod workshop;
use earth_protocol::MapRequest;

const RIVER: [[f64; 2]; 8] = [
    [-10., 16.],
    [10., -16.],
    [25., 23.],
    [-25., -23.],
    [-33., 34.],
    [33., -34.],
    [2., 38.],
    [-2., -38.],
];

#[repr(u32)]
#[derive(Clone, Copy)]
enum Kind {
    Stone,
    Iron,
    Gold,
    Tree,
    Town,
    Barracks,
    Villager,
    Soldier,
    Berries,
    Deer,
    Fish,
}

/// ABI v1. Header: ABI, generator version, generator state, seats.
/// Followed by 24 rows per seat, then deposits and deer. Each row is
/// [kind, x, z]. Doubles preserve the original river's unrounded offsets.
pub fn map_rows(seats: u32, seed: Option<u32>) -> Option<Vec<f64>> {
    use Kind::*;
    if !(1..=8).contains(&seats) {
        return None;
    }
    let mut rows = vec![1., 0., 0., seats as f64];
    let layout = if let Some(seed) = seed {
        let request = MapRequest::new(seats, seed)?;
        let map = plains::layout(request.seats, request.seed)?;
        rows[1] = plains::VERSION as f64;
        rows[2] = map.state as f64;
        Some(map)
    } else {
        None
    };
    let starts = layout
        .as_ref()
        .map_or(&RIVER[..seats as usize], |m| &m.starts);
    for &[x, z] in starts {
        let mut place = |kind: Kind, dx: f64, dz: f64| {
            let [px, pz] = if layout.is_some() {
                plains::radial_position(x, z, dx, dz)
            } else {
                [x + z.signum() * dx, z + z.signum() * dz]
            };
            rows.extend([kind as u32 as f64, px, pz]);
        };
        place(Town, 0., 0.);
        place(Barracks, 7., 1.);
        for j in 0..4 {
            place(Villager, j as f64 * 1.3 - 1., -6.);
        }
        for j in 0..2 {
            place(Soldier, 5. + j as f64 * 1.4, -3.);
        }
        place(Berries, -6., -3.);
        place(Stone, -8., 3.);
        place(Iron, 3., 8.);
        place(Gold, 8., 6.);
        for j in 0..12 {
            place(
                Tree,
                -9. + (j % 4) as f64 * 2.15,
                6. + (j / 4) as f64 * 2. + (j % 2) as f64 * 0.9,
            );
        }
    }
    if let Some(map) = &layout {
        for &(kind, [x, z]) in &map.resources {
            rows.extend([kind as f64, x, z]);
        }
    }
    // Append wildlife after all existing deposits to preserve their order.
    for &[x, z] in starts {
        let [px, pz] = if layout.is_some() {
            plains::radial_position(x, z, 0., -12.)
        } else {
            [x - 140_f64.sqrt() * z.signum(), z + 2. * z.signum()]
        };
        rows.extend([Deer as u32 as f64, px, pz]);
    }
    if layout.is_none() {
        for x in [-18., 18., -35., 35.] {
            rows.extend([Fish as u32 as f64, x, 0.]);
        }
    }
    Some(rows)
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use std::cell::RefCell;
    thread_local! {static DATA:RefCell<Vec<f64>>=const {RefCell::new(Vec::new())};}

    // SAFETY: These two names are unique in the standalone earth_sim module.
    // The returned view is read synchronously before the next generate call.
    #[unsafe(no_mangle)]
    pub extern "C" fn generate(seats: u32, kind: u32, seed: u32) -> usize {
        DATA.with_borrow_mut(|data| {
            *data = match kind {
                0 if seed == 0 => super::map_rows(seats, None),
                1 => super::map_rows(seats, Some(seed)),
                _ => None,
            }
            .unwrap_or_default();
            data.len()
        })
    }

    // SAFETY: Unique export. The vector remains owned by this module.
    #[unsafe(no_mangle)]
    pub extern "C" fn rows_ptr() -> *const f64 {
        DATA.with_borrow(|data| data.as_ptr())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn bounded_boards() {
        for seats in [0, 9, u32::MAX] {
            for seed in [None, Some(0)] {
                assert!(map_rows(seats, seed).is_none());
            }
        }
        for seats in 1..=8 {
            let data = map_rows(seats, None).unwrap();
            assert_eq!(data.len(), 4 + 12 + 75 * seats as usize);
            assert_eq!(&data[4..7], &[4., -10., 16.]);
            assert!(map_rows(seats, Some(0)).unwrap().len() > data.len() - 12);
        }
    }
}
pub mod strategists;
pub mod tower_transfer;

#[cfg(any(test, target_arch = "wasm32"))]
mod wreck;

// Two-coordinate Math.hypot for host-compatible movement and transport.
fn host_length(dx: f64, dz: f64) -> f64 {
    let scale = dx.abs().max(dz.abs());
    if scale == 0. {
        return 0.;
    }
    let x = dx / scale;
    let z = dz / scale;
    scale * (x * x + z * z).sqrt()
}
