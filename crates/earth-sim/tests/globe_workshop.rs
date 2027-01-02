//! Siege workshop, machines and bursting shells on the globe (#621).
use earth_sim::{
    ballistics::after_blast,
    globe::system::{Command, CommandError, EntityKind, EntityOrder, Setup, System},
    siege::{siege_hp, siege_interval},
};

fn game(epoch: u8, workshop: bool, ai: u8) -> System {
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
        .and_then(|s| s.with_medicine(true))
        .and_then(|s| s.with_workshop(workshop))
        .unwrap()
}

fn own(game: &System, kind: EntityKind) -> Option<u32> {
    game.entities()
        .iter()
        .find(|e| e.owner == Some(0) && e.kind == kind)
        .map(|e| e.id)
}

fn found(game: &mut System, kind: EntityKind) -> Result<(), CommandError> {
    let body = game.body(0).unwrap();
    let builder_id = own(game, EntityKind::Villager).unwrap();
    let town = game
        .entity(own(game, EntityKind::TownCentre).unwrap())
        .unwrap();
    let pose = town.pose(body).unwrap();
    let mut last = Err(CommandError::BlockedSite);
    for i in 0..64 {
        let site = pose
            .turn(f64::from(i % 16) * std::f64::consts::TAU / 16.)
            .and_then(|p| p.advance(17. + f64::from(i / 16) * 3.))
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
        if last.is_ok() {
            break;
        }
    }
    last
}

fn order(
    game: &mut System,
    building_id: u32,
    object: u32,
    upgrade: bool,
) -> Result<(), CommandError> {
    game.command(
        0,
        Command::Infantry {
            building_id,
            object,
            upgrade,
            batch: false,
        },
    )
}

fn raise(game: &mut System) -> u32 {
    found(game, EntityKind::Workshop).unwrap();
    for _ in 0..1500 {
        game.step();
        if let Some(id) = own(game, EntityKind::Workshop) {
            return id;
        }
    }
    panic!("The workshop was never finished");
}

#[test]
fn workshop_opens_in_the_fourth_age_and_old_matches_stay_without() {
    assert_eq!(
        found(&mut game(3, true, 0), EntityKind::Workshop),
        Err(CommandError::AgeUnavailable)
    );
    let mut old = game(6, false, 0);
    assert_eq!(
        found(&mut old, EntityKind::Workshop),
        Err(CommandError::InvalidTarget)
    );
    assert!(!old.to_json().unwrap().contains("workshop"));
    assert!(
        old.players()[0]
            .offers()
            .iter()
            .all(|o| o.site != EntityKind::Workshop)
    );
    // The flag cannot be dropped while the building stays.
    let mut game = game(4, true, 0);
    let site = raise(&mut game);
    assert_eq!(game.entity(site).unwrap().max_hp, 1250);
    let mut stripped = game.snapshot();
    for p in &mut stripped.players {
        p.workshop = false;
    }
    assert!(System::restore(stripped).is_none());
}

#[test]
fn machines_cost_wood_and_metal_and_roll_at_their_own_pace() {
    let mut game = game(7, true, 0);
    let site = raise(&mut game);
    // Rams ended with the sixth age, the serpentine needs the ninth.
    for object in [102, 287, 107] {
        assert_eq!(
            order(&mut game, site, object, false),
            Err(CommandError::AgeUnavailable)
        );
    }
    let stock = game.players()[0].stock;
    order(&mut game, site, 141, false).unwrap();
    assert_eq!(game.players()[0].stock.wood, stock.wood - 170);
    assert_eq!(game.players()[0].stock.iron, stock.iron - 170);
    let mut copy = System::from_json(&game.to_json().unwrap()).unwrap();
    for _ in 0..120 {
        game.step();
        copy.step();
    }
    assert_eq!(copy.sim_hash(), game.sim_hash());
    let gun = game
        .entities()
        .iter()
        .find(|e| e.troop == Some(141))
        .unwrap();
    assert_eq!(gun.max_hp, siege_hp(141) as i32);
    let (id, body) = (gun.id, game.body(0).unwrap());
    let start = gun.pose(body).unwrap();
    let moved = (0..16).any(|i| {
        let goal = start
            .turn(f64::from(i) * 0.39)
            .and_then(|p| p.advance(30.))
            .unwrap();
        game.command(
            0,
            Command::Move {
                body_id: 0,
                unit_id: id,
                target_up: goal.up(),
            },
        )
        .is_ok()
    });
    assert!(moved);
    game.step();
    let metres = start
        .distance(game.entity(id).unwrap().pose(body).unwrap())
        .unwrap();
    assert!((metres - 0.25).abs() < 1e-6, "{metres}");
}

