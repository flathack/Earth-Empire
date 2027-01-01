//! Workforce planning uses only the acting player's stocks and visible orders.
//! A price row contains food, wood, stone, gold and iron, in that order.
pub type Stock = [f64; 5];
const FOOD: usize = 0;
const WOOD: usize = 1;
const GOLD: usize = 3;
const IRON: usize = 4;
const BUFFER: Stock = [150., 175., 0., 0., 90.];

/// Prices exclude purchases already paid for. Existing and committed units
/// count towards the target, with the remaining population shared by both.
pub fn forecast(
    [citizen, troop, upgrades, research, advance, barracks]: [Stock; 6],
    free: u32,
    citizens: u32,
    army: u32,
    limit: u32,
    missing_sites: u32,
) -> [Stock; 2] {
    let recruits = free.min(6_u32.saturating_sub(citizens));
    let soldiers = (free - recruits).min(limit.saturating_sub(army));
    let military = std::array::from_fn(|i| troop[i] * f64::from(soldiers) + upgrades[i]);
    let growth = std::array::from_fn(|i| {
        citizen[i] * f64::from(recruits)
            + research[i]
            + advance[i]
            + barracks[i] * f64::from(missing_sites)
    });
    [military, growth]
}

pub fn priorities(
    [military, growth]: [Stock; 2],
    funds: Stock,
    incoming: Stock,
    depot: bool,
) -> Stock {
    let mut weights = [3., 1., 0., 0., 1.15];
    for (i, w) in weights.iter_mut().enumerate() {
        let stock = funds[i] + incoming[i];
        let need = military[i] + growth[i] + BUFFER[i];
        if need == 0. {
            continue;
        }
        if i == GOLD && stock < need {
            *w = 1.;
        }
        let urgent =
            military[i] > stock || (i == FOOD && stock < 90.) || (i == WOOD && stock < 100.);
        let shortage = (need - stock).max(0.) / need;
        *w = *w * (need / stock.max(1.)).min(1.) + shortage * 2. + if urgent { 3. } else { 0. };
    }
    if depot && funds[IRON] >= military[IRON] {
        weights[IRON] *= 0.5;
    }
    if funds[IRON] + incoming[IRON] >= military[IRON] + growth[IRON] + BUFFER[IRON] {
        weights[IRON] = 0.;
    }
    if funds[WOOD] >= growth[WOOD] + 2. * BUFFER[WOOD]
        && funds[IRON] >= growth[IRON]
        && funds[GOLD] >= growth[GOLD]
    {
        weights[FOOD] *= 2.;
    }
    weights
}

// The two age costs are equal. Count each unit of stock only once.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn expansion_minerals(gold: f64, iron: f64, metallurgy: bool) -> f64 {
    if metallurgy {
        (gold + iron) * 0.5
    } else {
        gold.min(iron)
    }
}

fn pooled(mut row: Stock) -> Stock {
    row[IRON] += row[GOLD];
    row[GOLD] = 0.;
    row
}

pub fn metal_priorities(demand: [Stock; 2], funds: Stock, incoming: Stock, depot: bool) -> Stock {
    // One mineral buffer and one shortage, served by either visible mine.
    let mut weights = priorities(demand.map(pooled), pooled(funds), pooled(incoming), depot);
    weights[GOLD] = weights[IRON];
    weights
}

/// Only divert a worker to the outer barracks sites when the next
/// age is funded. Keep enough wood for a pair of barracks, the harbour,
/// two transports and a replacement granary with its first field.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn island_expansion(
    raid: bool,
    next_age: u32,
    food: f64,
    wood: f64,
    minerals: f64,
    barracks: f64,
    farm_pair: f64,
) -> bool {
    let fleet = crate::fishing::DOCK_WOOD + 2 * crate::transport::transport_wood();
    island_expansion_quote(
        raid,
        next_age,
        food,
        wood,
        minerals,
        barracks,
        farm_pair + f64::from(fleet),
    )
}

/// Include both the replacement farm pair and the fleet in the reserve.
/// Earlier replays retain the original fixed dock and transport allowance.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn island_expansion_quote(
    raid: bool,
    next_age: u32,
    food: f64,
    wood: f64,
    minerals: f64,
    barracks: f64,
    reserve: f64,
) -> bool {
    let food_cost = crate::progression::age_food(next_age);
    !raid
        && food_cost > 0
        && food >= f64::from(food_cost)
        && minerals >= f64::from(crate::progression::age_mineral(next_age))
        && wood >= 2. * barracks + reserve
}

