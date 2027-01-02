//! Archery range, stable and the shared damage table on the globe (#641).
use earth_sim::globe::system::{
    Command, CommandError, EntityKind, EntityOrder, JobKind, Setup, System,
};

fn game(epoch: u8, arsenal: bool) -> System {
    System::standard(42, 2, 0, epoch)
        .and_then(|s| s.with_shared_sites(true))
        .and_then(|s| s.with_infantry(true))
        .and_then(|s| s.with_arsenal(arsenal))
        .and_then(|s| {
            s.with_setup(Some(Setup {
                deathmatch: true,
                extra_groves: false,
                speed: 1.,
            }))
        })
        .and_then(|s| s.with_world_limit(200))
        .unwrap()
        .with_reference_tempo(true)
}

fn own(game: &System, kind: EntityKind) -> Option<u32> {
    game.entities()
        .iter()
        .find(|e| e.owner == Some(0) && e.kind == kind)
        .map(|e| e.id)
}

/// Found a site with the first free worker and wait for it.
fn raise(game: &mut System, kind: EntityKind) -> u32 {
    let builder_id = own(game, EntityKind::Villager).unwrap();
    let body = game.body(0).unwrap();
    let town = game
        .entity(own(game, EntityKind::TownCentre).unwrap())
        .unwrap();
    let pose = town.pose(body).unwrap();
    let placed = (0..64).any(|i| {
        let site = pose
            .turn(f64::from(i % 16) * std::f64::consts::TAU / 16.)
            .and_then(|p| p.advance(17. + f64::from(i / 16) * 3.))
            .unwrap();
        game.command(
            0,
            Command::FoundBuilding {
                builder_id,
                kind,
                body_id: 0,
                target_up: site.up(),
                target_forward: site.forward(),
            },
        )
        .is_ok()
    });
    assert!(placed);
    for _ in 0..1500 {
        game.step();
        if let Some(id) = own(game, kind) {
            return id;
        }
    }
    panic!("{kind:?} was never finished");
}

fn order(
    game: &mut System,
    building_id: u32,
    object: u32,
    upgrade: bool,
    batch: bool,
) -> Result<(), CommandError> {
    game.command(
        0,
        Command::Infantry {
            building_id,
            object,
            upgrade,
            batch,
        },
    )
}

#[test]
fn sites_follow_their_ages_and_old_matches_stay_without() {
    for (epoch, kind, allowed) in [
        (1, EntityKind::Archery, false),
        (2, EntityKind::Archery, true),
        (6, EntityKind::Archery, true),
        (7, EntityKind::Archery, false),
        (2, EntityKind::Stable, false),
        (3, EntityKind::Stable, true),
        (9, EntityKind::Stable, true),
        (10, EntityKind::Stable, false),
    ] {
        let mut game = game(epoch, true);
        if allowed {
            let id = raise(&mut game, kind);
            assert_eq!(game.entity(id).unwrap().max_hp, 1250);
        } else {
            let worker = game
                .entity(own(&game, EntityKind::Villager).unwrap())
                .unwrap();
            let site = worker
                .pose(game.body(0).unwrap())
                .and_then(|p| p.advance(8.))
                .unwrap();
            let builder_id = worker.id;
            assert_eq!(
                game.command(
                    0,
                    Command::FoundBuilding {
                        builder_id,
                        kind,
                        body_id: 0,
                        target_up: site.up(),
                        target_forward: site.forward(),
                    }
                ),
                Err(CommandError::AgeUnavailable)
            );
        }
    }
    let old = game(4, false);
    assert!(!old.arsenal());
    assert!(!old.to_json().unwrap().contains("arsenal"));
    assert!(
        old.players()[0]
            .offers()
            .iter()
            .all(|o| o.site == EntityKind::Barracks)
    );
}

