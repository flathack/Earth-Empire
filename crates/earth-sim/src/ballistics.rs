//! Scenario revision 1. Catalogue object IDs, metres and 10 Hz ticks.
//! Shell velocity and falloff are provisional pending full-match measurements.
pub mod volley;

fn projectile(object: u32) -> bool {
    explosive(object)
        || matches!(
            object,
            726 | 729 | 733 | 513 | 141 | 107 | 602 | 603 | 101 | 248 | 174
        )
}
fn explosive(object: u32) -> bool {
    matches!(
        object,
        676 | 152 | 219 | 657 | 92 | 14 | 104 | 105 | 144 | 106 | 142 | 187 | 143
    )
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn weapon_range(range: f64) -> f64 {
    weapon_reach(range, 0.0)
}

/// Weapons measure to the edge of the target, not its centre.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn weapon_reach(range: f64, target_radius: f64) -> f64 {
    if !range.is_finite() || !target_radius.is_finite() || target_radius < 0.0 {
        return 0.0;
    }
    range.max(0.7) + target_radius
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn reload_ticks(interval: f64) -> u32 {
    (interval * 2.0).round().max(1.0) as u32
}

/// Zero means a direct hit. Even point-blank shells land on a later tick.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn flight_ticks(object: u32, distance: f64) -> u32 {
    if !projectile(object) || !distance.is_finite() || distance < 0.0 {
        return 0;
    }
    (distance / 2.0).ceil().max(1.0) as u32
}

/// The host supplies the unmodified catalogue range for the weapon class.
/// Upgrades affect approach distance separately through weapon_reach.
#[derive(Clone, Copy)]
pub struct Weapon {
    pub object: u32,
    pub range: f64,
    pub interval: f64,
}

#[derive(Debug, PartialEq)]
pub struct Strike {
    pub cooldown: u32,
    pub ranged: bool,
    pub flight: u32,
    pub remaining: f64,
}

/// Resolve a ready attack. A temporary morale zone may absorb a hit without
/// invalidating the order. The shell's actual damage is computed at impact.
pub fn strike(
    weapon: Option<Weapon>,
    distance: f64,
    allow_flight: bool,
    hp: f64,
    points: f64,
    can_hit_without_zone: bool,
) -> Option<Strike> {
    if !hp.is_finite()
        || hp <= 0.
        || !points.is_finite()
        || points < 0.
        || (points == 0. && !can_hit_without_zone)
    {
        return None;
    }
    let mut result = Strike {
        cooldown: 10,
        ranged: false,
        flight: 0,
        remaining: hp,
    };
    if let Some(w) = weapon {
        if !w.range.is_finite() || !w.interval.is_finite() || !distance.is_finite() || distance < 0.
        {
            return None;
        }
        result.cooldown = reload_ticks(w.interval);
        result.ranged = w.range > 1.5;
        if result.ranged && allow_flight {
            result.flight = flight_ticks(w.object, distance);
        }
    }
    if result.flight == 0 {
        result.remaining = (hp - points).max(0.);
    }
    Some(result)
}

#[cfg(target_arch = "wasm32")]
mod adapter {
    use super::*;
    use std::cell::Cell;
    thread_local! {
        static RESULT: Cell<[f64;4]>=const {Cell::new([0.;4])};
    }

    // Object zero denotes a worker or a legacy attack without a catalogue weapon.
    #[unsafe(no_mangle)]
    pub extern "C" fn land_strike(
        object: u32,
        range: f64,
        interval: f64,
        distance: f64,
        allow_flight: bool,
        hp: f64,
        points: f64,
        can_hit_without_zone: bool,
    ) -> *const f64 {
        let weapon = (object != 0).then_some(Weapon {
            object,
            range,
            interval,
        });
        let Some(s) = strike(
            weapon,
            distance,
            allow_flight,
            hp,
            points,
            can_hit_without_zone,
        ) else {
            return std::ptr::null();
        };
        RESULT.with(|out| {
            out.set([
                s.cooldown as f64,
                u8::from(s.ranged) as f64,
                s.flight as f64,
                s.remaining,
            ]);
            out.as_ptr().cast()
        })
    }
}

/// The queue uses safe JS integer ticks, including saves beyond u32::MAX.
/// Queue order is launch order, not necessarily arrival order.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u32)]
pub enum Flight {
    Discard,
    Pending,
    Impact,
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn shell_phase(now: f64, due: f64, resigned: bool) -> Flight {
    if resigned || !now.is_finite() || !due.is_finite() {
        Flight::Discard
    } else if due > now {
        Flight::Pending
    } else {
        Flight::Impact
    }
}

const SPLASH: f64 = 1.5;

/// Conservative square test. Preserve entity order and the existing exact
/// radial check, including Math.hypot rounding at the edge of a footprint.
/// Each row is [x, z, radius]. Negative radii exclude non-combat objects.
pub fn blast_candidates(rows: &[[f64; 3]], x: f64, z: f64) -> impl Iterator<Item = usize> + '_ {
    rows.iter()
        .enumerate()
        .filter_map(move |(i, &[tx, tz, r])| {
            let reach = r + SPLASH;
            (r >= 0.0 && (tx - x).abs() <= reach && (tz - z).abs() <= reach).then_some(i)
        })
}

