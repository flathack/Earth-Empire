//! Frigate line, shared by both profiles. The training record (457)
//! and the combat object (242) use separate namespaces. As for fishing,
//! a simulation step corresponds to 500 ms of source table time.

macro_rules! value {
    ($name:ident, $ty:ty, $v:expr) => {
        #[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
        pub extern "C" fn $name() -> $ty {
            $v
        }
    };
}

// Production costs and time are the same for every hull.
value!(raft_wood, u32, 125);
value!(raft_iron, u32, 125);
value!(raft_ticks, u32, 72_000 / 500);

struct Frigate {
    epoch: u32,
    object: u32,
    hp: u32,
    attack: u32,
    range: u32,
    sight: u32,
    speed: u32,
    cost: u32,
    armour: [u32; 4],
}

// Ordered by the type-change chain, not by technology or object number.
// Speed is in hundredths of a metre per source second. Cost is paid
// independently in wood and iron. Zero is the original war raft.
#[rustfmt::skip]
const LINE: [Frigate; 11] = {
    const fn hull([epoch, object, hp, attack, range, sight, speed, cost]: [u32; 8], armour: [u32; 4]) -> Frigate {
        Frigate { epoch, object, hp, attack, range, sight, speed, cost, armour }
    }
    [
        hull([ 2, 242,  220,  12, 3,  5, 75,  0], [ 4,  4,  0,  0]),
        hull([ 3, 253,  240,  15, 5,  8, 75, 20], [ 6,  6,  0,  0]),
        hull([ 4, 252,  310,  18, 5,  8, 80, 25], [ 7,  7,  0,  0]),
        hull([ 5, 324,  400,  21, 6,  9, 80, 35], [ 8,  8,  0,  0]),
        hull([ 6, 255,  540,  25, 7, 10, 80, 40], [10, 10, 10,  0]),
        hull([ 7, 205,  625,  33, 7,  9, 85, 45], [15, 15, 18,  0]),
        hull([ 8, 249,  750,  38, 7,  9, 85, 55], [18, 18, 20,  0]),
        hull([ 9, 258, 1060,  51, 8, 10, 85, 60], [20, 20, 22,  0]),
        hull([10, 193, 1350,  55, 8, 11, 85, 65], [20, 20, 25,  0]),
        hull([11, 246, 1600,  68, 8, 10, 85, 75], [20, 20, 30, 20]),
        hull([13, 234, 2100, 100, 8, 11, 85, 85], [20, 20, 30, 30]),
    ]
};

value!(frigate_count, u32, LINE.len() as u32);

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn frigate_upgrade(epoch: u32, expansion: bool, level: u32) -> u32 {
    if level >= frigate_count() - 1
        || epoch > 14 + u32::from(expansion)
        || epoch < frigate_epoch(level + 1)
    {
        return 0;
    }
    level + 1
}

macro_rules! stat {
    ($name:ident, $ty:ty, $h:ident, $v:expr) => {
        #[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
        pub extern "C" fn $name(level: u32) -> $ty {
            LINE.get(level as usize)
                .map_or_else(Default::default, |$h| $v)
        }
    };
}

stat!(frigate_object, u32, h, h.object);
stat!(frigate_epoch, u32, h, h.epoch);
stat!(frigate_hp, u32, h, h.hp);
stat!(frigate_attack, u32, h, h.attack);
stat!(frigate_range, f64, h, f64::from(h.range));
stat!(frigate_sight, f64, h, f64::from(h.sight));
stat!(frigate_speed, u32, h, h.speed);
stat!(
    frigate_reload,
    u32,
    h,
    crate::ballistics::reload_ticks(if h.epoch == 2 { 3. } else { 2. })
);
stat!(frigate_cost, u32, h, h.cost);
stat!(
    frigate_ticks,
    u32,
    h,
    if h.cost == 0 { 0 } else { 90_000 / 500 }
);
stat!(frigate_weapon, u32, _h, 5);
stat!(frigate_class, u32, _h, 1);
stat!(frigate_family, u32, _h, 9);

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn frigate_armour(level: u32, weapon: u32) -> u32 {
    LINE.get(level as usize)
        .and_then(|h| h.armour.get(weapon.wrapping_sub(1) as usize))
        .copied()
        .unwrap_or_default()
}