/// The host excludes carriers and farmers before selecting a builder.
/// With the timber reserve funded, keep miners on the advance costs.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn expansion_builder(idle: bool, timber: bool) -> u32 {
    if idle {
        0
    } else if timber {
        1
    } else {
        2
    }
}

/// Establish a coastal production site before using the extra inland
/// bearings. The outer ring is ten metres from the town.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn coastal_barracks(dock_distance: f64, town_distance: f64) -> bool {
    dock_distance <= 8. && town_distance > 9.5
}

/// Leave two pedestrian widths between the dock and the new depot.
/// Near a harbour, favour the outer edge to keep the town approach open.
/// Equal scores keep the first viable bearing.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn mining_score(dock_gap: f64, mine_to_dock: f64, town_distance: f64) -> f64 {
    if dock_gap < 2. * 0.7 {
        -1.
    } else if mine_to_dock < 8. {
        town_distance
    } else {
        0.
    }
}

/// A mine and settlement require 4.05 m clearance. Keep the centre
/// within the mineral delivery radius, while leaving room for a barracks
/// on an alternate bearing ten metres from the town.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn mining_offset(index: usize, axis: usize, depot: bool) -> f64 {
    if index >= 32 {
        return f64::NAN;
    }
    ring_offset(index, axis, if depot { 4.25 } else { 10. })
}

/// Free coordinates relative to the town when the usual granary sites
/// are crowded. Each ring tests 32 bearings; none snap to terrain cells.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn granary_offset(index: usize, axis: usize) -> f64 {
    let Some(radius) = [6., 10., 7., 9., 11.].get(index / 32) else {
        return f64::NAN;
    };
    ring_offset(index, axis, *radius)
}

fn ring_offset(index: usize, axis: usize, radius: f64) -> f64 {
    let angle = std::f64::consts::TAU * (index % 32) as f64 / 32.;
    match axis {
        0 => radius * angle.cos(),
        1 => radius * angle.sin(),
        _ => f64::NAN,
    }
}

/// Keep the same usable margin between the edge of a granary and field centres.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn field_reach(large: bool) -> f64 {
    if large {
        crate::terrain::barracks_radius() + 4.35
    } else {
        6.
    }
}

/// A 4 m radius crop plot needs a wider belt than the compact field.
/// Earlier continental matches keep their exact store-to-field limit.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn plot_reach(large: bool, wide: bool) -> f64 {
    if large && wide {
        crate::terrain::barracks_radius() + crate::terrain::housing_radius() + 3.5
    } else {
        field_reach(large)
    }
}

/// Twelve visible plot candidates lie on a 4.5 m ring. Adjacent plots
/// overlap, but two steps give 4.5 m of separation. Find a first field
/// compatible with as many as three growers, with a stable angular tie break.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn farm_layout(mask: u32) -> u32 {
    let mut best = 0_u32;
    for start in 0..12 {
        if mask & (1 << start) == 0 {
            continue;
        }
        let mut layout = 1_u32 << start;
        let mut step = 2;
        while step <= 10 {
            let bit = 1 << ((start + step) % 12);
            if mask & bit != 0 {
                layout |= bit;
                if layout.count_ones() == 3 {
                    return layout;
                }
                step += 1;
            }
            step += 1;
        }
        if layout.count_ones() > best.count_ones() {
            best = layout;
        }
    }
    best
}

/// Fold eligible citizens into a stable cycle independent of entity order.
/// IDs start at one. A stopped carrier still needs an order from the player.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn next_idle_citizen(cursor: u32, best: u32, id: u32, busy: bool) -> u32 {
    if busy || id == 0 {
        return best;
    }
    if best == 0 || (id <= cursor, id) < (best <= cursor, best) {
        id
    } else {
        best
    }
}

// A new order has no return flag yet. Only a deposit marks it as delivered.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn worker_available(loaded: bool, idle: bool, delivered: bool) -> bool {
    !loaded && (idle || delivered)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn worker_switch(score: f64, current: f64, assigned: u32) -> bool {
    assigned > 0 && score > 1.6 * current / f64::from(assigned)
}