#[test]
fn each_site_trains_its_own_roster_and_riders_take_two_places() {
    let mut game = game(4, true);
    let range = raise(&mut game, EntityKind::Archery);
    let stable = raise(&mut game, EntityKind::Stable);
    assert_eq!(
        order(&mut game, range, 136, false, false),
        Err(CommandError::InvalidTarget)
    );
    assert_eq!(
        order(&mut game, stable, 10, false, false),
        Err(CommandError::InvalidTarget)
    );
    let before = game.population(0).unwrap();
    let stock = game.players()[0].stock;
    order(&mut game, range, 10, false, false).unwrap();
    order(&mut game, stable, 136, false, false).unwrap();
    let queued = game.population(0).unwrap();
    assert_eq!(queued.reserved - before.reserved, 3);
    let after = game.players()[0].stock;
    assert_eq!(stock.wood - after.wood, 40);
    assert_eq!(stock.food - after.food, 60);
    assert_eq!(stock.gold - after.gold, 90);
    for _ in 0..100 {
        game.step();
    }
    let trained = game.population(0).unwrap();
    assert_eq!(trained.active - before.active, 3);
    assert_eq!(trained.reserved, 0);
    let rider = game
        .entities()
        .iter()
        .find(|e| e.troop == Some(136))
        .unwrap();
    assert_eq!((rider.hp, rider.max_hp), (240, 240));
    // A snapshot in the middle of a job continues exactly as the original.
    order(&mut game, stable, 137, false, true).unwrap();
    let mut copy = System::from_json(&game.to_json().unwrap()).unwrap();
    for _ in 0..300 {
        game.step();
        copy.step();
    }
    assert_eq!(game.sim_hash(), copy.sim_hash());
}

#[test]
fn a_promotion_equips_riders_and_cancelling_returns_the_price() {
    let mut game = game(4, true);
    let stable = raise(&mut game, EntityKind::Stable);
    order(&mut game, stable, 136, false, false).unwrap();
    let stock = game.players()[0].stock;
    order(&mut game, stable, 13, false, false).unwrap();
    game.command(
        0,
        Command::CancelJob {
            building_id: stable,
            index: 1,
            length: 2,
            kind: JobKind::Soldier,
            seen_tick: game.tick(),
        },
    )
    .unwrap();
    assert_eq!(game.players()[0].stock, stock);
    // 138 opens in V. IV offers neither the type nor its purchase.
    assert_eq!(
        order(&mut game, stable, 138, true, false),
        Err(CommandError::AgeUnavailable)
    );
}

/// Mounted troops use their own speed without the quicker pace on foot.
#[test]
fn riders_outrun_people_on_foot() {
    let mut game = game(4, true);
    let stable = raise(&mut game, EntityKind::Stable);
    order(&mut game, stable, 136, false, false).unwrap();
    for _ in 0..100 {
        game.step();
    }
    let body = game.body(0).unwrap();
    let rider = game
        .entities()
        .iter()
        .find(|e| e.troop == Some(136))
        .unwrap();
    let (id, start) = (rider.id, rider.pose(body).unwrap());
    let goal = (0..16)
        .filter_map(|i| start.turn(f64::from(i) * 0.39)?.advance(40.))
        .find(|p| {
            game.command(
                0,
                Command::Move {
                    body_id: 0,
                    unit_id: id,
                    target_up: p.up(),
                },
            )
            .is_ok()
        });
    assert!(goal.is_some());
    game.step();
    let moved = start
        .distance(game.entity(id).unwrap().pose(body).unwrap())
        .unwrap();
    assert!((moved - 0.8).abs() < 1e-6, "{moved}");
    assert!(matches!(
        game.entity(id).unwrap().order,
        EntityOrder::MoveTo { .. }
    ));
}

/// Three hostile soldiers stand close to one attacker of the given type.
fn skirmish(arsenal: bool, attacker: u32, hp: i32, rider: bool) -> (System, [u32; 4]) {
    let game = game(4, arsenal);
    let body = game.body(0).unwrap();
    let mut snapshot = game.snapshot();
    let list: Vec<_> = snapshot
        .entities
        .iter()
        .filter(|e| e.kind == EntityKind::Soldier)
        .map(|e| (e.owner, e.id))
        .collect();
    let mine = list.iter().find(|e| e.0 == Some(0)).unwrap().1;
    let foe = list.iter().find(|e| e.0 == Some(1)).unwrap().1;
    let pattern = snapshot
        .entities
        .iter()
        .find(|e| e.id == foe)
        .unwrap()
        .clone();
    let centre = game.entity(mine).unwrap().pose(body).unwrap();
    let mut ids = [mine, foe, 0, 0];
    for id in &mut ids[2..] {
        *id = snapshot.next_entity_id;
        snapshot.next_entity_id += 1;
        let mut extra = pattern.clone();
        extra.id = *id;
        snapshot.entities.push(extra);
    }
    for (id, metres, side) in [(ids[1], 0.8, 0.), (ids[2], 0.9, 2.), (ids[3], 1.3, 4.)] {
        let pose = centre.turn(side).unwrap().advance(metres).unwrap();
        let e = snapshot.entities.iter_mut().find(|e| e.id == id).unwrap();
        (e.up, e.forward) = (pose.up(), pose.forward());
        if rider {
            (e.troop, e.hp, e.max_hp) = (Some(136), 240, 240);
        }
    }
    let e = snapshot.entities.iter_mut().find(|e| e.id == mine).unwrap();
    (e.troop, e.hp, e.max_hp) = (Some(attacker), hp, hp);
    (System::restore(snapshot).unwrap(), ids)
}

