//! Queue rules for recruitment, research and epoch changes.
pub mod completion;
pub mod orders;
/// Base recruitment time before civilization bonuses, in simulation steps.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn basic_training_ticks(villager: bool) -> u32 {
    if villager { 56 } else { 64 }
}

const QUEUE_LIMIT: u32 = 8;

/// A negative slot rejects the order before payment. Epoch changes are
/// scheduled directly after the active job, never in front of it.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn queue_slot(len: u32, priority: bool) -> i32 {
    if len >= QUEUE_LIMIT {
        -1
    } else if priority && len > 0 {
        1
    } else {
        len as i32
    }
}

/// Placement for normal production orders. A full factory takes priority
/// over duplicate research or insufficient housing. Negative capacity is
/// possible after a lost bonus and must not prevent a refit or research.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn production_slot(len: u32, queued: bool, places: u32, free: i32) -> i32 {
    let slot = queue_slot(len, false);
    if slot < 0 {
        slot
    } else if queued {
        -2
    } else if places > free.max(0) as u32 {
        -3
    } else {
        slot
    }
}

#[test]
fn normal_production_reserves_only_new_population() {
    for len in 0..8 {
        for free in [-2, 0, 1, 2, 99] {
            assert_eq!(production_slot(len, false, 0, free), len as i32);
            assert_eq!(production_slot(len, true, 1, free), -2);
            for places in 1..=2 {
                let expected = if free < places { -3 } else { len as i32 };
                assert_eq!(production_slot(len, false, places as u32, free), expected);
            }
        }
    }
    assert_eq!(production_slot(8, true, 2, 0), -1);
    assert_eq!(production_slot(9, false, 0, 1), -1);
}

/// Shift-click reserves at most five consecutive slots. Each order
/// still needs the ordinary cost, uniqueness and population checks.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn production_batch(len: u32) -> u32 {
    QUEUE_LIMIT.saturating_sub(len).min(5)
}

/// Match the displayed queue length and selected slot before refunding
/// anything. A moved waiting order must never cancel the active one.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn cancel_slot(len: u32, seen: u32, index: u32, matches: bool) -> i32 {
    if len == seen && len <= QUEUE_LIMIT && index < len && matches {
        index as i32
    } else {
        -1
    }
}

#[test]
fn batches_and_cancellations_are_bounded_by_the_current_queue() {
    for len in 0..=8 {
        assert_eq!(production_batch(len), (8 - len).min(5));
        for index in 0..=8 {
            let expected = if index < len { index as i32 } else { -1 };
            assert_eq!(cancel_slot(len, len, index, true), expected);
            assert_eq!(cancel_slot(len, len + 1, index, true), -1);
            assert_eq!(cancel_slot(len, len, index, false), -1);
        }
    }
    assert_eq!(production_batch(u32::MAX), 0);
    assert_eq!(cancel_slot(9, 9, 0, true), -1);
}

/// Age orders preserve the legacy FIFO mode. A full queue takes precedence
/// over an order in another town (-2) or an unavailable transition (-3).
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn age_slot(
    len: u32,
    priority: bool,
    queued: bool,
    built: u32,
    required: u32,
) -> i32 {
    let slot = queue_slot(len, priority);
    if slot < 0 {
        slot
    } else if queued {
        -2
    } else if required == 0 || built < required {
        -3
    } else {
        slot
    }
}

#[test]
fn age_orders_require_completed_barracks_and_a_unique_slot() {
    assert_eq!(age_slot(8, true, true, 0, 0), -1);
    assert_eq!(age_slot(1, true, true, 2, 4), -2);
    assert_eq!(age_slot(0, true, false, 28, 0), -3);
    assert_eq!(age_slot(0, true, false, 3, 4), -3);
    assert_eq!(age_slot(3, true, false, 4, 4), 1);
    assert_eq!(age_slot(3, false, false, 4, 4), 3);
}

