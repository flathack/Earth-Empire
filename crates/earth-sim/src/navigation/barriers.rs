//! Per-player land obstacles. The host retains entity references in map order.
use crate::{forts::gate_passable, lobby::seat};

/// One bit per gate owner. Older rooms only have the packed team IDs.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn navigation_allies(
    viewer: u32,
    directed: bool,
    teams: u32,
    low: u32,
    high: u32,
) -> u32 {
    if viewer >= 8 {
        return 0;
    }
    let rows = u64::from(low) | (u64::from(high) << 32);
    let friendly = |a: u32, b: u32| rows & (1 << (8 * a + b)) != 0;
    let mut mask = 1 << viewer;
    for other in 0..8 {
        let allied = if directed {
            friendly(viewer, other) && friendly(other, viewer)
        } else {
            seat(teams, viewer) == seat(teams, other)
        };
        if allied {
            mask |= 1 << other;
        }
    }
    mask
}

/// Wire kinds in src/segments.js. Unknown structures obstruct by default.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn navigation_blocks(
    viewer: u32,
    allies: u32,
    forts: u32,
    owner: i32,
    alive: bool,
    planned: bool,
    kind: u32,
    remaining: u32,
) -> bool {
    if !alive || !(0..8).contains(&owner) || (planned && viewer != owner as u32) {
        return false;
    }
    match kind {
        1..=4 => false, // citizens, soldiers, priests, prophets
        5 | 6 => false, // boats and fields
        7 => !gate_passable(forts, remaining, allies & (1 << owner) != 0),
        _ => true,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_mutual_rows_open_gates() {
        for a in 0..8 {
            for b in 0..8 {
                let one = 1u64 << (8 * a + b);
                let both = one | (1u64 << (8 * b + a));
                let allies =
                    |rows: u64| navigation_allies(a, true, 0, rows as u32, (rows >> 32) as u32);
                assert_eq!(allies(one), 1 << a);
                assert_eq!(allies(both), (1 << a) | (1 << b));
            }
        }
        assert_eq!(navigation_allies(7, false, 0x06543210, 0, 0), 129);
        assert_eq!(navigation_allies(8, false, 0, 0, 0), 0);
    }
    #[test]
    fn only_completed_supported_gates_allow_passage() {
        let gate =
            |version, left, mask| navigation_blocks(0, mask, version, 7, true, false, 7, left);
        assert!(gate(0, 0, 128));
        assert!(gate(1, 1, 128));
        assert!(gate(2, 0, 1));
        assert!(!gate(2, 0, 128));
        assert!(!navigation_blocks(0, 1, 2, -1, true, false, 7, 0));
    }
}
