//! Strategist field-care pulse and battle-cry execution in Rust.
//! The host passes entity coordinates, alliances/hostility bitmasks and visibility
//! concealment; earth-sim decides directed and automatic healing, timer aging,
//! interruption and area-of-effect morale suppression.
use super::{cry_duration, cry_reaches, strategist_care, strategist_order};

#[derive(Debug, Clone, PartialEq)]
pub struct CareUnit {
    pub owner: i32,
    pub x: f64,
    pub z: f64,
    pub hp: f64,
    pub max_hp: f64,
    pub is_strategist: bool,
    pub is_patient: bool,
    /// -1: no heal order, -2: heal order with missing target, >=0: target index.
    pub heal_target: i32,
}

#[derive(Debug, Clone, PartialEq)]
pub struct CareResult {
    pub clear_order: Vec<bool>,
    pub treated_before: Vec<Option<f64>>,
}

fn bit_set(masks: [u32; 8], a: i32, b: i32) -> bool {
    (0..8).contains(&a) && (0..8).contains(&b) && (masks[a as usize] & (1 << b as usize)) != 0
}

/// Resolve one strategist healing pulse. In revision 5, directed `heal` orders
/// reserve patients before automatic selection runs. In revisions >= 4, each
/// patient is healed at most once per pulse and records its pre-treatment HP so
/// hospital care does not stack on top of strategist care.
pub fn field_care_step(revision: u32, allies: [u32; 8], units: &mut [CareUnit]) -> CareResult {
    let n = units.len();
    let mut directed = vec![false; n];
    let mut clear_order = vec![false; n];
    let mut treated_before: Vec<Option<f64>> = vec![None; n];

    if revision == 5 {
        for h in 0..n {
            let target = units[h].heal_target;
            if target == -1 {
                continue;
            }
            directed[h] = true;
            if target < 0 || (target as usize) >= n || units[h].hp.is_nan() || units[h].hp <= 0. {
                clear_order[h] = true;
                continue;
            }
            let t = target as usize;
            if t == h {
                clear_order[h] = true;
                continue;
            }
            let friendly = bit_set(allies, units[h].owner, units[t].owner);
            let state = strategist_order(
                revision,
                units[h].is_strategist && units[t].is_patient,
                friendly,
                units[t].hp,
                units[t].max_hp,
                units[t].x - units[h].x,
                units[t].z - units[h].z,
            );
            if state == 0 {
                clear_order[h] = true;
                continue;
            }
            if state != 2 || treated_before[t].is_some() {
                continue;
            }
            treated_before[t] = Some(units[t].hp);
            let gain = strategist_care(
                units[t].x - units[h].x,
                units[t].z - units[h].z,
                units[t].hp,
                units[t].max_hp,
            );
            units[t].hp += gain;
            if units[t].hp >= units[t].max_hp {
                clear_order[h] = true;
            }
        }
    }

    let track_treated = revision >= 4;
    for h in 0..n {
        if directed[h]
            || units[h].hp.is_nan()
            || units[h].hp <= 0.
            || !units[h].is_strategist
            || !(0..8).contains(&units[h].owner)
        {
            continue;
        }
        let mut best: Option<usize> = None;
        let mut amount = 0.;
        for u in 0..n {
            if u == h
                || (track_treated && treated_before[u].is_some())
                || !units[u].is_patient
                || units[u].hp >= units[u].max_hp
                || !bit_set(allies, units[h].owner, units[u].owner)
            {
                continue;
            }
            let gain = strategist_care(
                units[u].x - units[h].x,
                units[u].z - units[h].z,
                units[u].hp,
                units[u].max_hp,
            );
            if gain > amount {
                best = Some(u);
                amount = gain;
            }
        }
        if let Some(u) = best {
            if track_treated {
                treated_before[u] = Some(units[u].hp);
            }
            units[u].hp += amount;
        }
    }

    CareResult {
        clear_order,
        treated_before,
    }
}

