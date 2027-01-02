//! Temple, priests, conversion and university wards on the globe (#621).
use earth_sim::{
    abilities::ward_radius,
    faith::{faith_hp, faith_range},
    globe::system::{
        Command, CommandError, Entity, EntityKind, EntityKind::*, EntityOrder, Setup, Stock,
        System, WonderRule,
    },
};

fn game(epoch: u8, clergy: bool, ai: u8) -> System {
    System::standard(42, 2, ai, epoch)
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
        .map(System::continuous_harvest)
        .and_then(|s| s.with_world_limit(0))
        .and_then(|s| s.with_economy(true))
        .and_then(|s| s.with_medicine(true))
        .and_then(|s| s.with_workshop(true))
        .and_then(|s| s.with_university(true))
        .and_then(|s| s.with_clergy(clergy))
        .and_then(|s| s.with_wonders(Some(WonderRule::default())))
        .unwrap()
}

/// Put a finished entity next to the home town of the first seat.
fn place(game: System, owner: u8, kind: EntityKind, metres: f64, angle: f64) -> (System, u32) {
    let body = game.body(0).unwrap();
    let pose = game
        .entities()
        .iter()
        .find(|e| e.owner == Some(0) && e.kind == TownCentre)
        .and_then(|e| e.pose(body))
        .and_then(|p| p.turn(angle)?.advance(40. + metres))
        .unwrap();
    let mut state = game.snapshot();
    let player = state.players[usize::from(owner)].clone();
    let model = state
        .entities
        .iter()
        .find(|e| {
            e.owner == Some(owner) && e.kind == if kind == Soldier { Soldier } else { Villager }
        })
        .unwrap()
        .clone();
    let id = state.next_entity_id;
    state.next_entity_id += 1;
    let hp = match kind {
        Soldier => model.max_hp,
        Priest => faith_hp(
            false,
            player
                .economy
                .iter()
                .flatten()
                .filter(|id| (57..=61).contains(*id))
                .count() as u32,
        ) as i32,
        Villager => model.max_hp,
        _ => player.building_hp(kind),
    };
    state.entities.push(Entity {
        id,
        kind,
        up: pose.up(),
        forward: pose.forward(),
        hp,
        max_hp: hp,
        ..model
    });
    (System::restore(state).unwrap(), id)
}

fn convert(game: &mut System, unit_id: u32, target_id: u32) -> Result<(), CommandError> {
    game.command(0, Command::Convert { unit_id, target_id })
}

fn owner(game: &System, id: u32) -> Option<u8> {
    game.entity(id).unwrap().owner
}

#[test]
fn prices_and_ages_match_the_rectangular_maps() {
    let wood = |wood, stone| Stock {
        wood,
        stone,
        ..Stock::default()
    };
    assert_eq!(Temple.cost(), wood(225, 50));
    assert_eq!((Temple.build_ticks(), Temple.max_hp()), (200, 1000));
    assert_eq!((Priest.cost().food, Priest.cost().gold), (50, 125));
    assert_eq!((Priest.build_ticks(), Priest.max_hp()), (90, 100));
    let rows = earth_sim::globe::system::economy_catalogue();
    assert!(rows.windows(2).all(|p| p[0].id + 1 == p[1].id));
    let count = |site| rows.iter().filter(|t| t.site == site).count();
    assert_eq!((count(Temple), count(University)), (30, 11));
}

#[test]
fn conversion_needs_range_time_and_permission() {
    let (game, priest) = place(game(4, true, 0), 0, Priest, 0., 0.);
    let (game, near) = place(game, 1, Soldier, 7., 0.);
    let (game, far) = place(game, 1, Soldier, 12., 0.);
    let (game, worker) = place(game, 1, Villager, 5., 0.);
    let (game, rival) = place(game, 1, Priest, 3., 0.);
    let (mut game, house) = place(game, 1, Hospital, -7., 0.);
    assert_eq!(game.players()[0].sermon().unwrap().range, 9.);
    for refused in [far, worker, rival, house] {
        assert_eq!(
            convert(&mut game, priest, refused),
            Err(CommandError::InvalidTarget)
        );
    }
    convert(&mut game, priest, near).unwrap();
    assert_eq!(game.entity(priest).unwrap().cooldown, 90);
    for _ in 0..29 {
        game.step();
    }
    assert_eq!(owner(&game, near), Some(1));
    // Half way through, a saved match keeps the remaining step.
    let mut game = System::from_json(&game.to_json().unwrap()).unwrap();
    game.step();
    assert_eq!(owner(&game, near), Some(0));
    assert_eq!(game.entity(priest).unwrap().order, EntityOrder::Idle);
    assert_eq!(
        convert(&mut game, priest, far),
        Err(CommandError::Recovering)
    );
    for _ in 0..60 {
        game.step();
    }
    assert_eq!(game.entity(priest).unwrap().cooldown, 0);
    let copy = System::from_json(&game.to_json().unwrap()).unwrap();
    assert_eq!(copy.sim_hash(), game.sim_hash());
}

