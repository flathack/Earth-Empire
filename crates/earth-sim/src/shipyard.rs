//! Automatic repairs by completed docks. The one-second clock and strongest
//! overlapping field are scenario rules pending timing measurements.
#[derive(Clone, Copy)]
pub struct Tier {
    pub id: &'static str,
    pub epoch: u8,
    pub wood: u32,
    pub gold: u32,
    pub iron: u32,
    pub repair: u32,
}
pub const TIERS: [Tier; 3] = [
    Tier {
        id: "cofferdam",
        epoch: 5,
        wood: 100,
        gold: 50,
        iron: 0,
        repair: 2,
    },
    Tier {
        id: "dryDock",
        epoch: 8,
        wood: 100,
        gold: 75,
        iron: 0,
        repair: 5,
    },
    Tier {
        id: "divingGear",
        epoch: 11,
        wood: 250,
        gold: 0,
        iron: 100,
        repair: 9,
    },
];

macro_rules! field {
    ($name:ident,$key:ident) => {
        #[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
        pub extern "C" fn $name(level: u32) -> u32 {
            TIERS
                .get(level.wrapping_sub(1) as usize)
                .map_or(0, |t| u32::from(t.$key))
        }
    };
}
field!(shipyard_epoch, epoch);
field!(shipyard_wood, wood);
field!(shipyard_gold, gold);
field!(shipyard_iron, iron);

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn shipyard_ticks() -> u32 {
    50
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn shipyard_rate(level: u32) -> u32 {
    if level == 0 {
        1
    } else {
        TIERS.get((level - 1) as usize).map_or(0, |t| t.repair)
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn shipyard_radius() -> f64 {
    6.0
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn shipyard_pulse(tick: f64) -> bool {
    tick > 0. && tick % 10. == 0.
}

/// The UI can answer the coverage question without receiving an ally's
/// private research level. The simulation applies the best rate separately.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn shipyard_covers(allied: bool, dx: f64, dz: f64) -> bool {
    allied && dx * dx + dz * dz <= shipyard_radius().powi(2)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn shipyard_offer(
    best: u32,
    level: u32,
    team: i32,
    ship_team: i32,
    dx: f64,
    dz: f64,
) -> u32 {
    if shipyard_covers(team >= 0 && team == ship_team, dx, dz) {
        best.max(shipyard_rate(level))
    } else {
        best
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn shipyard_restore(hp: f64, limit: f64, rate: u32) -> f64 {
    if hp > 0. && hp < limit {
        (hp + f64::from(rate)).min(limit)
    } else {
        hp
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn coverage_matches_the_base_repair_offer() {
        for allied in [false, true] {
            for dx in [0., 3., 6., 6.00001, f64::NAN, f64::INFINITY] {
                for dz in [-4., 0., 6.] {
                    assert_eq!(
                        shipyard_covers(allied, dx, dz),
                        shipyard_offer(0, 0, 0, i32::from(!allied), dx, dz) > 0
                    );
                }
            }
        }
    }

    #[test]
    fn exact_boundary_team_and_overlap() {
        assert_eq!(shipyard_offer(0, 0, 0, 0, 0., 6.), 1);
        assert_eq!(shipyard_offer(2, 3, 1, 1, 6.00001, 0.), 2);
        assert_eq!(shipyard_offer(2, 3, 1, 1, 3., 4.), 9);
        assert_eq!(shipyard_offer(9, 2, 1, 1, 3., 4.), 9);
        assert_eq!(shipyard_offer(0, 3, -1, -1, 0., 0.), 0);
        assert_eq!(shipyard_offer(0, 3, 0, 1, 0., 0.), 0);
        assert_eq!(shipyard_restore(0., 100., 9), 0.);
        assert_eq!(shipyard_restore(98.5, 100., 9), 100.);
        assert_eq!(shipyard_restore(85.5, 100., 9), 94.5);
        assert!(shipyard_pulse(4294967300.));
        assert!(!shipyard_pulse(4294967296.));
    }
}