/// Validate a Battle Cry command. 0 = ok, 1 = invalid, 2 = recovering, 3 = cryTarget.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
#[allow(clippy::too_many_arguments)]
pub extern "C" fn cry_issue(
    revision: u32,
    single: bool,
    hero_alive: bool,
    is_strategist: bool,
    cry_wait: u32,
    target_ok: bool,
    dx: f64,
    dz: f64,
) -> u32 {
    if !matches!(revision, 4 | 5) || !single || !hero_alive || !is_strategist {
        return 1;
    }
    if cry_wait != 0 {
        return 2;
    }
    if !target_ok || !cry_reaches(dx, dz) {
        return 3;
    }
    0
}

#[derive(Debug, Clone, PartialEq)]
pub struct CryUnit {
    pub owner: i32,
    pub x: f64,
    pub z: f64,
    pub alive: bool,
    pub is_land: bool,
    pub passenger: bool,
    pub cry_wait: u32,
    pub shaken: u32,
    pub order_left: u32,
    /// Target index in `units`, or -1 when missing/concealed.
    pub order_target: i32,
}

/// Age cry cooldowns and shaken timers across all entities (including passengers),
/// then resolve active Battle Cry casts in entity order.
pub fn cry_step_all(hostile: [u32; 8], units: &mut [CryUnit]) {
    for unit in units.iter_mut() {
        unit.cry_wait = unit.cry_wait.saturating_sub(1);
        unit.shaken = unit.shaken.saturating_sub(1);
    }
    let n = units.len();
    let duration = cry_duration();
    for h in 0..n {
        if units[h].passenger || !units[h].alive || units[h].order_left == 0 {
            continue;
        }
        let owner = units[h].owner;
        let target = units[h].order_target;
        let valid = target >= 0 && (target as usize) < n && {
            let t = &units[target as usize];
            !t.passenger
                && t.alive
                && t.is_land
                && bit_set(hostile, owner, t.owner)
                && cry_reaches(t.x - units[h].x, t.z - units[h].z)
        };
        if !valid {
            units[h].order_left = 0;
            continue;
        }
        units[h].order_left -= 1;
        if units[h].order_left > 0 {
            continue;
        }
        let t = target as usize;
        let (cx, cz) = (units[t].x, units[t].z);
        for unit in units.iter_mut() {
            if !unit.passenger
                && unit.alive
                && unit.is_land
                && bit_set(hostile, owner, unit.owner)
                && cry_reaches(unit.x - cx, unit.z - cz)
            {
                unit.shaken = duration;
            }
        }
    }
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::RefCell;

    const MASK_HEADER: usize = 8;
    const CARE_STRIDE: usize = 8;
    const CRY_STRIDE: usize = 8;

    thread_local! {
        static CARE: RefCell<Vec<f64>> = const { RefCell::new(Vec::new()) };
        static CRY: RefCell<Vec<f64>> = const { RefCell::new(Vec::new()) };
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn field_care_buffer(count: u32) -> *mut f64 {
        CARE.with_borrow_mut(|buf| {
            let need = MASK_HEADER + CARE_STRIDE * count as usize;
            if buf.len() < need {
                buf.resize(need, 0.);
            }
            buf.as_mut_ptr()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn field_care_run(revision: u32, count: u32) {
        CARE.with_borrow_mut(|buf| {
            let n = count as usize;
            if buf.len() < MASK_HEADER + CARE_STRIDE * n {
                return;
            }
            let allies: [u32; 8] = std::array::from_fn(|i| buf[i] as u32);
            let mut units: Vec<CareUnit> = (0..n)
                .map(|i| {
                    let b = MASK_HEADER + CARE_STRIDE * i;
                    let flags = buf[b + 5] as u32;
                    CareUnit {
                        owner: buf[b] as i32,
                        x: buf[b + 1],
                        z: buf[b + 2],
                        hp: buf[b + 3],
                        max_hp: buf[b + 4],
                        is_strategist: (flags & 1) != 0,
                        is_patient: (flags & 2) != 0,
                        heal_target: buf[b + 6] as i32,
                    }
                })
                .collect();
            let result = field_care_step(revision, allies, &mut units);
            for i in 0..n {
                let b = MASK_HEADER + CARE_STRIDE * i;
                buf[b + 3] = units[i].hp;
                buf[b + 5] = if result.clear_order[i] { 1. } else { 0. };
                buf[b + 6] = result.treated_before[i].unwrap_or(-1.);
            }
        });
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn cry_buffer(count: u32) -> *mut f64 {
        CRY.with_borrow_mut(|buf| {
            let need = MASK_HEADER + CRY_STRIDE * count as usize;
            if buf.len() < need {
                buf.resize(need, 0.);
            }
            buf.as_mut_ptr()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn cry_run(count: u32) {
        CRY.with_borrow_mut(|buf| {
            let n = count as usize;
            if buf.len() < MASK_HEADER + CRY_STRIDE * n {
                return;
            }
            let hostile: [u32; 8] = std::array::from_fn(|i| buf[i] as u32);
            let mut units: Vec<CryUnit> = (0..n)
                .map(|i| {
                    let b = MASK_HEADER + CRY_STRIDE * i;
                    let flags = buf[b + 3] as u32;
                    CryUnit {
                        owner: buf[b] as i32,
                        x: buf[b + 1],
                        z: buf[b + 2],
                        alive: (flags & 1) != 0,
                        is_land: (flags & 2) != 0,
                        passenger: (flags & 4) != 0,
                        cry_wait: buf[b + 4] as u32,
                        shaken: buf[b + 5] as u32,
                        order_left: buf[b + 6] as u32,
                        order_target: buf[b + 7] as i32,
                    }
                })
                .collect();
            cry_step_all(hostile, &mut units);
            for (i, unit) in units.into_iter().enumerate() {
                let b = MASK_HEADER + CRY_STRIDE * i;
                buf[b + 4] = f64::from(unit.cry_wait);
                buf[b + 5] = f64::from(unit.shaken);
                buf[b + 6] = f64::from(unit.order_left);
            }
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn unit(owner: i32, x: f64, hp: f64, max_hp: f64, strat: bool) -> CareUnit {
        CareUnit {
            owner,
            x,
            z: 0.,
            hp,
            max_hp,
            is_strategist: strat,
            is_patient: true,
            heal_target: -1,
        }
    }

    #[test]
    fn directed_care_reserves_patient_before_automatic_healers_and_clears_when_full() {
        let mut allies = [0u32; 8];
        allies[0] = 0b11;
        allies[1] = 0b11;
        // Unit 0: automatic strategist; Unit 1: directed strategist targeting Unit 2;
        // Unit 2: injured ally (max 65, hp 50 -> full after +15); Unit 3: another injured ally.
        let mut units = vec![
            unit(0, 0., 900., 900., true),
            CareUnit {
                heal_target: 2,
                ..unit(0, 1., 900., 900., true)
            },
            unit(1, 2., 50., 65., false),
            unit(0, 2., 10., 65., false),
        ];
        let res = field_care_step(5, allies, &mut units);
        // Directed strategist (1) heals unit 2 to full and clears its heal order.
        // Automatic strategist (0) skips already-treated unit 2 and heals unit 3.
        assert_eq!(units[2].hp, 65.);
        assert_eq!(units[3].hp, 35.);
        assert_eq!(res.clear_order, vec![false, true, false, false]);
        assert_eq!(res.treated_before, vec![None, None, Some(50.), Some(10.)]);
    }

    #[test]
    fn legacy_v3_allows_stacked_automatic_care_while_v4_prevents_double_treatment() {
        let mut allies = [0u32; 8];
        allies[0] = 1;
        let base = vec![
            unit(0, 0., 900., 900., true),
            unit(0, 1., 900., 900., true),
            unit(0, 2., 10., 100., false),
        ];
        let mut v3 = base.clone();
        let r3 = field_care_step(3, allies, &mut v3);
        assert_eq!(v3[2].hp, 60.);
        assert_eq!(r3.treated_before, vec![None, None, None]);

        let mut v4 = base;
        let r4 = field_care_step(4, allies, &mut v4);
        assert_eq!(v4[2].hp, 35.);
        assert_eq!(r4.treated_before, vec![None, None, Some(10.)]);
    }

    #[test]
    fn battle_cry_ages_passengers_and_shakes_only_reachable_hostile_land_units() {
        let mut hostile = [0u32; 8];
        hostile[0] = 0b10;
        hostile[1] = 0b01;
        let mut units = vec![
            CryUnit {
                owner: 0,
                x: 0.,
                z: 0.,
                alive: true,
                is_land: true,
                passenger: false,
                cry_wait: 101,
                shaken: 0,
                order_left: 1,
                order_target: 1,
            },
            // Target enemy at x=7 (within 8 m of hero).
            CryUnit {
                owner: 1,
                x: 7.,
                z: 0.,
                alive: true,
                is_land: true,
                passenger: false,
                cry_wait: 0,
                shaken: 0,
                order_left: 0,
                order_target: -1,
            },
            // Second enemy at x=15 (exactly 8 m from target -> shaken).
            CryUnit {
                owner: 1,
                x: 15.,
                z: 0.,
                alive: true,
                is_land: true,
                passenger: false,
                cry_wait: 0,
                shaken: 0,
                order_left: 0,
                order_target: -1,
            },
            // Enemy passenger at x=7 -> ages existing shaken timer, never newly shaken.
            CryUnit {
                owner: 1,
                x: 7.,
                z: 0.,
                alive: true,
                is_land: true,
                passenger: true,
                cry_wait: 2,
                shaken: 1,
                order_left: 0,
                order_target: -1,
            },
            // Allied unit at x=7 -> not shaken.
            CryUnit {
                owner: 0,
                x: 7.,
                z: 0.,
                alive: true,
                is_land: true,
                passenger: false,
                cry_wait: 0,
                shaken: 0,
                order_left: 0,
                order_target: -1,
            },
        ];
        cry_step_all(hostile, &mut units);
        assert_eq!(units[0].cry_wait, 100);
        assert_eq!(units[0].order_left, 0);
        assert_eq!(units[1].shaken, 50);
        assert_eq!(units[2].shaken, 50);
        assert_eq!(units[3].cry_wait, 1);
        assert_eq!(units[3].shaken, 0);
        assert_eq!(units[4].shaken, 0);
    }

    #[test]
    fn battle_cry_cancels_when_target_leaves_range_or_is_concealed() {
        let mut hostile = [0u32; 8];
        hostile[0] = 0b10;
        let mut units = vec![
            CryUnit {
                owner: 0,
                x: 0.,
                z: 0.,
                alive: true,
                is_land: true,
                passenger: false,
                cry_wait: 105,
                shaken: 0,
                order_left: 5,
                order_target: 1,
            },
            CryUnit {
                owner: 1,
                x: 8.1,
                z: 0.,
                alive: true,
                is_land: true,
                passenger: false,
                cry_wait: 0,
                shaken: 0,
                order_left: 0,
                order_target: -1,
            },
        ];
        cry_step_all(hostile, &mut units);
        assert_eq!(units[0].order_left, 0);
        assert_eq!(units[0].cry_wait, 104);
        assert_eq!(units[1].shaken, 0);

        assert_eq!(cry_issue(3, true, true, true, 0, true, 1., 0.), 1);
        assert_eq!(cry_issue(4, true, true, true, 10, true, 1., 0.), 2);
        assert_eq!(cry_issue(4, true, true, true, 0, true, 8.1, 0.), 3);
        assert_eq!(cry_issue(5, true, true, true, 0, true, 8., 0.), 0);
    }
}
