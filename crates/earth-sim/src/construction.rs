//! Construction and repair use one work interval every two scenario ticks.
//! Preserve the reference's intermediate f32 rounding, including the small
//! difference between material availability and deduction.
pub mod crew;

/// Wood, stone, work ticks and hit points for a dwelling on either map.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn house_stat(index: u32) -> u32 {
    [50, 40, 70, 500]
        .get(index as usize)
        .copied()
        .unwrap_or_default()
}

/// Wood, work ticks and hit points for fields and granaries.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn crop_stat(granary: bool, index: u32) -> u32 {
    match index {
        0 if granary => 125,
        0 => 50,
        1 => 60,
        2 if granary => crate::civic::civic_field(3, 3),
        2 => 100,
        _ => 0,
    }
}

/// Base quotes for the two foundations shared by every map shape.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civic_build_wood(barracks: bool) -> u32 {
    if barracks { 225 } else { 100 }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn civic_build_ticks() -> u32 {
    90
}

/// The globe records elapsed ticks for a single builder. Convert to the same
/// remaining work as construct_crew, which pulses every other tick. With a
/// constant crew the correction on the second pulse leaves its rate unchanged.
pub fn civic_work_left(barracks: bool, ticks_left: u32) -> u32 {
    let hp = if barracks {
        1500.
    } else {
        crate::civic::civic_field(0, 3) as f64
    };
    single_work_left(hp, civic_build_ticks(), ticks_left)
}

