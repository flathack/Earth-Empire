//! Conquest, wonders, their powers and the clock on the globe (#621).
use earth_sim::{
    globe::system::{
        Command, CommandError, EntityKind, EntityOrder, Setup, System, VictoryState, WONDERS,
        WonderRule,
    },
    terrain::arena_radius,
    wonder_effects::{wonder_pharos_radius, wonder_population},
};

fn game(epoch: u8, rule: Option<WonderRule>) -> System {
    System::standard(42, 2, 0, epoch)
        .and_then(|s| s.with_shared_sites(true))
        .and_then(|s| s.with_infantry(true))
        .and_then(|s| s.with_arsenal(true))
        .and_then(|s| {
            s.with_setup(Some(Setup {
                deathmatch: true,
                extra_groves: false,
                speed: 1.,
            }))
        })
        .and_then(|s| s.with_world_limit(200))
        .map(System::continuous_harvest)
        .and_then(|s| s.with_economy(true))
        .and_then(|s| s.with_medicine(true))
        .and_then(|s| s.with_workshop(true))
        .and_then(|s| s.with_wonders(rule))
        .unwrap()
}

const OFF: Option<WonderRule> = Some(WonderRule {
    required: 0,
    seconds: 0,
});
const ONE: Option<WonderRule> = Some(WonderRule {
    required: 1,
    seconds: 60,
});

fn own(game: &System, seat: u8, kind: EntityKind) -> u32 {
    game.entities()
        .iter()
        .find(|e| e.owner == Some(seat) && e.kind == kind)
        .unwrap()
        .id
}

/// Found a site somewhere around the town.
fn found(game: &mut System, kind: EntityKind) -> Result<(), CommandError> {
    let body = game.body(0).unwrap();
    let builder_id = own(game, 0, EntityKind::Villager);
    let town = game.entity(own(game, 0, EntityKind::TownCentre)).unwrap();
    let pose = town.pose(body).unwrap();
    let mut last = Err(CommandError::BlockedSite);
    for i in 0..160 {
        let site = pose
            .turn(f64::from(i % 16) * std::f64::consts::TAU / 16.)
            .and_then(|p| p.advance(20. + f64::from(i / 16) * 4.))
            .unwrap();
        last = game.command(
            0,
            Command::FoundBuilding {
                builder_id,
                kind,
                body_id: 0,
                target_up: site.up(),
                target_forward: site.forward(),
            },
        );
        if !matches!(
            last,
            Err(CommandError::BlockedSite | CommandError::NotDryLand)
        ) {
            break;
        }
    }
    last
}

/// Replace a building by another kind, as if it had been built long ago.
fn convert(game: &System, seat: u8, from: EntityKind, kind: EntityKind) -> System {
    let id = own(game, seat, from);
    let mut state = game.snapshot();
    let e = state.entities.iter_mut().find(|e| e.id == id).unwrap();
    e.kind = kind;
    e.hp = kind.max_hp();
    e.max_hp = kind.max_hp();
    System::restore(state).unwrap()
}

fn advanced(epoch: u8, rule: Option<WonderRule>) -> System {
    let mut state = game(epoch, rule).snapshot();
    state.players[0].epoch += 1;
    System::restore(state).unwrap()
}

#[test]
fn wonders_wait_for_the_second_age_and_use_the_shared_price() {
    let mut early = game(6, OFF);
    assert_eq!(early.wonder_age(0), Some(7));
    assert_eq!(
        found(&mut early, EntityKind::Babel),
        Err(CommandError::AgeUnavailable)
    );
    assert_eq!(game(1, OFF).wonder_age(0), Some(3));
    assert_eq!(game(14, OFF).wonder_age(0), Some(14));
    assert_eq!(game(15, OFF).wonder_age(0), Some(15));
    assert_eq!(game(6, None).wonder_age(0), None);
    let mut old = advanced(6, None);
    assert_eq!(
        found(&mut old, EntityKind::Babel),
        Err(CommandError::InvalidTarget)
    );

    for kind in WONDERS {
        let mut game = advanced(6, OFF);
        let before = game.players()[0].stock;
        found(&mut game, kind).unwrap();
        let after = game.players()[0].stock;
        assert_eq!(before.wood - after.wood, 500);
        assert_eq!(before.stone - after.stone, 500);
        assert_eq!(before.gold - after.gold + before.iron - after.iron, 500);
        assert_eq!(kind.footprint(), arena_radius());
        assert_eq!((kind.build_ticks(), kind.max_hp()), (1800, 3500));
    }
}

#[test]
fn a_single_villager_finishes_a_wonder() {
    let mut game = advanced(6, ONE);
    found(&mut game, EntityKind::Zeus).unwrap();
    let mut done = None;
    for tick in 0..2200 {
        game.step();
        if game.entities().iter().any(|e| e.kind == EntityKind::Zeus) {
            done = Some(tick);
            break;
        }
    }
    assert!(done.unwrap() >= 1799, "{done:?}");
    assert_eq!(game.countdowns().len(), 1);
}

