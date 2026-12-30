//! Client-only acoustic policy. Project offsets onto the camera right axis.
//! The caller supplies only current contacts, never a hidden world snapshot.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn sound_pan(dx: f64, dz: f64, yaw: f64, zoom: f64) -> f64 {
    if ![dx, dz, yaw, zoom].into_iter().all(f64::is_finite) {
        return 0.;
    }
    ((dx * yaw.cos() - dz * yaw.sin()) / (zoom * 0.55).max(5.)).clamp(-1., 1.)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn sound_gain(dx: f64, dz: f64, zoom: f64) -> f64 {
    if ![dx, dz, zoom].into_iter().all(f64::is_finite) || zoom <= 0. {
        return 0.;
    }
    let radius = (zoom * 1.25).clamp(20., 70.);
    let fade = (1. - (dx * dx + dz * dz) / (radius * radius)).max(0.);
    fade * fade / (1. + zoom / 42.)
}

/// Reserve two sources for the continuous music and ambience buses.
/// Admit higher-priority events even when the transient pool is full.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn sound_slots() -> u32 {
    6
}

/// Movement sound class:
/// 0 = none, 1 = oar, 2 = transport, 3 = warship, 4 = siege, 5 = hooves, 6 = elephant, 7 = submarine.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn sound_move_kind(
    boat: bool,
    transport: bool,
    war_raft: bool,
    unit_object: u32,
    hunter: bool,
) -> u32 {
    if boat && hunter {
        return 7;
    }
    if boat {
        return if transport {
            2
        } else if war_raft {
            3
        } else {
            1
        };
    }
    if unit_object != 63 && crate::siege::siege_hp(unit_object) > 0 {
        return 4;
    }
    if matches!(unit_object, 13 | 277) {
        return 6;
    }
    if matches!(unit_object, 11 | 12)
        || (unit_object != 64 && crate::stable::stable_field(unit_object, 5) > 0.)
    {
        return 5;
    }
    0
}

/// Periodic movement cadence in simulation ticks (10 Hz). Zero disables movement audio.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn sound_move_cadence(kind: u32) -> u32 {
    match kind {
        1..=7 => 9,
        8 => 10, // fighter flyby
        _ => 0,
    }
}

/// Combat sound class for a confirmed visible shot:
/// 1 = strike, 2 = cannon, 3 = ram, 4 = torpedo.
/// Galleons (level 5, epoch VII) and newer frigates fire broadside ordnance;
/// earlier war rafts and galleys keep strike. Persian cavalry (513) throws a
/// spear with flight ticks and also keeps strike.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn sound_shot_kind(
    war_raft: bool,
    frigate_level: u32,
    unit_object: u32,
    has_flight: bool,
    hunter: bool,
) -> u32 {
    if hunter {
        return 4;
    }
    if matches!(unit_object, 102 | 287) {
        return 3;
    }
    if (war_raft && frigate_level >= 5)
        || crate::gunnery::gun_class(unit_object) > 0
        || (has_flight && !matches!(unit_object, 10 | 15 | 17 | 513))
    {
        return 2;
    }
    1
}

/// Periodic rumble cadence (in 10 Hz ticks) for visible prophet disasters:
/// 1 = firestorm, 2 = earthquake, 3 = hurricane, 4 = volcano, 5 = malaria, 6 = plague.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn sound_disaster_cadence(kind: u32) -> u32 {
    match kind {
        1..=6 => 12,
        _ => 0,
    }
}

/// Private player milestone transition between consecutive ticks:
/// 0 = none, 1 = research/upgrade completed, 2 = epoch advanced.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn sound_player_milestone(
    old_epoch: u32,
    new_epoch: u32,
    old_tech: u32,
    new_tech: u32,
    old_upgrades: u32,
    new_upgrades: u32,
) -> u32 {
    if old_epoch > 0 && new_epoch > old_epoch {
        return 2;
    }
    if new_tech > old_tech || new_upgrades > old_upgrades {
        return 1;
    }
    0
}