// Keep the original WASM entry points for revision 1.
value!(raft_object, u32, frigate_object(0));
value!(raft_epoch, u32, frigate_epoch(0));
value!(raft_hp, u32, frigate_hp(0));
value!(raft_attack, u32, frigate_attack(0));
value!(raft_range, f64, frigate_range(0));
value!(raft_sight, f64, frigate_sight(0));
value!(raft_speed, u32, frigate_speed(0));
value!(raft_reload, u32, frigate_reload(0));

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn raft_in_range(dx: f64, dz: f64) -> bool {
    dx * dx + dz * dz <= raft_range().powi(2)
}

/// The host supplies a live, hostile contact and the remaining reload timer.
/// 0 cancel, 1 pursue, 2 hold fire while reloading, 3 strike.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn raft_action(dx: f64, dz: f64, hostile: bool, cooldown: u32) -> u32 {
    frigate_action(0, dx, dz, hostile, cooldown)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn frigate_action(
    level: u32,
    dx: f64,
    dz: f64,
    hostile: bool,
    cooldown: u32,
) -> u32 {
    frigate_civ_action(level, dx, dz, hostile, cooldown, 0)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn frigate_civ_action(
    level: u32,
    dx: f64,
    dz: f64,
    hostile: bool,
    cooldown: u32,
    third: u32,
) -> u32 {
    let range = crate::civilization::civ_frigate(third, 4, frigate_range(level) as u32);
    if !hostile || range == 0. || !dx.is_finite() || !dz.is_finite() {
        0
    } else if dx * dx + dz * dz > range.powi(2) {
        1
    } else if cooldown > 0 {
        2
    } else {
        3
    }
}

// Both the raft and fishing boat receive 100% missile damage against
// family 9, with no missile armour. Only used for naval primary hits.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn raft_remaining(hp: f64) -> f64 {
    (hp - f64::from(raft_attack())).max(0.)
}

/// Primary naval hit. A civilian boat uses the common fishing/transport
/// combat profile (108), regardless of the passenger or fishing upgrade.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn naval_remaining(
    revision: u32,
    level: u32,
    third: u32,
    armed: bool,
    target_level: u32,
    hp: f64,
) -> f64 {
    use crate::damage::{Hit, Rounding, damage_percent};
    if revision == 1 {
        return raft_remaining(hp);
    }
    if revision != 2 || level >= frigate_count() || (armed && target_level >= frigate_count()) {
        return hp;
    }
    let weapon = frigate_weapon(level);
    let (object, family, target_weapon, armor) = if armed {
        (
            frigate_object(target_level),
            frigate_family(target_level),
            frigate_weapon(target_level),
            frigate_armour(target_level, weapon),
        )
    } else {
        (108, 9, 5, 0)
    };
    let hit = Hit {
        attack: crate::civilization::civ_frigate(third, 3, frigate_attack(level)),
        armor: armor.into(),
        weapon: weapon as u8,
        target_weapon: target_weapon as u8,
        family_percent: damage_percent(frigate_class(level), family, object, false, false),
        morale: 0.,
        morale_limit: 10.,
        rounding: Rounding::Nearest,
        height_probe: None,
        status_probe: false,
        computer_percent: 100,
    };
    (hp - hit.damage()).max(0.)
}