pub fn single_work_left(hp: f64, total: u32, ticks_left: u32) -> u32 {
    let pulses = total.saturating_sub(ticks_left) / 2;
    if pulses == 0 {
        return total;
    }
    let rate = build(hp, total.into(), 1., 1, Phase::New).added;
    let done = 1. + rate * f64::from(pulses - 1);
    build(hp, total.into(), done.min(hp), 1, Phase::Steady).remaining as u32
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Phase {
    New,
    Correct(f64),
    Steady,
}

#[derive(Debug, PartialEq)]
pub struct Work {
    pub added: f64,
    pub remaining: f64,
    pub next: Phase,
}

pub fn build(max_hp: f64, total: f64, done: f64, crew: u32, phase: Phase) -> Work {
    let n = f64::from(crew);
    let hp_per_ms = (max_hp / (total * 500. * 3. / (n + 2.))) as f32;
    let rate = f64::from((1000. * f64::from(hp_per_ms) / n) as f32).ceil();
    // Only the second interval compensates for a change in crew size.
    let (advance, next) = match phase {
        Phase::New => (rate, Phase::Correct(rate)),
        Phase::Correct(old) => ((2. * rate - old).max(0.), Phase::Steady),
        Phase::Steady => (rate, Phase::Steady),
    };
    let added = advance.min(max_hp - done);
    Work {
        added,
        remaining: (total * (max_hp - (done + added)) / (max_hp - 1.)).ceil(),
        next,
    }
}

#[derive(Debug, PartialEq)]
pub struct Quote {
    pub hp: f64,
    pub required: f64,
    pub charge: f64,
}

pub fn quote(max_hp: f64, missing: f64, crew: u32, cost: f64) -> Quote {
    let per_worker = ((max_hp / 100.).ceil() * 3. / (f64::from(crew) + 2.)).ceil();
    let hp = missing.min(per_worker);
    let raw = cost * f64::from((hp / max_hp) as f32);
    Quote {
        hp,
        required: (raw + 0.0001).trunc(),
        charge: raw.trunc(),
    }
}

/// Minimum starting stock and actual consumption for a constant crew.
/// All but the last contribution are identical. The peak requirement is
/// either just before the last full contribution or before the remainder.
pub fn repair_total(max_hp: f64, missing: f64, crew: u32, cost: f64) -> Quote {
    if crew == 0 || !(0. < missing && missing <= max_hp && max_hp.is_finite()) {
        return Quote {
            hp: 0.,
            required: 0.,
            charge: 0.,
        };
    }
    let full = quote(max_hp, missing, crew, cost);
    let count = (missing / full.hp).ceil() - 1.;
    let last = quote(max_hp, missing - count * full.hp, crew, cost);
    let spent = count * full.charge;
    Quote {
        hp: missing,
        required: (spent + last.required).max(spent - full.charge + full.required),
        charge: spent + last.charge,
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn work_clock(elapsed: u32) -> u32 {
    if elapsed == 0 { 1 } else { 0 }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn building_refund(cost: f64, left: f64, total: f64) -> f64 {
    (cost * left / total).floor()
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use std::cell::Cell;
    // The host reads three numbers immediately after each call. No pointers
    // are accepted from the host, and no allocations occur in the tick loop.
    thread_local! {static OUTPUT: Cell<[f64;3]>=const {Cell::new([0.;3])};}
    fn output(values: [f64; 3]) -> *const f64 {
        OUTPUT.with(|buf| {
            buf.set(values);
            buf.as_ptr().cast()
        })
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn build_work(
        max_hp: f64,
        total: f64,
        done: f64,
        crew: u32,
        first: f64,
    ) -> *const f64 {
        // -1 marks a new builder, 0 an already compensated builder.
        use super::Phase;
        let phase = if first < 0. {
            Phase::New
        } else if first == 0. {
            Phase::Steady
        } else {
            Phase::Correct(first)
        };
        let work = super::build(max_hp, total, done, crew, phase);
        let next = match work.next {
            Phase::Correct(rate) => rate,
            _ => 0.,
        };
        output([work.added, work.remaining, next])
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn repair_estimate(
        max_hp: f64,
        missing: f64,
        crew: u32,
        cost: f64,
    ) -> *const f64 {
        let q = super::repair_total(max_hp, missing, crew, cost);
        output([q.hp, q.required, q.charge])
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn repair_quote(max_hp: f64, missing: f64, crew: u32, cost: f64) -> *const f64 {
        let q = super::quote(max_hp, missing, crew, cost);
        output([q.hp, q.required, q.charge])
    }
}

/// Only completed research buildings with an empty queue. Ownership and the
/// selected entity ID are checked by the host before removal. No refund.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn can_demolish(faith: u32, object: u32, finished: bool, idle: bool) -> bool {
    matches!(faith, 1..=8) && matches!(object, 39 | 60 | 62) && finished && idle
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn demolition_requires_completed_idle_research_site() {
        for object in [39, 60, 62] {
            assert!(can_demolish(1, object, true, true));
            assert!(!can_demolish(0, object, true, true));
            assert!(!can_demolish(1, object, false, true));
            assert!(!can_demolish(1, object, true, false));
        }
        assert!(!can_demolish(1, 35, true, true));
    }
    #[test]
    fn early_crew_change_and_capped_completion() {
        let start = build(1500., 90., 1., 1, Phase::New);
        assert_eq!(start.added, 34.);
        let correction = build(1500., 90., 35., 2, start.next);
        assert_eq!(correction.added, 12.);
        let steady = build(1500., 90., 47., 2, correction.next);
        assert_eq!(steady.added, 23.);
        assert_eq!(steady.next, Phase::Steady);
        let last = build(1500., 90., 1499., 4, Phase::Steady);
        assert_eq!((last.added, last.remaining), (1., 0.));
    }
    #[test]
    fn repair_rounding_and_partial_delivery() {
        assert_eq!(
            quote(4000., 100., 1, 100.),
            Quote {
                hp: 40.,
                required: 1.,
                charge: 0.
            }
        );
        assert_eq!(
            quote(1500., 100., 2, 225.),
            Quote {
                hp: 12.,
                required: 1.,
                charge: 1.
            }
        );
        assert_eq!(quote(1500., 0.125, 2, 225.).hp, 0.125);
    }
    #[test]
    fn forecast_matches_sequential_repairs_including_short_last_steps() {
        for (hp, cost) in [
            (900., 100.),
            (900., 75.),
            (1500., 225.),
            (4000., 100.),
            (3500., 500.),
            (450., 15.),
        ] {
            for crew in [1, 2, 3, 4, 9, 32] {
                for missing in [0.125, 1., 9., 10., 20.5, 120., hp - 1.] {
                    let mut left = missing;
                    let mut stock: f64 = 0.;
                    let mut paid = 0.;
                    while left > 0. {
                        let step = quote(hp, left, crew, cost);
                        stock = stock.max(paid + step.required);
                        paid += step.charge;
                        left -= step.hp;
                    }
                    assert_eq!(
                        repair_total(hp, missing, crew, cost),
                        Quote {
                            hp: missing,
                            required: stock,
                            charge: paid
                        }
                    );
                }
            }
        }
        assert_eq!(
            repair_total(900., 10., 1, 100.),
            Quote {
                hp: 10.,
                required: 1.,
                charge: 0.
            }
        );
        assert_eq!(repair_total(900., 8., 1, 100.).required, 0.);
        assert_eq!(repair_total(900., 10., 0, 100.).hp, 0.);
    }

    #[test]
    fn cancel_only_refunds_unused_material() {
        assert_eq!(building_refund(225., 90., 90.), 225.);
        assert_eq!(building_refund(225., 1., 90.), 2.);
        assert_eq!(building_refund(225., 0., 90.), 0.);
        assert_eq!(work_clock(work_clock(0)), 0);
    }
}