/// Canonical priority tier for sound event categories (1 = lowest, 5 = highest).
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn sound_event_priority(category: u32) -> u32 {
    match category {
        1..=5 => category,
        _ => 0,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn panning_follows_camera_rotation_and_distance() {
        assert_eq!(sound_pan(20., 0., 0., 20.), 1.);
        assert_eq!(sound_pan(20., 0., std::f64::consts::PI, 20.), -1.);
        assert_eq!(sound_pan(0., 20., std::f64::consts::FRAC_PI_2, 20.), -1.);
        assert!(sound_gain(0., 0., 10.) > sound_gain(0., 0., 50.));
        assert!(sound_gain(0., 0., 50.) > sound_gain(20., 0., 50.));
        assert_eq!(sound_gain(70., 0., 100.), 0.);
        assert_eq!(sound_gain(f64::NAN, 0., 30.), 0.);
        assert_eq!(sound_pan(f64::INFINITY, 0., 0., 15.), 0.);
    }

    #[test]
    fn vehicle_and_mount_movement_classes_match_catalogues() {
        assert_eq!(sound_move_kind(true, false, false, 0, false), 1);
        assert_eq!(sound_move_kind(true, true, false, 0, false), 2);
        assert_eq!(sound_move_kind(true, false, true, 0, false), 3);
        for siege in [
            102, 287, 104, 105, 14, 144, 103, 308, 141, 107, 602, 603, 106, 142, 187, 143, 101, 91,
            18, 248, 174,
        ] {
            assert_eq!(sound_move_kind(false, false, false, siege, false), 4);
        }
        for horse in [11, 12, 136, 137, 138, 139, 236, 312, 513, 311, 2] {
            assert_eq!(sound_move_kind(false, false, false, horse, false), 5);
        }
        for elephant in [13, 277] {
            assert_eq!(sound_move_kind(false, false, false, elephant, false), 6);
        }
        // Workshops, stables and foot soldiers stay silent while moving.
        for silent in [0, 10, 19, 63, 64, 207] {
            assert_eq!(sound_move_kind(false, false, false, silent, false), 0);
        }
        assert_eq!(sound_move_kind(true, false, false, 0, true), 7);
        assert_eq!(sound_shot_kind(false, 0, 0, false, true), 4);
        for kind in 1..=7 {
            assert_eq!(sound_move_cadence(kind), 9);
        }
        assert_eq!(sound_move_cadence(0), 0);
        assert_eq!(sound_move_cadence(8), 10);
        assert_eq!(sound_move_cadence(9), 0);
    }

    #[test]
    fn shot_classes_separate_rams_ordnance_broadside_and_spears() {
        for ram in [102, 287] {
            assert_eq!(sound_shot_kind(false, 0, ram, false, false), 3);
        }
        for level in 0..5 {
            assert_eq!(sound_shot_kind(true, level, 0, false, false), 1);
        }
        for level in 5..=10 {
            assert_eq!(sound_shot_kind(true, level, 0, false, false), 2);
        }
        for gun in [
            91, 18, 141, 107, 602, 603, 106, 142, 187, 143, 101, 248, 174,
        ] {
            assert_eq!(sound_shot_kind(false, 0, gun, false, false), 2);
        }
        assert_eq!(sound_shot_kind(false, 0, 513, true, false), 1);
        assert_eq!(sound_shot_kind(false, 0, 0, true, false), 2);
        assert_eq!(sound_shot_kind(false, 0, 10, false, false), 1);
        for bow in [10, 15, 17] {
            assert_eq!(sound_shot_kind(false, 0, bow, true, false), 1);
        }
    }

    #[test]
    fn disaster_cadence_and_player_milestones_are_bounded() {
        for kind in 1..=6 {
            assert_eq!(sound_disaster_cadence(kind), 12);
        }
        assert_eq!(sound_disaster_cadence(0), 0);
        assert_eq!(sound_disaster_cadence(7), 0);
        assert_eq!(sound_player_milestone(3, 4, 0, 1, 0, 1), 2);
        assert_eq!(sound_player_milestone(0, 3, 0, 0, 0, 0), 0);
        assert_eq!(sound_player_milestone(4, 3, 2, 1, 2, 1), 0);
        assert_eq!(sound_player_milestone(3, 3, 1, 2, 0, 0), 1);
        assert_eq!(sound_player_milestone(3, 3, 1, 1, 0, 1), 1);
        assert_eq!(sound_player_milestone(3, 3, 1, 1, 1, 1), 0);
        for tier in 1..=5 {
            assert_eq!(sound_event_priority(tier), tier);
        }
        assert_eq!(sound_event_priority(0), 0);
        assert_eq!(sound_event_priority(6), 0);
    }
}