#[cfg(target_arch = "wasm32")]
mod salvo {
    use super::*;
    use std::cell::RefCell;

    #[derive(Default)]
    struct Snapshot {
        rows: Vec<[f64; 3]>,
        indices: Vec<u32>,
    }
    thread_local! {
        static DATA: RefCell<Snapshot> = RefCell::default();
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn blast_buffer(count: usize) -> *mut f64 {
        DATA.with_borrow_mut(|data| {
            data.rows.resize(count, [0.; 3]);
            data.indices.resize(count + 1, 0);
            data.rows.as_mut_ptr().cast()
        })
    }

    // One header word followed by indices into the unchanged entity array.
    #[unsafe(no_mangle)]
    pub extern "C" fn blast_query(x: f64, z: f64) -> *const u32 {
        DATA.with_borrow_mut(|data| {
            let Snapshot { rows, indices } = data;
            if indices.is_empty() {
                return std::ptr::null();
            }
            let mut n = 0;
            for index in blast_candidates(rows, x, z) {
                n += 1;
                indices[n] = index as u32;
            }
            indices[0] = n as u32;
            indices.as_ptr()
        })
    }
}

/// Zero skips the damage calculation. The original victim can leave the
/// impact point, and new contacts can enter the blast while the shell flies.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn blast_divisor(
    object: u32,
    hostile: bool,
    primary: bool,
    distance: f64,
    radius: f64,
) -> u32 {
    if !hostile || !projectile(object) || distance < 0.0 || radius < 0.0 {
        return 0;
    }
    if primary && distance <= radius {
        1
    } else if explosive(object) && distance <= radius + SPLASH {
        2
    } else {
        0
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn after_blast(hp: u32, points: u32, divisor: u32) -> u32 {
    if divisor == 0 {
        return hp;
    }
    hp.saturating_sub(points.div_ceil(divisor))
}

/// Direct damage is committed after all land actors have had a turn.
/// A volley can never resurrect a target killed by a different weapon.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn volley_hp(hp: f64, damage: f64) -> f64 {
    if !damage.is_finite() || damage < 0. {
        return hp;
    }
    (hp - damage).max(0.)
}

/// The last opposing combatants can now fall together. Empty test maps
/// and battles with surviving contenders still use normal victory rules.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn volley_draw(alive: u32, fallen: u32) -> bool {
    alive == 0 && fallen.count_ones() >= 2
}

