//! First dock warship, shared by both profiles. The training record (457)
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

value!(raft_object, u32, 242);
value!(raft_epoch, u32, 2);
value!(raft_wood, u32, 125);
value!(raft_iron, u32, 125);
value!(raft_ticks, u32, 72_000 / 500);
value!(raft_hp, u32, 220);
value!(raft_attack, u32, 12);
value!(raft_range, f64, 3.);
value!(raft_sight, f64, 5.);
value!(raft_reload, u32, crate::ballistics::reload_ticks(3.));
// Hundredths of a metre per source second, as for the ferry.
value!(raft_speed, u32, 75);

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn raft_in_range(dx: f64, dz: f64) -> bool {
    dx * dx + dz * dz <= raft_range().powi(2)
}

/// The host supplies a live, hostile contact and the remaining reload timer.
/// 0 cancel, 1 pursue, 2 hold fire while reloading, 3 strike.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn raft_action(dx: f64, dz: f64, hostile: bool, cooldown: u32) -> u32 {
    if !hostile || !dx.is_finite() || !dz.is_finite() {
        0
    } else if !raft_in_range(dx, dz) {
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

#[cfg(test)]
mod tests {
    use super::*;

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
}