#[test]
fn farms_and_houses_do_not_keep_a_side_alive() {
    for (rule, expected) in [
        (None, VictoryState::Ongoing),
        (OFF, VictoryState::TeamWon(0)),
    ] {
        let mut state = game(6, rule).snapshot();
        let town = state
            .entities
            .iter()
            .find(|e| e.owner == Some(1) && e.kind == EntityKind::TownCentre)
            .unwrap()
            .id;
        state
            .entities
            .retain(|e| e.owner != Some(1) || e.id == town);
        let e = state.entities.iter_mut().find(|e| e.id == town).unwrap();
        e.kind = EntityKind::Hospital;
        e.hp = 1000;
        e.max_hp = 1000;
        let mut game = System::restore(state).unwrap();
        game.step();
        assert_eq!(game.victory(), expected);
    }
}

#[test]
fn holding_wonders_wins_and_losing_one_restarts_the_clock() {
    let mut game = convert(
        &game(6, ONE),
        0,
        EntityKind::Barracks,
        EntityKind::Colosseum,
    );
    for _ in 0..500 {
        game.step();
    }
    assert_eq!(game.victory(), VictoryState::Ongoing);
    let [clock] = game.countdowns()[..] else {
        panic!()
    };
    assert_eq!((clock.team, clock.left), (0, 100));

    // The countdown is part of the save.
    let mut resumed = System::from_json(&game.to_json().unwrap()).unwrap();
    assert_eq!(resumed.sim_hash(), game.sim_hash());
    for _ in 0..100 {
        resumed.step();
    }
    assert_eq!(resumed.victory(), VictoryState::TeamWon(0));
    assert_eq!(resumed.countdowns()[0].left, 0);

    let mut state = game.snapshot();
    state.entities.retain(|e| e.kind != EntityKind::Colosseum);
    let mut lost = System::restore(state).unwrap();
    lost.step();
    assert!(lost.countdowns().is_empty());

    // Two are required, or the condition is off.
    for rule in [
        Some(WonderRule {
            required: 2,
            seconds: 60,
        }),
        OFF,
    ] {
        let mut game = convert(
            &self::game(6, rule),
            0,
            EntityKind::Barracks,
            EntityKind::Babel,
        );
        for _ in 0..700 {
            game.step();
        }
        assert_eq!(game.victory(), VictoryState::Ongoing);
        assert!(game.countdowns().is_empty());
    }
}

#[test]
fn powers_follow_the_shared_rules() {
    let base = game(6, OFF);
    let free = |g: &System, seat| g.population(seat).unwrap().capacity as i32;

    let arena = convert(&base, 0, EntityKind::Barracks, EntityKind::Colosseum);
    let share = wonder_population(200, 2, 0, 1, 2);
    assert!(share > 0);
    assert_eq!(free(&arena, 0) - free(&base, 0), share);
    assert_eq!(free(&arena, 1) - free(&base, 1), -share);

    let library = convert(&base, 0, EntityKind::Barracks, EntityKind::Alexandria);
    let foreign = own(&library, 1, EntityKind::TownCentre);
    let worker = own(&library, 1, EntityKind::Villager);
    assert!(!base.visible_entities(0, 0).contains(&foreign));
    let seen = library.visible_entities(0, 0);
    assert!(seen.contains(&foreign) && !seen.contains(&worker));
    assert!(
        !library
            .visible_entities(1, 0)
            .contains(&own(&library, 0, EntityKind::Alexandria))
    );

    let mut state = convert(&base, 0, EntityKind::Barracks, EntityKind::Zeus).snapshot();
    for e in &mut state.entities {
        if e.kind == EntityKind::Villager {
            e.hp = 20;
        }
    }
    let mut temple = System::restore(state).unwrap();
    for _ in 0..30 {
        temple.step();
    }
    let hp = |seat| {
        temple
            .entity(own(&temple, seat, EntityKind::Villager))
            .unwrap()
            .hp
    };
    assert_eq!((hp(0), hp(1)), (23, 20));

    assert_eq!(
        EntityKind::Pharos.sight() - arena_radius(),
        f64::from(wonder_pharos_radius())
    );
}

#[test]
fn manipulated_saves_are_rejected() {
    let good = convert(&game(6, ONE), 0, EntityKind::Barracks, EntityKind::Babel);
    let broken = |change: fn(&mut earth_sim::globe::system::SystemSnapshot)| {
        let mut state = good.snapshot();
        change(&mut state);
        System::restore(state).is_none()
    };
    assert!(broken(|s| s.wonders = None));
    assert!(broken(|s| s.wonders.as_mut().unwrap().rule.required = 7));
    assert!(broken(
        |s| s.wonders.as_mut().unwrap().clocks = vec![(1, 601)]
    ));
    assert!(broken(|s| s.wonders.as_mut().unwrap().clocks = vec![(4, 1)]));
    assert!(broken(
        |s| s.wonders.as_mut().unwrap().clocks = vec![(1, 1), (1, 2)]
    ));
    assert!(
        game(6, None)
            .snapshot()
            .entities
            .iter()
            .all(|e| !matches!(e.order, EntityOrder::FoundBuilding { .. }))
    );
}
