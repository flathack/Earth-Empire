//! Queue rules for recruitment, research and epoch changes.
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

/// Food, wood, stone, gold and iron, in protocol order. Never expose a
/// partially charged balance if any one of the resources is missing.
pub fn pay(mut stock: [f64; 5], price: [f64; 5]) -> Option<[f64; 5]> {
    for (available, cost) in stock.iter_mut().zip(price) {
        if !available.is_finite() || !cost.is_finite() || cost < 0. || *available < cost {
            return None;
        }
        *available -= cost;
    }
    Some(stock)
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
