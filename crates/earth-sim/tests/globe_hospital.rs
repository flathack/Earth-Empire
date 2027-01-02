//! Hospital and medical research on the globe (#621).
use earth_sim::{
    globe::system::{
        Command, CommandError, EntityKind, JobKind, RecordedCommand, Setup, System, SystemSnapshot,
        replay,
    },
    medicine::{medical_attack, medical_hp, medical_speed},
};

fn game(epoch: u8, medicine: bool, ai: u8) -> System {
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
        .and_then(|s| s.with_world_limit(200))
        .map(System::continuous_harvest)
        .and_then(|s| s.with_economy(true))
        .and_then(|s| s.with_medicine(medicine))
        .unwrap()
}

fn own(game: &System, kind: EntityKind) -> u32 {
    game.entities()
        .iter()
        .find(|e| e.owner == Some(0) && e.kind == kind)
        .unwrap()
        .id
}

fn found(game: &System) -> Command {
    let body = game.body(0).unwrap();
    let town = game.entity(own(game, EntityKind::TownCentre)).unwrap();
    let pose = town.pose(body).unwrap();
    for i in 0..64 {
        let site = pose
            .turn(f64::from(i % 16) * std::f64::consts::TAU / 16.)
            .and_then(|p| p.advance(17. + f64::from(i / 16) * 3.))
            .unwrap();
        let order = Command::FoundBuilding {
            builder_id: own(game, EntityKind::Villager),
            kind: EntityKind::Hospital,
            body_id: 0,
            target_up: site.up(),
            target_forward: site.forward(),
        };
        let result = game.clone().command(0, order.clone());
        if result != Err(CommandError::BlockedSite) && result != Err(CommandError::NotDryLand) {
            return order;
        }
    }
    panic!("No free site")
}

/// A finished hospital without waiting for the work.
fn equipped(epoch: u8) -> (System, u32) {
    let game = game(epoch, true, 0);
    let Command::FoundBuilding {
        target_up,
        target_forward,
        ..
    } = found(&game)
    else {
        unreachable!()
    };
    let mut saved = game.snapshot();
    let mut ward = saved
        .entities
        .iter()
        .find(|e| e.owner == Some(0) && e.kind == EntityKind::TownCentre)
        .unwrap()
        .clone();
    ward.id = saved.next_entity_id;
    saved.next_entity_id += 1;
    ward.kind = EntityKind::Hospital;
    ward.up = target_up;
    ward.forward = target_forward;
    ward.hp = 1000;
    ward.max_hp = 1000;
    let id = ward.id;
    saved.entities.push(ward);
    (System::restore(saved).unwrap(), id)
}

fn study(game: &mut System, building_id: u32, key: &str) -> Result<(), CommandError> {
    let tech = game
        .research_offers(0)
        .into_iter()
        .find(|t| t.key == key)
        .map(|t| (t.id, t.ticks))
        .ok_or(CommandError::AgeUnavailable)?;
    game.command(
        0,
        Command::Research {
            building_id,
            tech: tech.0,
        },
    )?;
    for _ in 0..tech.1 {
        game.step();
    }
    Ok(())
}

#[test]
fn hospital_opens_in_the_third_age_and_old_matches_stay_without() {
    let early = game(2, true, 0);
    assert_eq!(
        early.clone().command(0, found(&early)),
        Err(CommandError::AgeUnavailable)
    );
    let old = game(4, false, 0);
    assert!(!old.medicine());
    assert!(!old.to_json().unwrap().contains("medicine"));
    assert!(old.players()[0].care().is_none());
    assert_eq!(
        old.clone().command(0, found(&old)),
        Err(CommandError::InvalidTarget)
    );
    assert!(
        old.research_offers(0)
            .iter()
            .all(|t| t.site != EntityKind::Hospital)
    );

    let mut game = game(3, true, 0);
    let initial = game.snapshot();
    let stock = game.players()[0].stock;
    let order = found(&game);
    game.command(0, order.clone()).unwrap();
    assert_eq!(game.players()[0].stock.wood, stock.wood - 250);
    assert_eq!(game.players()[0].stock.stone, stock.stone - 100);
    while !game
        .entities()
        .iter()
        .any(|e| e.kind == EntityKind::Hospital)
    {
        assert!(game.tick() < 1000);
        game.step();
    }
    assert!(game.tick() >= 220);
    let id = own(&game, EntityKind::Hospital);
    assert_eq!(game.entity(id).unwrap().max_hp, 1000);
    let copy = replay(
        initial,
        &[RecordedCommand {
            tick: 0,
            player: 0,
            command: order,
        }],
        game.tick(),
    )
    .unwrap();
    assert_eq!(copy.snapshot(), game.snapshot());
}