/// Rows for sites are [resource, selectable, occupancy]. Resource 5 is a
/// staffed farm, counted as food but never vacated for another source.
/// Worker rows are [one-based current site or zero, available, new site].
/// The caller supplies sources in distance and entity-ID order.
pub fn allocate_workers(
    weights: Stock,
    sites: &mut [[u32; 3]],
    workers: &mut [[u32; 3]],
    limits: [u32; 2],
) {
    const FARM: u32 = 5;
    let resource = |code: u32| if code == FARM { FOOD } else { code as usize };
    let mut assigned = [0_u32; 5];
    for site in sites.iter_mut() {
        site[2] = 0;
    }
    for [source, _, target] in workers.iter_mut() {
        *target = 0;
        if let Some(site) = sites.get_mut(source.wrapping_sub(1) as usize)
            && site[0] <= FARM
        {
            assigned[resource(site[0])] += 1;
            site[2] += 1;
        }
    }
    for [source, ready, target] in workers {
        if *ready == 0 {
            continue;
        }
        let current = source.wrapping_sub(1) as usize;
        let old = sites.get(current).map(|site| site[0]);
        if old.is_some_and(|kind| kind >= FARM) {
            continue;
        }
        let mut best = None;
        let mut score = 0.;
        for (index, &[code, open, count]) in sites.iter().enumerate() {
            let limit = match code {
                0 => limits[0], // forage patch
                2..=4 => limits[1],
                _ => u32::MAX,
            };
            if open == 0 || code > FARM || count >= limit {
                continue;
            }
            let key = resource(code);
            if old == Some(key as u32) {
                continue;
            }
            let value = weights[key] / (1. + f64::from(assigned[key]));
            if value > score {
                score = value;
                best = Some(index);
            }
        }
        let Some(index) = best else { continue };
        if let Some(code) = old {
            let key = resource(code);
            if !worker_switch(score, weights[key], assigned[key]) {
                continue;
            }
            assigned[key] -= 1;
            sites[current][2] -= 1;
        }
        assigned[resource(sites[index][0])] += 1;
        sites[index][2] += 1;
        *target = index as u32 + 1;
    }
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::Cell;
    thread_local! {
        static JOBS: std::cell::RefCell<Vec<[u32; 3]>> = const { std::cell::RefCell::new(Vec::new()) };
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn allocation_buffer(rows: u32) -> *mut u32 {
        JOBS.with_borrow_mut(|jobs| {
            jobs.resize(rows as usize, [0; 3]);
            jobs.as_mut_ptr().cast()
        })
    }

    // Consume the weights of the immediately preceding workforce_plan call.
    #[unsafe(no_mangle)]
    pub extern "C" fn allocate_work(site_count: u32, metallurgy: bool, berries: u32, mines: u32) {
        JOBS.with_borrow_mut(|jobs| {
            let (sites, workers) = jobs.split_at_mut(site_count as usize);
            if metallurgy {
                // Slots stay distinct for the per-mine cap. Count their
                // workers together when comparing food, wood and minerals.
                for site in sites.iter_mut() {
                    if site[0] == GOLD as u32 {
                        site[0] = IRON as u32;
                    }
                }
            }
            allocate_workers(DATA.with(Cell::get)[2], sites, workers, [berries, mines]);
        });
    }
    // Six price rows, stock and cargo in. Military, growth and weights out.
    thread_local! {
        static DATA: Cell<[Stock;8]> = const { Cell::new([[0.;5];8]) };
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn workforce_buffer() -> *mut f64 {
        DATA.with(|data| data.as_ptr().cast())
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn workforce_plan(
        free: u32,
        citizens: u32,
        army: u32,
        limit: u32,
        missing_sites: u32,
        depot: bool,
        metallurgy: bool,
    ) {
        DATA.with(|buffer| {
            let mut rows = buffer.get();
            let demand = forecast(
                *rows.first_chunk::<6>().unwrap(),
                free,
                citizens,
                army,
                limit,
                missing_sites,
            );
            let weigh = if metallurgy {
                super::metal_priorities
            } else {
                priorities
            };
            rows[2] = weigh(demand, rows[6], rows[7], depot);
            rows[..2].copy_from_slice(&demand);
            buffer.set(rows);
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn pooled_mines_count_cargo_once_and_preserve_both_age_costs() {
        let mut demand = [[0.; 5]; 2];
        demand[0][GOLD] = 50.;
        demand[1][IRON] = 100.;
        let mut stock = [0.; 5];
        stock[IRON] = 140.;
        let mut cargo = [0.; 5];
        cargo[GOLD] = 99.;
        let weights = metal_priorities(demand, stock, cargo, true);
        assert!(weights[IRON] > 0.);
        assert_eq!(weights[GOLD], weights[IRON]);
        cargo[GOLD] += 1.;
        let funded = metal_priorities(demand, stock, cargo, true);
        assert_eq!(&funded[3..], &[0., 0.]);
        assert_eq!(expansion_minerals(15., 185., true), 100.);
        assert_eq!(expansion_minerals(15., 185., false), 15.);
        assert_eq!(expansion_minerals(199., 0., true), 99.5);
    }

    #[test]
    fn mines_fill_in_stable_order_and_release_slots_immediately() {
        let mut sites = [[4, 1, 0], [4, 1, 0], [0, 1, 0]];
        let mut workers = [[1, 0, 0]; 8];
        workers[6] = [0, 1, 0];
        workers[7] = [0, 1, 0];
        allocate_workers(
            [0., 0., 0., 0., 1.],
            &mut sites,
            &mut workers,
            [u32::MAX, 6],
        );
        assert_eq!(workers[6][2], 2);
        assert_eq!(workers[7][2], 2);
        workers[0][1] = 1;
        allocate_workers(
            [1., 0., 0., 0., 3.6],
            &mut sites,
            &mut workers,
            [u32::MAX, 6],
        );
        assert_eq!(workers[0][2], 3);
        assert_eq!(workers[6][2], 1);
        assert_eq!(workers[7][2], 2);
    }

    #[test]
    fn farms_and_busy_workers_count_without_switching() {
        let mut sites = [[5, 0, 0], [0, 1, 0], [1, 1, 0], [3, 0, 0]];
        let mut workers = [[1, 1, 0], [2, 0, 0], [0, 1, 0], [0, 1, 0]];
        allocate_workers(
            [3., 1.5, 0., 99., 0.],
            &mut sites,
            &mut workers,
            [u32::MAX, 6],
        );
        assert_eq!(workers.map(|w| w[2]), [0, 0, 3, 2]);
    }

    #[test]
    fn island_growth_preserves_fleet_food_and_advance_funds() {
        let ready =
            |raid, age, food, wood, ore| island_expansion(raid, age, food, wood, ore, 225., 175.);
        assert!(ready(false, 5, 1200., 1000., 625.));
        let reserve = 106. + 43. + 149. + 2. * 200.;
        assert!(island_expansion_quote(
            false, 5, 1200., 1080., 625., 191., reserve
        ));
        assert!(!island_expansion_quote(
            false, 5, 1200., 1079., 625., 191., reserve
        ));
        assert!(!ready(true, 5, 1200., 1000., 625.));
        assert!(!ready(false, 5, 1199., 1000., 625.));
        assert!(!ready(false, 5, 1200., 999., 625.));
        assert!(!ready(false, 5, 1200., 1000., 624.));
        assert!(!ready(false, 16, 3000., 1000., 2000.));
        assert!(expansion_builder(true, false) < expansion_builder(false, true));
        assert!(expansion_builder(false, true) < expansion_builder(false, false));
        assert!(coastal_barracks(8., 10.));
        assert!(!coastal_barracks(8.01, 10.));
        assert!(!coastal_barracks(6., 9.));
    }

    #[test]
    fn keep_harbour_access_and_prefer_outer_sites_only_near_a_dock() {
        assert_eq!(mining_score(1.39, 5., 9.), -1.);
        assert!(mining_score(1.4, 5., 9.) > mining_score(2., 5., 8.));
        assert_eq!(mining_score(2., 8., 9.), mining_score(3., 12., 8.));
        assert_eq!(mining_score(f64::INFINITY, f64::INFINITY, 9.), 0.);
    }

    #[test]
    fn mining_sites_fit_the_bonus_radius_without_snapping() {
        for i in 0..32 {
            for (depot, radius) in [(true, 4.25), (false, 10.)] {
                let x = mining_offset(i, 0, depot);
                let z = mining_offset(i, 1, depot);
                assert!((x.hypot(z) - radius).abs() < 1e-10);
                if depot {
                    assert!(x.hypot(z) >= 4.05 && x * x + z * z <= 20.);
                }
            }
        }
        assert_ne!(mining_offset(1, 0, true).fract(), 0.);
        assert!(mining_offset(32, 0, true).is_nan());
        assert!(mining_offset(0, 2, false).is_nan());
    }

    #[test]
    fn granaries_use_free_coordinates_on_five_rings() {
        for i in 0..160 {
            let x = granary_offset(i, 0);
            let z = granary_offset(i, 1);
            assert!((x.hypot(z) - [6., 10., 7., 9., 11.][i / 32]).abs() < 1e-10);
        }
        assert_ne!(granary_offset(1, 0).fract(), 0.);
        assert!(granary_offset(160, 0).is_nan());
        assert!(granary_offset(1, 2).is_nan());
    }

    #[test]
    fn layouts_match_exhaustive_search_including_the_wraparound_pair() {
        let separated = |bits: u32| bits & ((bits << 1) | (bits >> 11)) == 0;
        for mask in 0..4096 {
            let layout = farm_layout(mask);
            assert_eq!(layout & !mask, 0);
            assert!(separated(layout));
            let mut subset = mask;
            let mut most = 0;
            while subset != 0 {
                if separated(subset) {
                    most = most.max(subset.count_ones());
                }
                subset = (subset - 1) & mask;
            }
            assert_eq!(layout.count_ones(), most.min(3), "mask {mask}");
        }
    }

    #[test]
    fn idle_cycle_skips_busy_citizens_and_wraps_after_a_lost_selection() {
        let next = |cursor| {
            [(9, false), (4, true), (2, false), (8, false)]
                .into_iter()
                .fold(0, |best, (id, busy)| {
                    next_idle_citizen(cursor, best, id, busy)
                })
        };
        assert_eq!(
            [next(0), next(2), next(7), next(8), next(9)],
            [2, 8, 8, 9, 2]
        );
        assert_eq!(next_idle_citizen(9, 0, 9, true), 0);
    }

    #[test]
    fn one_free_slot_cannot_fund_two_units() {
        let mut prices = [[0.; 5]; 6];
        prices[0][FOOD] = 50.;
        prices[1][FOOD] = 30.;
        prices[2][IRON] = 55.;
        prices[4][FOOD] = 1000.;
        prices[5][WOOD] = 150.;
        let [army, growth] = forecast(prices, 1, 5, 4, 6, 2);
        assert_eq!(army, [0., 0., 0., 0., 55.]);
        assert_eq!(growth, [1050., 300., 0., 0., 0.]);
        let [army, growth] = forecast(prices, 1, 6, 4, 6, 0);
        assert_eq!(army[FOOD], 30.);
        assert_eq!(growth[FOOD], 1000.);
    }

    #[test]
    fn incoming_iron_covers_the_last_shortfall() {
        let mut demand = [[0.; 5]; 2];
        demand[0][IRON] = 60.;
        let mut funds = [0.; 5];
        funds[IRON] = 140.;
        let mut cargo = [0.; 5];
        cargo[IRON] = 9.;
        let weight = priorities(demand, funds, cargo, false)[IRON];
        assert!(weight > 0.);
        assert_eq!(priorities(demand, funds, cargo, true)[IRON], weight * 0.5);
        cargo[IRON] = 10.;
        assert_eq!(priorities(demand, funds, cargo, false)[IRON], 0.);
    }

    #[test]
    fn protect_cargo_and_require_a_strict_gain() {
        assert!(!worker_available(true, true, true));
        assert!(!worker_available(false, false, false));
        assert!(worker_available(false, false, true));
        assert!(!worker_switch(1.6, 2., 2));
        assert!(worker_switch(1.61, 2., 2));
    }
}

#[test]
fn seventh_worker_uses_the_matching_site_limit() {
    for code in [0, 1, 2, 3, 4] {
        for limit in [6, 7] {
            let mut workers = [[0, 1, 0]; 8];
            let mut sites = [[code, 1, 0], [code, 1, 0]];
            allocate_workers([1.; 5], &mut sites, &mut workers, [limit, limit]);
            let first = if code == 1 { 8 } else { limit };
            assert_eq!(sites[0][2], first);
            assert_eq!(sites[1][2], 8 - first);
        }
    }
}