#[test]
fn walking_away_ends_the_sermon_but_not_the_recovery() {
    let (game, priest) = place(game(4, true, 0), 0, Priest, 0., 0.);
    let (mut game, target) = place(game, 1, Soldier, 5., 0.);
    convert(&mut game, priest, target).unwrap();
    for _ in 0..10 {
        game.step();
    }
    let target_up = game.entity(own_town(&game)).unwrap().up;
    let near = game.body(0).unwrap().pose(target_up, [0., 1., 0.]).unwrap();
    game.command(
        0,
        Command::Move {
            unit_id: priest,
            body_id: 0,
            target_up: near.advance(8.).unwrap().up(),
        },
    )
    .unwrap();
    for _ in 0..40 {
        game.step();
    }
    assert_eq!(owner(&game, target), Some(1));
    assert_eq!(game.entity(priest).unwrap().cooldown, 40);
}

fn own_town(game: &System) -> u32 {
    game.entities()
        .iter()
        .find(|e| e.owner == Some(0) && e.kind == TownCentre)
        .unwrap()
        .id
}

#[test]
fn later_ages_convert_priests_and_buildings() {
    // Both permissions precede the ninth age.
    let (game, priest) = place(game(9, true, 0), 0, Priest, 0., 0.);
    let (game, rival) = place(game, 1, Priest, 4., 0.);
    let (mut game, hall) = place(game, 1, Barracks, -7., 0.);
    convert(&mut game, priest, rival).unwrap();
    for _ in 0..90 {
        game.step();
    }
    assert_eq!(owner(&game, rival), Some(0));
    let site = game.entity(hall).unwrap();
    assert_eq!(site.owner, Some(1));
    game.command(
        1,
        Command::Train {
            building_id: hall,
            kind: Soldier,
        },
    )
    .unwrap();
    convert(&mut game, priest, hall).unwrap();
    for _ in 0..30 {
        game.step();
    }
    let site = game.entity(hall).unwrap();
    assert_eq!((site.owner, site.queue.len()), (Some(0), 0));
    assert_eq!(site.max_hp, game.players()[0].building_hp(Barracks));
}

#[test]
fn universities_protect_their_surroundings() {
    let (game, priest) = place(game(4, true, 0), 0, Priest, 0., 0.);
    let (game, guard) = place(game, 1, Soldier, 6., 0.);
    // Before philosophy the ward reaches eight metres.
    assert_eq!(
        game.players()[1].sermon().unwrap().ward,
        f64::from(ward_radius(0))
    );
    let (mut game, _) = place(game, 1, University, 13.9, 0.);
    assert_eq!(
        convert(&mut game, priest, guard),
        Err(CommandError::InvalidTarget)
    );
}

#[test]
fn the_tower_of_babel_wins_over_two_neighbours() {
    let (game, priest) = place(game(4, true, 0), 0, Priest, 0., 0.);
    let (game, first) = place(game, 1, Soldier, 5., 0.);
    let (game, second) = place(game, 1, Soldier, 6., 0.);
    let (game, third) = place(game, 1, Soldier, 7., 0.);
    let (game, fourth) = place(game, 1, Soldier, 7.8, 0.);
    let (mut game, _) = place(game, 0, Babel, 40., 2.);
    convert(&mut game, priest, first).unwrap();
    for _ in 0..30 {
        game.step();
    }
    assert_eq!(
        [first, second, third, fourth].map(|id| owner(&game, id)),
        [Some(0), Some(0), Some(0), Some(1)]
    );
}

#[test]
fn temples_train_priests_and_old_matches_know_neither() {
    let (mut fresh, temple) = place(game(6, true, 0), 0, Temple, 0., 0.);
    fresh
        .command(
            0,
            Command::Train {
                building_id: temple,
                kind: Priest,
            },
        )
        .unwrap();
    for _ in 0..90 {
        fresh.step();
    }
    let priest = fresh.entities().iter().find(|e| e.kind == Priest).unwrap();
    // The first step of fasting precedes the sixth age.
    assert_eq!(priest.max_hp, faith_hp(false, 1) as i32);
    assert_eq!(
        fresh.players()[0].sermon().unwrap().range,
        f64::from(faith_range(false, 2))
    );

    let mut old = game(6, false, 0);
    assert!(!old.to_json().unwrap().contains("clergy"));
    assert!(old.players()[0].sermon().is_none());
    assert!(
        old.research_offers(0)
            .iter()
            .all(|t| t.site != Temple && !t.key.contains("law"))
    );
    let builder_id = old
        .entities()
        .iter()
        .find(|e| e.owner == Some(0) && e.kind == Villager)
        .unwrap()
        .id;
    let site = old.entity(own_town(&old)).unwrap();
    let (target_up, target_forward) = (site.up, site.forward);
    assert_eq!(
        old.command(
            0,
            Command::FoundBuilding {
                builder_id,
                kind: Temple,
                body_id: 0,
                target_up,
                target_forward,
            }
        ),
        Err(CommandError::InvalidTarget)
    );
}

#[test]
fn computer_players_ordain_priests_and_convert_intruders() {
    let mut game = game(6, true, 2);
    for _ in 0..12_000 {
        game.step();
        if game
            .entities()
            .iter()
            .any(|e| e.owner == Some(1) && e.kind == Priest)
        {
            return;
        }
    }
    panic!("no priest after 12000 steps")
}
