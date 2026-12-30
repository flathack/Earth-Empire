//! Flusswacht AI policy. No changes to player costs or production speed.
//! The caller supplies only visible enemies and the acting player's queues.

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn defence_radius() -> f64 {
    17.
}

/// Include accepted recruits in strength, never upgrades or empty buildings.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn defend_first(raid: bool, strength: u32, limit: u32, free_barracks: bool) -> bool {
    raid && free_barracks && strength < limit
}

/// Keep 60% of the target strength, rounding up. A missing guard may
/// consume the reserve even when no enemy has been sighted.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn guard_ready(strength: u32, limit: u32) -> bool {
    u64::from(strength) * 5 >= u64::from(limit) * 3
}

/// Start protecting the next epoch only once gold and a quarter of its iron
/// cost are available. An active raid releases this reserve immediately.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn reserve_epoch(
    raid: bool,
    sites: u32,
    required: u32,
    gold: f64,
    iron: f64,
    gold_cost: f64,
    iron_cost: f64,
) -> bool {
    !raid && sites >= required && gold >= gold_cost && iron >= iron_cost * 0.25
}

/// Check each resource actually debited by the military order. Another
/// resource may still be short without preventing this purchase.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn reserve_covers(stock: f64, purchase: f64, epoch: f64) -> bool {
    stock - purchase >= epoch
}

/// A long recruitment must not block emergency defence or a depleted economy.
/// Promotions use the same gate, but need no extra population slot.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn warrior_plan(
    epoch: u32,
    raid: bool,
    workers: u32,
    strength: u32,
    limit: u32,
    promotion: bool,
    recruit: bool,
) -> u32 {
    let minimum = if epoch >= 4 { 6 } else { 3 };
    if epoch < 3 || raid || workers < minimum || !guard_ready(strength, limit) {
        return 0;
    }
    if promotion { 2 } else { u32::from(recruit) }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn warrior_requires_guard_and_workforce_even_with_surplus() {
        for (limit, guard) in [(8, 5), (10, 6), (14, 9)] {
            let plan =
                |age, raid, workers, n| warrior_plan(age, raid, workers, n, limit, true, true);
            assert_eq!(plan(4, false, 6, guard), 2);
            assert_eq!(plan(4, true, 6, guard), 0);
            assert_eq!(plan(4, false, 5, guard), 0);
            assert_eq!(plan(4, false, 6, guard - 1), 0);
            assert_eq!(warrior_plan(3, false, 3, guard, limit, false, true), 1);
            assert_eq!(warrior_plan(3, false, 3, guard, limit, false, false), 0);
        }
    }

    #[test]
    fn immediate_defence_requires_a_free_production_slot() {
        for (limit, minimum) in [(8, 5), (10, 6), (14, 9)] {
            assert!(guard_ready(minimum, limit));
            assert!(!guard_ready(minimum - 1, limit));
            assert!(defend_first(true, minimum, limit, true));
            assert!(!defend_first(false, minimum, limit, true));
            assert!(!defend_first(true, minimum, limit, false));
            assert!(!defend_first(true, limit, limit, true));
        }
    }

    #[test]
    fn mineral_threshold_and_surplus_are_inclusive() {
        for cost in [500., 625.] {
            let needed: f64 = cost / 4.;
            assert!(reserve_epoch(false, 2, 2, cost, needed.ceil(), cost, cost));
            assert!(!reserve_epoch(
                false,
                2,
                2,
                cost,
                needed.ceil() - 1.,
                cost,
                cost
            ));
            assert!(!reserve_epoch(false, 1, 2, cost, cost, cost, cost));
            assert!(!reserve_epoch(true, 2, 2, cost, cost, cost, cost));
            assert!(!reserve_epoch(false, 2, 2, cost - 1., cost, cost, cost));
            assert!(reserve_covers(cost + 30., 30., cost));
            assert!(!reserve_covers(cost + 29., 30., cost));
        }
    }
}
