//! Tick-level execution of prophet status effects (malaria/plague), building
//! fires with snapshot spread, and active disaster field pulses.
use super::{
    affliction_hit, affliction_ticks, calamity_target, disaster_hit, disaster_stat, faith_near,
    fire_clock, fire_contact, fire_pulse, plague_wave, volcano_impact,
};

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Ward {
    pub owner: i32,
    pub x: f64,
    pub z: f64,
    pub radius: f64,
}

fn is_protected(faith_rev: u32, wards: &[Ward], owner: i32, x: f64, z: f64) -> bool {
    wards
        .iter()
        .any(|w| (faith_rev >= 3 || w.owner == owner) && faith_near(x - w.x, z - w.z, w.radius))
}

#[derive(Debug, Clone, PartialEq)]
pub struct StatusUnit {
    pub owner: i32,
    pub x: f64,
    pub z: f64,
    pub hp: f64,
    pub max_hp: f64,
    pub susceptible: bool,
    /// 0 = none, 4 = malaria, 5 = plague.
    pub kind: u32,
    pub left: u32,
}

/// Advance malaria and plague clocks and apply snapshot-based plague contagion.
/// New recipients start ticking on the following simulation step.
pub fn advance_statuses(faith_rev: u32, wards: &[Ward], units: &mut [StatusUnit]) {
    let mut sources: Vec<(f64, f64)> = Vec::new();
    for unit in units.iter_mut() {
        if unit.kind == 0 || unit.hp.is_nan() || unit.hp <= 0. {
            continue;
        }
        let left = unit.left;
        if left % 10 == 1 {
            let ward = is_protected(faith_rev, wards, unit.owner, unit.x, unit.z);
            unit.hp = affliction_hit(unit.kind, left, unit.hp, unit.max_hp, ward);
            if unit.kind == 5 && unit.hp > 0. && plague_wave(left, ward) {
                sources.push((unit.x, unit.z));
            }
        }
        unit.left = left.saturating_sub(1);
        if unit.left == 0 {
            unit.kind = 0;
        }
    }
    if sources.is_empty() {
        return;
    }
    let radius = f64::from(disaster_stat(5, 1));
    let ticks = affliction_ticks(5);
    for unit in units.iter_mut() {
        if !unit.susceptible || unit.hp.is_nan() || unit.hp <= 0. || unit.kind == 5 {
            continue;
        }
        if sources
            .iter()
            .any(|&(sx, sz)| faith_near(sx - unit.x, sz - unit.z, radius))
            && !is_protected(faith_rev, wards, unit.owner, unit.x, unit.z)
        {
            unit.kind = 5;
            unit.left = ticks;
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct FireUnit {
    pub owner: i32,
    pub x: f64,
    pub z: f64,
    pub hp: f64,
    /// 0 = non-flammable, 1 = structure, 3 = vessel.
    pub fire_class: u32,
    pub burning: u32,
}

/// Snapshot-based building and vessel fire spread and damage pulse.
/// Newly ignited neighbors never spread further in the same tick.
pub fn advance_fires(faith_rev: u32, wards: &[Ward], units: &mut [FireUnit]) {
    let clock = fire_clock();
    let mut active: Vec<usize> = Vec::new();
    let mut sources: Vec<(f64, f64, u32)> = Vec::new();
    for (i, unit) in units.iter_mut().enumerate() {
        if unit.burning == 0 {
            continue;
        }
        if unit.fire_class == 0 || is_protected(faith_rev, wards, unit.owner, unit.x, unit.z) {
            unit.burning = 0;
            continue;
        }
        active.push(i);
        if fire_pulse(unit.burning) && unit.burning < clock {
            sources.push((unit.x, unit.z, unit.burning));
        }
    }
    if active.is_empty() {
        return;
    }
    if !sources.is_empty() {
        for (i, unit) in units.iter_mut().enumerate() {
            if unit.burning != 0 || unit.fire_class != 1 {
                continue;
            }
            let mut left = 0u32;
            for &(sx, sz, sb) in &sources {
                left = left.max(fire_contact(sb, unit.x - sx, unit.z - sz, 1));
            }
            if left != 0 && !is_protected(faith_rev, wards, unit.owner, unit.x, unit.z) {
                unit.burning = left;
                active.push(i);
            }
        }
    }
    for i in active {
        let unit = &mut units[i];
        if fire_pulse(unit.burning) {
            unit.hp = disaster_hit(unit.hp, 0, 0., 0., false);
        }
        unit.burning = unit.burning.saturating_sub(1);
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct DisasterField {
    pub kind: u32,
    pub owner: i32,
    pub x: f64,
    pub z: f64,
    pub next: u32,
    pub left: u32,
}

#[derive(Debug, Clone, PartialEq)]
pub struct CalamityUnit {
    pub owner: i32,
    pub x: f64,
    pub z: f64,
    pub hp: f64,
    pub planned: bool,
    /// 0 = land unit, 1 = structure, 2 = fortification, 3 = vessel.
    pub category: u32,
}

fn is_hostile(masks: [u32; 8], a: i32, b: i32) -> bool {
    (0..8).contains(&a) && (0..8).contains(&b) && (masks[a as usize] & (1 << b as usize)) != 0
}

/// Evaluate all due disaster fields in field order against living non-planned
/// entities, honoring temple wards, hostility (pre-v3) and calamity target classes.
pub fn advance_disasters(
    faith_rev: u32,
    tick: u32,
    world_half: f64,
    hostile: [u32; 8],
    wards: &[Ward],
    fields: &mut [DisasterField],
    units: &mut [CalamityUnit],
) {
    for field in fields.iter_mut() {
        if field.next != tick {
            continue;
        }
        let (ix, iz) = if field.kind == 3 {
            (
                volcano_impact(field.left, 0, field.x, world_half),
                volcano_impact(field.left, 1, field.z, world_half),
            )
        } else {
            (field.x, field.z)
        };
        for unit in units.iter_mut() {
            if unit.hp.is_nan() || unit.hp <= 0. || unit.planned {
                continue;
            }
            if faith_rev >= 3 {
                if unit.owner < 0 || !calamity_target(field.kind, unit.category) {
                    continue;
                }
            } else if !is_hostile(hostile, field.owner, unit.owner) {
                continue;
            }
            let ward = is_protected(faith_rev, wards, unit.owner, unit.x, unit.z);
            unit.hp = disaster_hit(unit.hp, field.kind, unit.x - ix, unit.z - iz, ward);
        }
        field.next = field.next.saturating_add(10);
        field.left = field.left.saturating_sub(1);
    }
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::RefCell;

    const WARD_STRIDE: usize = 4;
    const STATUS_STRIDE: usize = 8;
    const FIRE_STRIDE: usize = 6;
    const FIELD_STRIDE: usize = 6;
    const CALAMITY_STRIDE: usize = 6;
    const HOSTILE_HEADER: usize = 8;

    thread_local! {
        static WARDS: RefCell<Vec<f64>> = const { RefCell::new(Vec::new()) };
        static UNITS: RefCell<Vec<f64>> = const { RefCell::new(Vec::new()) };
        static FIELDS: RefCell<Vec<f64>> = const { RefCell::new(Vec::new()) };
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn faith_wards_buffer(count: u32) -> *mut f64 {
        WARDS.with_borrow_mut(|buf| {
            let need = WARD_STRIDE * count as usize;
            if buf.len() < need {
                buf.resize(need, 0.);
            }
            buf.as_mut_ptr()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn faith_units_buffer(len: u32) -> *mut f64 {
        UNITS.with_borrow_mut(|buf| {
            let need = len as usize;
            if buf.len() < need {
                buf.resize(need, 0.);
            }
            buf.as_mut_ptr()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn faith_fields_buffer(count: u32) -> *mut f64 {
        FIELDS.with_borrow_mut(|buf| {
            let need = HOSTILE_HEADER + FIELD_STRIDE * count as usize;
            if buf.len() < need {
                buf.resize(need, 0.);
            }
            buf.as_mut_ptr()
        })
    }

    fn read_wards(count: u32) -> Vec<Ward> {
        WARDS.with_borrow(|buf| {
            let n = (count as usize).min(buf.len() / WARD_STRIDE);
            (0..n)
                .map(|i| {
                    let b = WARD_STRIDE * i;
                    Ward {
                        owner: buf[b] as i32,
                        x: buf[b + 1],
                        z: buf[b + 2],
                        radius: buf[b + 3],
                    }
                })
                .collect()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn faith_statuses_run(faith_rev: u32, ward_count: u32, unit_count: u32) {
        let wards = read_wards(ward_count);
        UNITS.with_borrow_mut(|buf| {
            let n = unit_count as usize;
            if buf.len() < STATUS_STRIDE * n {
                return;
            }
            let mut units: Vec<StatusUnit> = (0..n)
                .map(|i| {
                    let b = STATUS_STRIDE * i;
                    StatusUnit {
                        owner: buf[b] as i32,
                        x: buf[b + 1],
                        z: buf[b + 2],
                        hp: buf[b + 3],
                        max_hp: buf[b + 4],
                        susceptible: buf[b + 5] != 0.,
                        kind: buf[b + 6] as u32,
                        left: buf[b + 7] as u32,
                    }
                })
                .collect();
            advance_statuses(faith_rev, &wards, &mut units);
            for (i, u) in units.into_iter().enumerate() {
                let b = STATUS_STRIDE * i;
                buf[b + 3] = u.hp;
                buf[b + 6] = f64::from(u.kind);
                buf[b + 7] = f64::from(u.left);
            }
        });
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn faith_fires_run(faith_rev: u32, ward_count: u32, unit_count: u32) {
        let wards = read_wards(ward_count);
        UNITS.with_borrow_mut(|buf| {
            let n = unit_count as usize;
            if buf.len() < FIRE_STRIDE * n {
                return;
            }
            let mut units: Vec<FireUnit> = (0..n)
                .map(|i| {
                    let b = FIRE_STRIDE * i;
                    FireUnit {
                        owner: buf[b] as i32,
                        x: buf[b + 1],
                        z: buf[b + 2],
                        hp: buf[b + 3],
                        fire_class: buf[b + 4] as u32,
                        burning: buf[b + 5] as u32,
                    }
                })
                .collect();
            advance_fires(faith_rev, &wards, &mut units);
            for (i, u) in units.into_iter().enumerate() {
                let b = FIRE_STRIDE * i;
                buf[b + 3] = u.hp;
                buf[b + 5] = f64::from(u.burning);
            }
        });
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn faith_disasters_run(
        faith_rev: u32,
        tick: u32,
        world_half: f64,
        ward_count: u32,
        field_count: u32,
        unit_count: u32,
    ) {
        let wards = read_wards(ward_count);
        let (hostile, mut fields) = FIELDS.with_borrow(|buf| {
            let nf = field_count as usize;
            if buf.len() < HOSTILE_HEADER + FIELD_STRIDE * nf {
                return ([0u32; 8], Vec::new());
            }
            let hostile: [u32; 8] = std::array::from_fn(|i| buf[i] as u32);
            let fields = (0..nf)
                .map(|i| {
                    let b = HOSTILE_HEADER + FIELD_STRIDE * i;
                    DisasterField {
                        kind: buf[b] as u32,
                        owner: buf[b + 1] as i32,
                        x: buf[b + 2],
                        z: buf[b + 3],
                        next: buf[b + 4] as u32,
                        left: buf[b + 5] as u32,
                    }
                })
                .collect();
            (hostile, fields)
        });
        if fields.is_empty() {
            return;
        }
        UNITS.with_borrow_mut(|buf| {
            let nu = unit_count as usize;
            if buf.len() < CALAMITY_STRIDE * nu {
                return;
            }
            let mut units: Vec<CalamityUnit> = (0..nu)
                .map(|i| {
                    let b = CALAMITY_STRIDE * i;
                    let flags = buf[b + 4] as u32;
                    CalamityUnit {
                        owner: buf[b] as i32,
                        x: buf[b + 1],
                        z: buf[b + 2],
                        hp: buf[b + 3],
                        planned: (flags & 1) != 0,
                        category: buf[b + 5] as u32,
                    }
                })
                .collect();
            advance_disasters(
                faith_rev,
                tick,
                world_half,
                hostile,
                &wards,
                &mut fields,
                &mut units,
            );
            for (i, u) in units.into_iter().enumerate() {
                buf[CALAMITY_STRIDE * i + 3] = u.hp;
            }
        });
        FIELDS.with_borrow_mut(|buf| {
            for (i, f) in fields.into_iter().enumerate() {
                let b = HOSTILE_HEADER + FIELD_STRIDE * i;
                buf[b + 4] = f64::from(f.next);
                buf[b + 5] = f64::from(f.left);
            }
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn plague_spreads_in_a_single_snapshot_wave_and_respects_temple_wards() {
        let wards = [Ward {
            owner: 1,
            x: 10.,
            z: 0.,
            radius: 8.,
        }];
        let mut units = vec![
            // Carrier on plague wave tick (200 - 19 = 181).
            StatusUnit {
                owner: 1,
                x: 0.,
                z: 0.,
                hp: 100.,
                max_hp: 100.,
                susceptible: true,
                kind: 5,
                left: 181,
            },
            // Nearby unprotected unit -> catches plague.
            StatusUnit {
                owner: 1,
                x: 1.5,
                z: 0.,
                hp: 100.,
                max_hp: 100.,
                susceptible: true,
                kind: 0,
                left: 0,
            },
            // Unit within 2 m of unit 1 (at x=3.0) -> must NOT chain-infect in the same tick!
            StatusUnit {
                owner: 1,
                x: 3.0,
                z: 0.,
                hp: 100.,
                max_hp: 100.,
                susceptible: true,
                kind: 0,
                left: 0,
            },
            // Unit inside temple ward (x=2.0 -> dist to ward at 10.0 is 8.0) -> protected!
            StatusUnit {
                owner: 1,
                x: 2.0,
                z: 0.,
                hp: 100.,
                max_hp: 100.,
                susceptible: true,
                kind: 0,
                left: 0,
            },
        ];
        advance_statuses(8, &wards, &mut units);
        assert_eq!(units[0].hp, 95.);
        assert_eq!(units[0].left, 180);
        assert_eq!(units[1].kind, 5);
        assert_eq!(units[1].left, 200);
        assert_eq!(units[1].hp, 100.);
        assert_eq!(units[2].kind, 0);
        assert_eq!(units[3].kind, 0);
    }

    #[test]
    fn fire_spreads_to_adjacent_building_without_chaining_and_extinguishes_under_ward() {
        let wards = [Ward {
            owner: 0,
            x: 20.,
            z: 0.,
            radius: 8.,
        }];
        let mut units = vec![
            // Burning building on pulse 21 (< fire_clock 31 -> spreads).
            FireUnit {
                owner: 1,
                x: 0.,
                z: 0.,
                hp: 500.,
                fire_class: 1,
                burning: 21,
            },
            // Neighbor at 5 m -> ignites at 21, takes 6 dmg, decrements to 20.
            FireUnit {
                owner: 1,
                x: 5.,
                z: 0.,
                hp: 500.,
                fire_class: 1,
                burning: 0,
            },
            // Third building at 10 m (5 m from unit 1) -> must NOT ignite in same tick!
            FireUnit {
                owner: 1,
                x: 10.,
                z: 0.,
                hp: 500.,
                fire_class: 1,
                burning: 0,
            },
            // Building inside ward at x=12 -> extinguishes immediately without damage.
            FireUnit {
                owner: 1,
                x: 12.,
                z: 0.,
                hp: 500.,
                fire_class: 1,
                burning: 21,
            },
        ];
        advance_fires(8, &wards, &mut units);
        assert_eq!((units[0].hp, units[0].burning), (494., 20));
        assert_eq!((units[1].hp, units[1].burning), (494., 20));
        assert_eq!((units[2].hp, units[2].burning), (500., 0));
        assert_eq!((units[3].hp, units[3].burning), (500., 0));
    }

    #[test]
    fn disaster_pulses_separate_legacy_hostility_from_v3_calamity_classes() {
        let mut hostile = [0u32; 8];
        hostile[0] = 0b10;
        // Legacy faith v2: Quake hits hostile land unit, spares friendly building.
        let mut fields = vec![DisasterField {
            kind: 1,
            owner: 0,
            x: 0.,
            z: 0.,
            next: 10,
            left: 3,
        }];
        let mut units = vec![
            CalamityUnit {
                owner: 0,
                x: 0.,
                z: 0.,
                hp: 500.,
                planned: false,
                category: 1,
            },
            CalamityUnit {
                owner: 1,
                x: 1.,
                z: 0.,
                hp: 100.,
                planned: false,
                category: 0,
            },
        ];
        advance_disasters(2, 10, 50., hostile, &[], &mut fields, &mut units);
        assert_eq!(units[0].hp, 500.);
        assert_eq!(units[1].hp, 88.);
        assert_eq!((fields[0].next, fields[0].left), (20, 2));

        // Faith v3+: Quake hits own building too, spares land units (calamity_target).
        let mut fields3 = vec![DisasterField {
            kind: 1,
            owner: 0,
            x: 0.,
            z: 0.,
            next: 10,
            left: 3,
        }];
        let mut units3 = vec![
            CalamityUnit {
                owner: 0,
                x: 0.,
                z: 0.,
                hp: 500.,
                planned: false,
                category: 1,
            },
            CalamityUnit {
                owner: 1,
                x: 1.,
                z: 0.,
                hp: 100.,
                planned: false,
                category: 0,
            },
        ];
        advance_disasters(8, 10, 50., hostile, &[], &mut fields3, &mut units3);
        assert_eq!(units3[0].hp, 488.);
        assert_eq!(units3[1].hp, 100.);
    }
}