fn losses(mut game: System, ids: [u32; 4]) -> [i32; 3] {
    let [unit_id, foes @ ..] = ids;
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
    std::array::from_fn(|i| before[i] - game.entity(foes[i]).unwrap().hp)
}

#[test]
fn hits_use_the_shared_damage_table_and_elephants_trample() {
    use earth_sim::damage::{
        Rounding,
        profile::{Combatant, Matchup},
    };
    let points = |from, to| {
        Matchup {
            attacker: Combatant {
                object: from,
                ..Default::default()
            },
            target: Combatant {
                object: to,
                ..Default::default()
            },
            expansion: true,
            attack_override: None,
            armor_override: None,
            extra_armor: 0.,
            morale: 0.,
            morale_limit: 10.,
            rounding: Rounding::Nearest,
            height_probe: None,
            status_probe: false,
            computer_percent: 100,
        }
        .damage() as i32
    };
    let (elephant, ids) = skirmish(true, 13, 600, false);
    let foe = elephant.entity(ids[1]).unwrap().troop.unwrap();
    let hit = points(13, foe);
    assert!(hit > 0);
    assert_eq!(losses(elephant, ids), [hit, hit, 0]);
    let (rider, ids) = skirmish(true, 136, 240, false);
    assert_eq!(losses(rider, ids), [points(136, foe), 0, 0]);
    // Class and armour matter: spears hurt riders more than their attack value.
    let (spear, ids) = skirmish(true, 25, 155, true);
    assert!(points(25, 136) > 24, "{}", points(25, 136));
    assert_eq!(losses(spear, ids), [points(25, 136), 0, 0]);
    // Older matches keep the plain attack value of the barracks troop.
    let own = game(4, false)
        .entities()
        .iter()
        .find(|e| e.kind == EntityKind::Soldier)
        .cloned()
        .unwrap();
    let (old, ids) = skirmish(false, own.troop.unwrap(), own.max_hp, false);
    assert_eq!(losses(old, ids), [own.attack_power(), 0, 0]);
}

#[test]
fn computer_player_raises_both_sites_and_fills_its_squads() {
    let mut game = System::standard(7, 2, 2, 4)
        .and_then(|s| s.with_shared_sites(true))
        .and_then(|s| s.with_infantry(true))
        .and_then(|s| s.with_arsenal(true))
        .and_then(|s| s.with_world_limit(200))
        .unwrap()
        .continuous_harvest()
        .with_reference_tempo(true);
    let count = |game: &System, kind| {
        game.entities()
            .iter()
            .filter(|e| e.owner == Some(1) && e.kind == kind)
            .count()
    };
    for _ in 0..6000 {
        game.step();
    }
    assert_eq!(count(&game, EntityKind::Archery), 1);
    assert_eq!(count(&game, EntityKind::Stable), 1);
    for site in [EntityKind::Archery, EntityKind::Stable] {
        let squad = game
            .entities()
            .iter()
            .filter(|e| {
                e.owner == Some(1)
                    && e.troop
                        .is_some_and(|id| earth_sim::globe::system::troop_home(id) == site)
            })
            .count();
        assert!(squad >= 3, "{site:?}: {squad}");
    }
    assert!(game.players()[1].epoch > 4);
    assert!(System::from_json(&game.to_json().unwrap()).is_some());
}