/// Render tiers for deck equipment and sailors. A two metre exit margin
/// prevents rapid toggling while a hull pitches near the threshold.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn frigate_detail(distance: f64, lite: bool, previous: u32) -> u32 {
    if lite || !distance.is_finite() || distance < 0. {
        return 0;
    }
    let crew = if previous == 2 { 20. } else { 18. };
    let fittings = if matches!(previous, 1 | 2) { 34. } else { 32. };
    u32::from(distance <= fittings) + u32::from(distance <= crew)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn primary_hit_respects_revision_and_hull() {
        assert_eq!(naval_remaining(1, 0, 1 << 11, true, 0, 100.), 88.);
        assert_eq!(naval_remaining(2, 1, 0, false, 0, 100.), 85.);
        assert!(naval_remaining(2, 1, 1 << 11, true, 0, 100.) < 85.);
        assert_eq!(naval_remaining(2, 10, 0, true, 0, 50.), 0.);
        assert_eq!(naval_remaining(2, 0, 0, true, 11, 100.), 100.);
    }

    #[test]
    fn deck_details_fade_in_two_stages_with_an_exit_margin() {
        let mut tier = 0;
        for (distance, expected) in [
            (34., 0),
            (32., 1),
            (18., 2),
            (20., 2),
            (20.1, 1),
            (34., 1),
            (34.1, 0),
            (5., 2),
        ] {
            tier = frigate_detail(distance, false, tier);
            assert_eq!(tier, expected);
        }
        assert_eq!(frigate_detail(1., true, 2), 0);
        for d in [f64::NAN, f64::INFINITY, -1.] {
            assert_eq!(frigate_detail(d, false, 2), 0);
        }
    }

    #[test]
    fn upgrades_follow_each_hull_without_a_twelfth_age_step() {
        assert_eq!(frigate_count(), 11);
        for level in 0..10 {
            let epoch = frigate_epoch(level + 1);
            assert_eq!(frigate_upgrade(epoch - 1, false, level), 0);
            assert_eq!(frigate_upgrade(epoch, false, level), level + 1);
            assert_eq!(frigate_upgrade(15, false, level), 0);
            assert_eq!(frigate_upgrade(15, true, level), level + 1);
        }
        assert_eq!(frigate_upgrade(12, true, 9), 0);
        assert_eq!(frigate_upgrade(15, true, 10), 0);
        assert_eq!(frigate_upgrade(14, false, u32::MAX), 0);
    }

    #[test]
    fn level_order_and_range_boundaries() {
        for level in 0..11 {
            let r = frigate_range(level);
            assert_eq!(frigate_action(level, r, 0., true, 0), 3);
            assert_eq!(frigate_action(level, r.next_up(), 0., true, 0), 1);
            assert_eq!(frigate_action(level, 0., r, true, 6), 2);
            assert_eq!(frigate_action(level, 0., r, false, 0), 0);
            assert_eq!(frigate_armour(level, 0), 0);
            assert_eq!(frigate_armour(level, 5), 0);
            if level > 0 {
                assert!(frigate_hp(level) > frigate_hp(level - 1));
                assert_eq!(frigate_reload(level), 4);
                assert_eq!(frigate_ticks(level), 180);
            }
        }
        assert_eq!(frigate_ticks(0), 0);
        assert_eq!(frigate_epoch(10), 13);
        assert_eq!(frigate_armour(10, 4), 30);
        assert_eq!(frigate_sight(4), 10.);
        assert_eq!(frigate_sight(5), 9.);
        for bad in [11, u32::MAX] {
            assert_eq!(frigate_epoch(bad), 0);
            assert_eq!(frigate_cost(bad), 0);
            assert_eq!(frigate_armour(bad, 1), 0);
            assert_eq!(frigate_action(bad, 0., 0., true, 0), 0);
        }
    }

    #[test]
    fn only_a_ready_raft_may_strike_a_live_enemy_in_range() {
        assert_eq!(raft_action(0., 0., false, 0), 0);
        assert_eq!(raft_action(1., f64::NAN, true, 0), 0);
        assert_eq!(raft_action(4., 0., true, 5), 1);
        assert_eq!(raft_action(4., 0., true, 0), 1);
        assert_eq!(raft_action(3., 0., true, 1), 2);
        assert_eq!(raft_action(3., 0., true, 0), 3);
        assert_eq!(raft_remaining(120.), 108.);
        assert_eq!(raft_remaining(220.), 208.);
        assert_eq!(raft_remaining(12.), 0.);
        assert_eq!(raft_remaining(5.), 0.);
    }

    #[test]
    fn raft_uses_the_dock_and_weapon_clocks() {
        assert_eq!((raft_epoch(), raft_wood(), raft_iron()), (2, 125, 125));
        assert_eq!((raft_ticks(), raft_reload()), (144, 6));
        assert_eq!((raft_hp(), raft_attack(), raft_speed()), (220, 12, 75));
    }

    #[test]
    fn naval_range_includes_the_rim_and_excludes_invalid_positions() {
        assert!(raft_in_range(-3., 0.));
        assert!(raft_in_range(2., -2.));
        assert!(!raft_in_range(2.2, 2.2));
        assert!(!raft_in_range(0., 3_f64.next_up()));
        assert!(!raft_in_range(f64::NAN, 1.));
        assert!(!raft_in_range(0., f64::INFINITY));
    }

    #[test]
    fn range_bonus_preserves_fractional_boundary_on_every_hull() {
        for level in 0..frigate_count() {
            let reach = frigate_range(level) * 120. / 100.;
            assert_eq!(frigate_civ_action(level, reach, 0., true, 0, 1 << 12), 3);
            assert_eq!(frigate_civ_action(level, reach, 0., true, 1, 1 << 12), 2);
            assert_eq!(
                frigate_civ_action(level, reach + 0.001, 0., true, 0, 1 << 12),
                1
            );
            assert_eq!(frigate_action(level, reach, 0., true, 0), 1);
        }
    }
}
