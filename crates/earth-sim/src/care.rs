//! One simultaneous land healing pulse. Hospital positions are a snapshot of
//! finished, surviving buildings. Passengers stay outside the world list.
use crate::medicine::{medical_radius, medical_restore};

#[repr(C)]
#[derive(Clone, Copy, Debug)]
pub struct Hospital {
    pub x: f64,
    pub z: f64,
    pub owner: u32,
}

#[repr(C)]
#[derive(Clone, Copy, Debug)]
pub struct Patient {
    pub x: f64,
    pub z: f64,
    pub hp: f64,
    pub limit: f64,
    pub owner: u32,
}

/// Sort only scratch positions. Use the same subtraction as the exact
/// circle test at both boundaries, including fractional and negative sites.
pub fn pulse(sites: &mut [Hospital], patients: &mut [Patient], ranks: &[u32]) {
    sites.sort_unstable_by(|a, b| a.owner.cmp(&b.owner).then_with(|| a.x.total_cmp(&b.x)));
    for patient in patients {
        let Some(&rank) = ranks.get(patient.owner as usize) else {
            continue;
        };
        if patient.hp <= 0. || patient.hp >= patient.limit {
            continue;
        }
        let radius = f64::from(medical_radius(rank));
        let start = sites.partition_point(|s| {
            s.owner < patient.owner || (s.owner == patient.owner && patient.x - s.x > radius)
        });
        for site in &sites[start..] {
            let dx = patient.x - site.x;
            if site.owner != patient.owner || dx < -radius {
                break;
            }
            let hp = medical_restore(rank, patient.hp, patient.limit, dx, patient.z - site.z);
            if hp > patient.hp {
                patient.hp = hp;
                break;
            }
        }
    }
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::RefCell;

    // Fixed layouts for the JS views, including the final alignment padding.
    const _: () = assert!(size_of::<Hospital>() == 24 && size_of::<Patient>() == 40);
    thread_local! {
        static SITES: RefCell<Vec<Hospital>> = const { RefCell::new(Vec::new()) };
        static PATIENTS: RefCell<Vec<Patient>> = const { RefCell::new(Vec::new()) };
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn care_sites(count: usize) -> *mut Hospital {
        SITES.with_borrow_mut(|v| {
            v.resize(
                count,
                Hospital {
                    x: 0.,
                    z: 0.,
                    owner: 0,
                },
            );
            v.as_mut_ptr()
        })
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn care_patients(count: usize) -> *mut Patient {
        PATIENTS.with_borrow_mut(|v| {
            v.resize(
                count,
                Patient {
                    x: 0.,
                    z: 0.,
                    hp: 0.,
                    limit: 0.,
                    owner: 0,
                },
            );
            v.as_mut_ptr()
        })
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn care_pulse(levels: u32) {
        let ranks: [u32; 8] = std::array::from_fn(|i| (levels >> (4 * i)) & 15);
        SITES.with_borrow_mut(|sites| {
            PATIENTS.with_borrow_mut(|patients| pulse(sites, patients, &ranks))
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn exact_edges_overlap_and_owner_change() {
        let a = Hospital {
            x: -5.125,
            z: 1.75,
            owner: 0,
        };
        let b = Hospital { x: 0.875, ..a };
        let mut sites = [b, Hospital { owner: 1, ..a }, a];
        let p = Patient {
            x: -2.125,
            z: 1.75,
            hp: 3.,
            limit: 20.,
            owner: 0,
        };
        let mut patients = [
            p,
            Patient { owner: 1, ..p },
            Patient { owner: 2, ..p },
            Patient { x: -8.125, ..p },
            Patient { x: 3.875, ..p },
            Patient { x: 3.875001, ..p },
            Patient { hp: 0., ..p },
            Patient { hp: 19., ..p },
        ];
        pulse(&mut sites, &mut patients, &[1, 0]);
        assert_eq!(patients.map(|p| p.hp), [6., 3., 3., 6., 6., 3., 0., 20.]);
        sites.iter_mut().for_each(|s| s.owner = 1);
        pulse(&mut sites, &mut patients, &[1, 4]);
        assert_eq!(patients.map(|p| p.hp), [6., 10., 3., 6., 6., 3., 0., 20.]);
    }
}