#[test]
fn volley_does_not_grant_an_extra_turn_or_resurrect() {
    assert_eq!(volley_hp(7.5, 4.), 3.5);
    assert_eq!(volley_hp(7.5, 8.), 0.);
    assert_eq!(volley_hp(0., 2.), 0.);
    assert_eq!(volley_hp(1., -2.), 1.);
    assert!(volley_draw(0, 0b1010));
    assert!(!volley_draw(1, 0b1010));
    assert!(!volley_draw(0, 0b1000));
    assert!(!volley_draw(0, 0));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ready_attacks_separate_flight_from_damage_and_preserve_fractional_hp() {
        let gun = Weapon {
            object: 152,
            range: 10.,
            interval: 8.,
        };
        let fire = |weapon, flight| strike(weapon, 9., flight, 45.25, 45., true).unwrap();
        assert_eq!(
            fire(Some(gun), true),
            Strike {
                cooldown: 16,
                ranged: true,
                flight: 5,
                remaining: 45.25
            }
        );
        for (weapon, flight) in [(gun, false), (Weapon { object: 20, ..gun }, true)] {
            assert_eq!(
                fire(Some(weapon), flight),
                Strike {
                    cooldown: 16,
                    ranged: true,
                    flight: 0,
                    remaining: 0.25
                }
            );
        }
        assert!(!fire(Some(Weapon { range: 1.5, ..gun }), true).ranged);
        assert_eq!(
            fire(None, true),
            Strike {
                cooldown: 10,
                ranged: false,
                flight: 0,
                remaining: 0.25
            }
        );
        assert_eq!(strike(None, 0., false, 1., 5., true).unwrap().remaining, 0.);
        assert_eq!(strike(None, 0., false, 1., 0., true).unwrap().remaining, 1.);
        assert!(strike(None, 0., false, 1., 0., false).is_none());
        assert!(strike(Some(gun), f64::NAN, true, 1., 1., true).is_none());
    }

    #[test]
    fn reach_includes_the_target_once() {
        for range in [4.0, 5.0] {
            assert_eq!(weapon_reach(range, 0.35), range + 0.35);
            assert_eq!(weapon_reach(range, 1.65), range + 1.65);
        }
        assert_eq!(weapon_reach(0.0, 1.0), 1.7);
        assert_eq!(weapon_reach(f64::INFINITY, 0.35), 0.0);
        assert_eq!(weapon_reach(4.0, -0.5), 0.0);
    }

    #[test]
    fn resignation_precedes_arrival_even_for_long_running_matches() {
        let now = 4294967295.;
        assert_eq!(shell_phase(now, now + 1., false), Flight::Pending);
        for due in [now - 1., now, now + 1.] {
            assert_eq!(shell_phase(now, due, true), Flight::Discard);
        }
        assert_eq!(shell_phase(now + 1., now + 1., false), Flight::Impact);
        assert_eq!(shell_phase(now, f64::NAN, false), Flight::Discard);
    }

    #[test]
    fn square_filter_keeps_boundary_contacts_and_exact_test_rejects_corners() {
        let rows = [
            [5.5, 0., 4.],
            [0., 0., -1.],
            [0., -2.2, 0.7],
            [1.85, 1.85, 0.35],
            [0., 1.85001, 0.35],
        ];
        let candidates: Vec<_> = blast_candidates(&rows, 0., 0.).collect();
        assert_eq!(candidates, [0, 2, 3]);
        let hits: Vec<_> = candidates
            .into_iter()
            .filter(|&i| {
                let [x, z, r] = rows[i];
                blast_divisor(152, true, false, x.hypot(z), r) != 0
            })
            .collect();
        assert_eq!(hits, [0, 2]);
    }

    #[test]
    fn mounted_throw_is_single_target_and_muskets_hit_immediately() {
        // Persian Cavalry launches spear 162. Like other projectiles it uses
        // the scenario flight scale until measured in a reference match.
        assert_eq!(flight_ticks(513, 5.), 3);
        assert_eq!(blast_divisor(513, true, true, 0.3, 0.35), 1);
        assert_eq!(blast_divisor(513, true, true, 0.4, 0.35), 0);
        assert_eq!(blast_divisor(513, true, false, 0., 0.35), 0);
        for id in [311, 2] {
            assert_eq!(flight_ticks(id, 5.), 0);
            assert_eq!(blast_divisor(id, true, true, 0., 0.35), 0);
        }
    }

    #[test]
    fn gun_projectiles_distinguish_direct_hits_shells_and_splash() {
        for object in [91, 18] {
            assert_eq!(flight_ticks(object, 6.), 0);
        }
        for object in [141, 107, 602, 603, 101, 248, 174, 106, 142, 187, 143] {
            assert_eq!(flight_ticks(object, 6.), 3);
            assert_eq!(blast_divisor(object, true, true, 0., 0.4), 1);
            assert_eq!(blast_divisor(object, false, true, 0., 0.4), 0);
            let area = matches!(object, 106 | 142 | 187 | 143);
            assert_eq!(
                blast_divisor(object, true, false, 1., 0.4),
                if area { 2 } else { 0 }
            );
        }
    }

    #[test]
    fn launch_and_reload_are_independent() {
        for object in [676, 152, 219, 657, 92, 14, 104, 105, 144] {
            assert_eq!(flight_ticks(object, 0.0), 1);
            assert_eq!(flight_ticks(object, 10.0), 5);
            assert_eq!(flight_ticks(object, 10.01), 6);
        }
        assert_eq!(flight_ticks(19, 7.0), 0);
        assert_eq!(weapon_range(0.0), 0.7);
        assert_eq!(reload_ticks(8.0), 16);
        assert_eq!(reload_ticks(4.0), 8);
    }

    #[test]
    fn impact_respects_the_current_footprint_and_alliances() {
        assert_eq!(blast_divisor(152, true, true, 0.35, 0.35), 1);
        assert_eq!(blast_divisor(152, true, true, 0.36, 0.35), 2);
        assert_eq!(blast_divisor(152, true, false, 1.85, 0.35), 2);
        assert_eq!(blast_divisor(152, true, false, 1.86, 0.35), 0);
        assert_eq!(blast_divisor(152, false, true, 0.0, 0.35), 0);
        assert_eq!(after_blast(15, 15, 2), 7);
        assert_eq!(after_blast(15, 0, 1), 15);
        assert_eq!(after_blast(8, 15, 1), 0);
    }
}