/// One machine, two hostile soldiers 1.2 m apart and a hostile town.
fn range(object: u32) -> (System, u32, [u32; 2], u32) {
    let game = game(6, true, 0);
    let body = game.body(0).unwrap();
    let mut saved = game.snapshot();
    let pick = |seat, kind| {
        game.entities()
            .iter()
            .find(|e| e.owner == Some(seat) && e.kind == kind)
            .unwrap()
            .id
    };
    let gun = pick(0, EntityKind::Soldier);
    let foe = pick(1, EntityKind::Soldier);
    let town = pick(1, EntityKind::TownCentre);
    let centre = game.entity(gun).unwrap().pose(body).unwrap();
    let mut twin = game.entity(foe).unwrap().clone();
    twin.id = saved.next_entity_id;
    saved.next_entity_id += 1;
    let twin_id = twin.id;
    saved.entities.push(twin);
    for (id, metres) in [(foe, 5.), (twin_id, 6.2)] {
        let at = centre.advance(metres).unwrap();
        let e = saved.entities.iter_mut().find(|e| e.id == id).unwrap();
        (e.up, e.forward) = (at.up(), at.forward());
    }
    let hp = siege_hp(object) as i32;
    let e = saved.entities.iter_mut().find(|e| e.id == gun).unwrap();
    (e.troop, e.hp, e.max_hp) = (Some(object), hp, hp);
    (System::restore(saved).unwrap(), gun, [foe, twin_id], town)
}

#[test]
fn shells_burst_beside_the_target_and_reload_slowly() {
    let (mut game, unit_id, foes, _) = range(144);
    let before = foes.map(|id| game.entity(id).unwrap().hp);
    game.command(
        0,
        Command::Attack {
            unit_id,
            target_id: foes[0],
        },
    )
    .unwrap();
    game.step();
    let lost: Vec<_> = (0..2)
        .map(|i| before[i] - game.entity(foes[i]).map_or(0, |e| e.hp))
        .collect();
    assert!(lost[0] > 0);
    let half = before[1] - after_blast(before[1] as u32, lost[0] as u32, 2) as i32;
    assert_eq!(lost[1], half);
    let wait = earth_sim::ballistics::reload_ticks(f64::from(siege_interval(144)));
    assert_eq!(game.entity(unit_id).unwrap().cooldown, wait);
}

#[test]
fn rams_only_break_buildings() {
    let (mut game, unit_id, foes, target) = range(287);
    let before = game.entity(foes[0]).unwrap().hp;
    let _ = game.command(
        0,
        Command::Attack {
            unit_id,
            target_id: foes[0],
        },
    );
    for _ in 0..40 {
        game.step();
    }
    assert!(game.entity(foes[0]).is_none_or(|e| e.hp >= before));

    // Put the ram beside the wall of the town.
    let (game, _, _, _) = range(287);
    let body = game.body(0).unwrap();
    let mut saved = game.snapshot();
    let at = game
        .entity(target)
        .unwrap()
        .pose(body)
        .and_then(|p| p.advance(5.))
        .unwrap();
    let e = saved.entities.iter_mut().find(|e| e.id == unit_id).unwrap();
    (e.up, e.forward) = (at.up(), at.forward());
    let mut game = System::restore(saved).unwrap();
    let full = game.entity(target).unwrap().hp;
    game.command(
        0,
        Command::Attack {
            unit_id,
            target_id: target,
        },
    )
    .unwrap();
    assert!(matches!(
        game.entity(unit_id).unwrap().order,
        EntityOrder::Attack { .. }
    ));
    game.step();
    assert!(full - game.entity(target).unwrap().hp >= 200);
}

#[test]
fn computer_players_use_guns_for_defence() {
    let mut game = game(7, true, 2);
    for _ in 0..7000 {
        game.step();
    }
    let guns: Vec<_> = game
        .entities()
        .iter()
        .filter(|e| e.owner == Some(1))
        .filter_map(|e| e.troop)
        .filter(|&id| earth_sim::globe::system::troop_home(id) == EntityKind::Workshop)
        .collect();
    assert!(
        guns.len() >= 3,
        "{guns:?} in age {}",
        game.players()[1].epoch
    );
    assert!(System::from_json(&game.to_json().unwrap()).is_some());
}

#[test]
fn machines_never_share_their_ground() {
    let mut game = game(6, true, 0);
    let site = raise(&mut game);
    for object in [105, 144, 287, 105] {
        order(&mut game, site, object, false).unwrap();
    }
    for _ in 0..500 {
        game.step();
    }
    let body = game.body(0).unwrap();
    let machines: Vec<_> = game
        .entities()
        .iter()
        .filter(|e| matches!(e.troop, Some(105 | 144 | 287)))
        .map(|e| (e.id, e.pose(body).unwrap()))
        .collect();
    assert_eq!(machines.len(), 4);
    let apart = |list: &[earth_sim::globe::Pose]| {
        list.iter().enumerate().all(|(i, a)| {
            list[..i]
                .iter()
                .all(|b| a.distance(*b).unwrap() >= 3.5 - 1e-6)
        })
    };
    assert!(apart(&machines.iter().map(|m| m.1).collect::<Vec<_>>()));
    // A formation keeps the same room at its destination.
    let ids: Vec<_> = machines.iter().map(|m| m.0).collect();
    let start = machines[0].1;
    let marched = (0..32).any(|i| {
        let goal = start
            .turn(f64::from(i) * 0.39)
            .and_then(|p| p.advance(18. + f64::from(i)))
            .unwrap();
        game.command(
            0,
            Command::MoveGroup {
                unit_ids: ids.clone(),
                body_id: 0,
                target_up: goal.up(),
                target_forward: goal.forward(),
                formation: earth_sim::globe::field::Formation::Box,
            },
        )
        .is_ok()
    });
    assert!(marched);
    for _ in 0..600 {
        game.step();
    }
    let ends: Vec<_> = ids
        .iter()
        .map(|&id| game.entity(id).unwrap().pose(body).unwrap())
        .collect();
    assert!(apart(&ends));
}