#[test]
fn late_starts_know_the_steps_of_earlier_ages() {
    for (epoch, ranks, room) in [(3, 0, 0), (4, 1, 0), (6, 2, 5), (15, 6, 20)] {
        let game = game(epoch, true, 0);
        let worker = game.entity(own(&game, EntityKind::Villager)).unwrap();
        assert_eq!(worker.max_hp, medical_hp(65, ranks) as i32, "age {epoch}");
        assert_eq!(worker.hp, worker.max_hp);
        assert_eq!(game.population(0).unwrap().capacity, 100 + room);
        System::from_json(&game.to_json().unwrap()).unwrap();
    }
}

#[test]
fn resilience_raises_life_and_attack_of_every_villager() {
    let (game, ward) = equipped(3);
    let mut saved = game.snapshot();
    let worker = own(&game, EntityKind::Villager);
    // Far from the ward, so that no pulse disturbs the share.
    for e in &mut saved.entities {
        if e.id == worker {
            e.hp = 13;
        }
        if e.id == ward {
            e.up = e.up.map(|v| -v);
        }
    }
    let mut game = System::restore(saved).unwrap();
    study(&mut game, ward, "citizenCombat1").unwrap();
    let e = game.entity(worker).unwrap();
    assert_eq!((e.hp, e.max_hp), (15, 75));
    assert_eq!(medical_attack(1), 8);

    // A forged villager with more life than the research allows is refused.
    let mut forged = game.snapshot();
    for e in &mut forged.entities {
        if e.id == worker {
            e.max_hp = 125;
        }
    }
    assert!(System::restore(forged).is_none());
}

#[test]
fn every_ten_ticks_heal_own_units_up_to_the_edge_once() {
    let (game, ward) = equipped(3);
    let body = game.body(0).unwrap();
    let mut saved = game.snapshot();
    let centre = game.entity(ward).unwrap().pose(body).unwrap();
    // A second ward at the same place must not double the pulse.
    let mut twin = game.entity(ward).unwrap().clone();
    twin.id = saved.next_entity_id;
    saved.next_entity_id += 1;
    saved.entities.push(twin);
    let radius = game.players()[0].care().unwrap().radius;
    assert_eq!(radius, 8.);
    let ids: Vec<_> = saved
        .entities
        .iter()
        .filter(|e| e.kind.is_mobile())
        .map(|e| (e.id, e.owner))
        .collect();
    let mine: Vec<_> = ids
        .iter()
        .filter(|(_, o)| *o == Some(0))
        .map(|x| x.0)
        .collect();
    let enemy = ids.iter().find(|(_, o)| *o == Some(1)).unwrap().0;
    for (id, metres) in [(mine[0], 7.99), (mine[1], 8.01), (enemy, 7.5)] {
        let at = centre
            .turn(f64::from(id))
            .and_then(|p| p.advance(metres))
            .unwrap();
        let e = saved.entities.iter_mut().find(|e| e.id == id).unwrap();
        e.up = at.up();
        e.forward = at.forward();
        e.hp = 20;
    }
    let mut game = System::restore(saved).unwrap();
    for _ in 0..9 {
        game.step();
    }
    let hp = |game: &System, id| game.entity(id).unwrap().hp;
    let before = hp(&game, mine[0]);
    assert!(before <= 20);
    // Stop any fighting, the pulse alone is under test.
    let mut quiet = game.snapshot();
    for e in &mut quiet.entities {
        if e.kind.is_mobile() {
            e.order = earth_sim::globe::system::EntityOrder::Idle;
        }
    }
    let mut game = System::restore(quiet).unwrap();
    game.step();
    assert_eq!(game.tick(), 10);
    assert_eq!(hp(&game, mine[0]), before + 2);
    assert_eq!(hp(&game, mine[1]), 20);
    assert_eq!(hp(&game, enemy), 20);
}

