use earth_sim::victory::{Countdown, Effect, Hold, Wonder, Wonders, conquest, hostile_sides};
use std::num::NonZeroU32;

#[test]
fn conquest_matches_all_small_lobbies_and_eight_seat_masks() {
    for count in 2u32..=4 {
        for layout in 0..count.pow(count) {
            let teams = (0..count).fold(0, |word, i| {
                word | ((layout / count.pow(i) % count) << (4 * i))
            });
            for alive in 0..1 << count {
                let seats: Vec<_> = (0..count).filter(|i| alive & (1 << i) != 0).collect();
                let team = |i| layout / count.pow(i) % count;
                let expected = seats
                    .first()
                    .filter(|&&a| seats.iter().all(|&b| team(a) == team(b)));
                assert_eq!(
                    conquest(count, teams, alive),
                    expected.map_or(-1, |&a| a as i32)
                );
            }
        }
    }
    for alive in 1u32..=255 {
        assert_eq!(
            conquest(8, 0x77777777, alive),
            alive.trailing_zeros() as i32
        );
        assert_eq!(conquest(8, 0x76543210, alive) >= 0, alive.count_ones() == 1);
    }
    assert_eq!(conquest(1, 0, 1), -1);
    assert_eq!(conquest(2, 0, 4), -1);
    assert!(!hostile_sides(u32::MAX, 0));
    assert!(!hostile_sides(7, 7));
    assert!(hostile_sides(7, 0));
}

#[test]
fn foundations_reserve_slots_and_completed_effects_do_not_stack() {
    use Effect::*;
    use Wonder::*;
    for (kind, effect) in [
        (Babel, GroupConversion),
        (Ishtar, StrongerFortifications),
        (Zeus, Regeneration),
        (Alexandria, RevealBuildings),
        (Pharos, RevealWater),
        (Colosseum, PopulationShift),
    ] {
        let mut sites = Wonders::default();
        assert!(!sites.can_start(kind, 2, 1, 1));
        assert!(sites.can_start(kind, 3, 1, 1));
        assert!(!sites.can_start(kind, 3, 4, 1));
        sites.include(kind, false);
        assert!(!sites.can_start(kind, 4, 4, 1));
        assert!(sites.can_start(kind, 4, 4, 2));
        assert!(!sites.active(effect));
        sites.include(kind, true);
        assert!(sites.active(effect));
        assert!(!sites.can_start(kind, 4, 4, 2));
        // Recreate the surviving inventory after each demolition.
        for copies in [2, 1, 0] {
            let mut next = Wonders::default();
            for _ in 0..copies {
                next.include(kind, true)
            }
            assert_eq!(next.active(effect), copies != 0);
        }
    }
}

// Measured in simulation ticks, not asserted as Gold Edition values.
fn hold() -> Option<Hold> {
    Some(Hold {
        required: NonZeroU32::new(2).unwrap(),
        ticks: NonZeroU32::new(3).unwrap(),
    })
}

#[test]
fn team_loses_one_wonder_on_the_last_tick_and_rebuilds() {
    let teams = 0x010;
    let mut sites = [Wonders::default(), Wonders::default(), Wonders::default()];
    sites[0].include(Wonder::Zeus, true);
    sites[2].include(Wonder::Babel, true);
    let mut clock = Countdown::default();
    let mut trace = Vec::new();
    for tick in 1..=6 {
        if tick == 3 {
            sites[2] = Wonders::default();
            sites[2].include(Wonder::Babel, false);
        }
        if tick == 4 {
            sites[2] = Wonders::default();
            sites[2].include(Wonder::Babel, true);
        }
        let winner = clock.resolve(teams, 7, &sites, hold());
        trace.push(clock.elapsed[0]);
        assert_eq!(winner, (tick == 6).then_some(0));
    }
    assert_eq!(trace, [1, 2, 0, 1, 2, 3]);
}

#[test]
fn disabled_countdown_keeps_effects_and_conquest_precedes_simultaneous_expiry() {
    let mut sites = [Wonders::default(), Wonders::default(), Wonders::default()];
    for inventory in &mut sites {
        inventory.include(Wonder::Colosseum, true);
        inventory.include(Wonder::Colosseum, true);
    }
    let mut clock = Countdown::default();
    for _ in 0..2 {
        assert_eq!(clock.resolve(0x210, 7, &sites, hold()), None);
    }
    let mut tie = clock.clone();
    assert_eq!(tie.resolve(0x210, 7, &sites, hold()), Some(0));
    let mut conquest = clock.clone();
    assert_eq!(conquest.resolve(0x210, 4, &sites, hold()), Some(2));
    assert_eq!(clock.resolve(0x210, 7, &sites, None), None);
    assert_eq!(clock, Countdown::default());
    assert!(sites[0].active(Effect::PopulationShift));
    for _ in 0..2 {
        assert_eq!(clock.resolve(0x210, 7, &sites, hold()), None);
    }
    assert_eq!(clock.resolve(0x210, 6, &sites, hold()), Some(1));
}
