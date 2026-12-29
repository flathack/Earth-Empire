//! Standard age costs and the accelerated river scenario clock.
//! Preserve the previous web catalogue, including the expansion-only last age.
const COSTS: [(u32, u32); 15] = [
    (0, 0),
    (850, 0),
    (750, 400),
    (1000, 500),
    (1200, 625),
    (1450, 725),
    (1650, 825),
    (1750, 850),
    (1800, 900),
    (2200, 1100),
    (2250, 1150),
    (2350, 1175),
    (2675, 1350),
    (2700, 1375),
    (3000, 1500),
];

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn age_food(age: u32) -> u32 {
    COSTS.get(age.wrapping_sub(1) as usize).map_or(0, |v| v.0)
}

// Both gold and iron use this amount.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn age_mineral(age: u32) -> u32 {
    COSTS.get(age.wrapping_sub(1) as usize).map_or(0, |v| v.1)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn age_ms(age: u32) -> u32 {
    if (1..=15).contains(&age) {
        115000 + 5000 * age
    } else {
        0
    }
}

/// Zero denotes a locked transition. The existing barracks counts.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn age_required(first: u32, current: u32, last: u32, expansion: bool) -> u32 {
    if first == 0 || current < first || current >= last || last > 14 + u32::from(expansion) {
        return 0;
    }
    2 * (current - first + 1)
}

#[derive(Clone, Copy, Debug)]
pub struct Tier {
    pub from: u32,
    pub to: u32,
    /// One-based index into this same list. Zero denotes a root.
    pub parent: u32,
}

/// All edges must lead strictly backwards in time. This also excludes
/// cycles, independently of catalogue order and translated names.
pub fn valid_graph(rows: &[Tier], last: u32) -> bool {
    (1..=15).contains(&last)
        && !rows.is_empty()
        && rows.iter().all(|row| {
            row.from > 0
                && row.from <= row.to
                && row.to <= last
                && (row.parent == 0
                    || rows
                        .get((row.parent - 1) as usize)
                        .is_some_and(|p| p.from < row.from))
        })
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn research_open(age: u32, from: u32, completed: bool, ready: bool) -> bool {
    from > 0 && age >= from && age <= 15 && !completed && ready
}

/// A change of age opens a purchase, but never changes a unit on its own.
/// Return 1 to train, 2 to buy the next type, 0 to hide this option.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn troop_option(
    age: u32,
    from: u32,
    to: u32,
    owned: bool,
    base_ready: bool,
    replaced: bool,
) -> u32 {
    if age < from || age > to || replaced {
        0
    } else if owned {
        1
    } else if base_ready {
        2
    } else {
        0
    }
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::RefCell;
    thread_local! {
        static GRAPH:RefCell<Vec<Tier>>=const{RefCell::new(Vec::new())};
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn tier_push(from: u32, to: u32, parent: u32) {
        GRAPH.with_borrow_mut(|rows| rows.push(Tier { from, to, parent }))
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn tier_validate(last: u32) -> bool {
        GRAPH.with_borrow_mut(|rows| {
            let valid = valid_graph(rows, last);
            rows.clear();
            valid
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn all_base_transitions_and_expansion_limit() {
        let mut totals = [0; 3];
        for age in 1..14 {
            assert_eq!(age_required(1, age, 14, false), 2 * age);
            assert_eq!(age_required(age, age, 14, false), 2);
            totals[0] += age_food(age + 1);
            totals[1] += age_mineral(age + 1);
            totals[2] += age_ms(age + 1) / 500;
        }
        assert_eq!(totals, [22625, 10975, 4030]);
        assert_eq!(age_required(1, 14, 14, false), 0);
        assert_eq!(age_required(1, 14, 15, false), 0);
        assert_eq!(age_required(1, 14, 15, true), 28);
        assert_eq!(age_required(3, 2, 14, false), 0);
        assert_eq!(age_required(0, 1, 14, false), 0);
    }

    #[test]
    fn graph_rejects_missing_future_and_cyclic_prerequisites() {
        let mut rows = [
            Tier {
                from: 3,
                to: 14,
                parent: 2,
            },
            Tier {
                from: 1,
                to: 14,
                parent: 0,
            },
        ];
        assert!(valid_graph(&rows, 14));
        rows[1].parent = 1;
        assert!(!valid_graph(&rows, 14));
        rows[1].parent = 0;
        rows[0].parent = 3;
        assert!(!valid_graph(&rows, 14));
        rows[0].parent = 1;
        assert!(!valid_graph(&rows, 14));
        rows[0].parent = 0;
        rows[1].to = 15;
        assert!(!valid_graph(&rows, 14));
        assert!(valid_graph(&rows, 15));
    }
}