#[test]
fn endurance_and_sanitation_work_for_the_whole_seat() {
    let (mut game, ward) = equipped(5);
    let stock = game.players()[0].stock;
    study(&mut game, ward, "population1").unwrap();
    assert_eq!(game.population(0).unwrap().capacity, 105);
    assert_eq!(game.population(1).unwrap().capacity, 100);
    assert_eq!(game.players()[0].stock.gold, stock.gold - 150);

    let walk = |mut game: System| {
        let worker = own(&game, EntityKind::Villager);
        let body = game.body(0).unwrap();
        let start = game.entity(worker).unwrap().pose(body).unwrap();
        let goal = (0..16)
            .find_map(|i| {
                let goal = start.turn(f64::from(i) * 0.39)?.advance(9.)?;
                game.clone()
                    .command(
                        0,
                        Command::Move {
                            unit_id: worker,
                            body_id: 0,
                            target_up: goal.up(),
                        },
                    )
                    .ok()
                    .map(|()| goal)
            })
            .unwrap();
        game.command(
            0,
            Command::Move {
                unit_id: worker,
                body_id: 0,
                target_up: goal.up(),
            },
        )
        .unwrap();
        game.step();
        let here = game.entity(worker).unwrap().pose(body).unwrap();
        start.distance(here).unwrap()
    };
    let before = walk(game.clone());
    study(&mut game, ward, "citizenSpeed1").unwrap();
    let ratio = walk(game) / before;
    assert!(
        (ratio - medical_speed(1) / medical_speed(0)).abs() < 1e-6,
        "{ratio}"
    );
}

#[test]
fn research_needs_the_hospital_and_survives_saving_in_the_queue() {
    let (mut game, ward) = equipped(4);
    let tech = game
        .research_offers(0)
        .into_iter()
        .find(|t| t.key == "healing1")
        .unwrap()
        .id;
    let town = own(&game, EntityKind::TownCentre);
    assert_eq!(
        game.command(
            0,
            Command::Research {
                building_id: town,
                tech
            }
        ),
        Err(CommandError::AgeUnavailable)
    );
    let stock = game.players()[0].stock;
    game.command(
        0,
        Command::Research {
            building_id: ward,
            tech,
        },
    )
    .unwrap();
    assert_eq!(game.entity(ward).unwrap().queue[0].kind, JobKind::Research);
    assert_eq!(game.players()[0].stock.food, stock.food - 150);
    assert_eq!(game.players()[0].stock.gold, stock.gold - 50);
    for _ in 0..99 {
        game.step();
    }
    let mut copy = System::from_json(&game.to_json().unwrap()).unwrap();
    game.step();
    copy.step();
    assert_eq!(copy.snapshot(), game.snapshot());
    let care = copy.players()[0].care().unwrap();
    assert_eq!((care.radius, care.rate), (9., 3));

    // The flag cannot be dropped while its research stays.
    let mut stripped: SystemSnapshot = game.snapshot();
    for p in &mut stripped.players {
        p.medicine = false;
    }
    assert!(System::restore(stripped).is_none());
}

#[test]
fn computer_players_raise_a_hospital_and_study() {
    let mut game = game(3, true, 2);
    let first = game.players()[1].economy.as_ref().unwrap().len();
    let mut done = false;
    for _ in 0..12000 {
        game.step();
        let p = &game.players()[1];
        done = p
            .economy
            .as_ref()
            .unwrap()
            .iter()
            .filter(|id| **id > 27)
            .count()
            > 1;
        if done {
            break;
        }
    }
    let wards = game
        .entities()
        .iter()
        .filter(|e| e.owner == Some(1) && e.kind == EntityKind::Hospital)
        .count();
    assert_eq!(wards, 1, "{:?}", game.players()[1]);
    assert!(done && game.players()[1].economy.as_ref().unwrap().len() > first);
    eprintln!("age {} at tick {}", game.players()[1].epoch, game.tick());
}