/// An occupied exit keeps the head job and its population reservation.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn production_left(remaining: u32, exit_blocked: bool) -> u32 {
    remaining.saturating_sub(1).max(u32::from(exit_blocked))
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn population_limit(world: u32, seats: u32) -> u32 {
    if world == 0 {
        200
    } else {
        world.checked_div(seats).unwrap_or_default()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn priority_respects_active_job_and_limit() {
        assert_eq!(queue_slot(0, true), 0);
        assert_eq!(queue_slot(5, true), 1);
        assert_eq!(queue_slot(7, false), 7);
        assert_eq!(queue_slot(8, true), -1);
        assert_eq!(queue_slot(8, false), -1);
    }
    #[test]
    fn blocked_exit_releases_exactly_one_job_when_free() {
        let mut left = 3;
        for _ in 0..15 {
            left = production_left(left, true);
        }
        assert_eq!(left, 1);
        assert_eq!(production_left(left, false), 0);
        assert_eq!(population_limit(800, 3), 266);
        assert_eq!(population_limit(0, 8), 200);
    }
}

/// The server and HUD use the same test. Bits follow protocol order, from
/// food (bit zero) through iron (bit four). Reject invalid numbers as well.
fn missing(stock: [f64; 5], price: [f64; 5]) -> u32 {
    let mut mask = 0;
    for (i, (available, cost)) in stock.into_iter().zip(price).enumerate() {
        if !available.is_finite() || !cost.is_finite() || cost < 0. || available < cost {
            mask |= 1 << i;
        }
    }
    mask
}

#[cfg(target_arch = "wasm32")]
#[unsafe(no_mangle)]
pub extern "C" fn missing_resources(
    food: f64,
    wood: f64,
    stone: f64,
    gold: f64,
    iron: f64,
    food_cost: f64,
    wood_cost: f64,
    stone_cost: f64,
    gold_cost: f64,
    iron_cost: f64,
) -> u32 {
    missing(
        [food, wood, stone, gold, iron],
        [food_cost, wood_cost, stone_cost, gold_cost, iron_cost],
    )
}

pub fn pay(stock: [f64; 5], price: [f64; 5]) -> Option<[f64; 5]> {
    (missing(stock, price) == 0).then(|| std::array::from_fn(|i| stock[i] - price[i]))
}

#[test]
fn preview_matches_payment_for_every_combination_of_shortages() {
    for mask in 0..32 {
        let stock = std::array::from_fn(|i| if mask & (1 << i) == 0 { 10. } else { 9.5 });
        assert_eq!(missing(stock, [10.; 5]), mask);
        assert_eq!(pay(stock, [10.; 5]).is_some(), mask == 0);
    }
    assert_eq!(
        missing([f64::INFINITY, 0., 0., 0., 0.], [0., -1., 0., f64::NAN, 0.]),
        11
    );
}

#[cfg(target_arch = "wasm32")]
#[unsafe(no_mangle)]
pub extern "C" fn try_pay(
    food: f64,
    wood: f64,
    stone: f64,
    gold: f64,
    iron: f64,
    food_cost: f64,
    wood_cost: f64,
    stone_cost: f64,
    gold_cost: f64,
    iron_cost: f64,
) -> *const f64 {
    use std::cell::Cell;
    thread_local! {static BALANCE:Cell<[f64;5]>=const{Cell::new([0.;5])};}
    match pay(
        [food, wood, stone, gold, iron],
        [food_cost, wood_cost, stone_cost, gold_cost, iron_cost],
    ) {
        None => std::ptr::null(),
        Some(next) => BALANCE.with(|buf| {
            buf.set(next);
            buf.as_ptr().cast()
        }),
    }
}
#[test]
fn payments_are_atomic_and_never_grant_material() {
    let stock = [100., 50., 40., 1., 0.];
    assert_eq!(
        pay(stock, [0., 50., 40., 0., 0.]),
        Some([100., 0., 0., 1., 0.])
    );
    assert_eq!(pay(stock, [0., 50., 40., 0., 1.]), None);
    assert_eq!(pay(stock, [0., 0., -1., 0., 0.]), None);
    assert_eq!(pay(stock, [f64::NAN, 0., 0., 0., 0.]), None);
}

/// Live AoC metallurgy is passive in every epoch (Gold readme, lines 324–326).
/// The standalone orbit scenario retains its versioned manual exchange.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn metallurgy_preset(expansion: bool, preset: u32) -> bool {
    use crate::orbit::powers::Power;
    Power::for_preset(expansion, preset) == Some(Power::Metallurgy)
}

/// Signed extra gold to debit in place of iron. A negative amount represents
/// iron spent for gold. Reserve each metal's own price before sharing excess.
/// When both stocks together fall short, leave that deficit on the price so
/// the normal atomic payment and the HUD agree on the outstanding amount.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn metallurgy_shift(gold: f64, iron: f64, gold_cost: f64, iron_cost: f64) -> f64 {
    if [gold, iron, gold_cost, iron_cost]
        .iter()
        .any(|v| !v.is_finite() || *v < 0.)
    {
        return 0.;
    }
    let g = gold - gold_cost;
    let i = iron - iron_cost;
    if g > 0. && i < 0. {
        g.min(-i)
    } else if i > 0. && g < 0. {
        -i.min(-g)
    } else {
        0.
    }
}

#[test]
fn metallurgy_only_spends_surplus_in_the_expansion() {
    for preset in 0..=24 {
        assert!(!metallurgy_preset(false, preset));
        assert_eq!(metallurgy_preset(true, preset), preset == 16);
    }
    for (g, i, pg, pi, expected) in [
        (80., 20., 60., 40., 20.),
        (80., 20., 60., 20., 0.),
        (0., 200., 200., 0., -200.),
        (0., 199., 200., 0., -199.),
        (1., 1., 2., 2., 0.),
        (1.25, 8.75, 5., 5., -3.75),
        (5., 0., 0., 6., 5.),
        (0., 0., 0., 0., 0.),
    ] {
        let shift = metallurgy_shift(g, i, pg, pi);
        assert_eq!(shift, expected);
        let price = [0., 0., 0., pg + shift, pi - shift];
        assert_eq!(pay([0., 0., 0., g, i], price).is_some(), g + i >= pg + pi);
    }
    assert_eq!(metallurgy_shift(f64::NAN, 10., 3., 1.), 0.);
}
