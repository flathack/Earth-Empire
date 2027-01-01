use earth_sim::globe::system::{
    Command, EntityKind, EntityOrder, System, SystemSnapshot, Transfer, replay,
};

fn trained(version: u32) -> System {
    let mut game = System::standard(42, 2, 0, 15).unwrap();
    let mut snap = game.snapshot();
    snap.version = version;
    snap.shared_economy = version != 1;
    game = System::restore(snap).unwrap();
    let town = game
        .entities()
        .iter()
        .find(|e| e.owner == Some(0) && e.kind == EntityKind::TownCentre)
        .unwrap()
        .id;
    for _ in 0..8 {
        game.command(
            0,
            Command::Train {
                building_id: town,
                kind: EntityKind::Villager,
            },
        )
        .unwrap();
    }
    let duration = game.training_ticks(EntityKind::Villager);
    replay(game.snapshot(), &[], 8 * u64::from(duration)).unwrap()
}

fn landing() -> SystemSnapshot {
    let game = System::standard(42, 2, 0, 15).unwrap();
    let site = game.dry_landing_pose(1, 0).unwrap();
    let mut snap = game.snapshot();
    for _ in 0..2 {
        let mut passengers = Vec::new();
        for _ in 0..2 {
            let i = snap
                .entities
                .iter()
                .position(|e| e.owner == Some(0) && e.kind == EntityKind::Villager)
                .unwrap();
            passengers.push(snap.entities.remove(i));
        }
        snap.transfers.push(Transfer {
            id: snap.next_transfer_id,
            owner: 0,
            from_body: 0,
            to_body: 1,
            landing_up: site.up(),
            landing_forward: site.forward(),
            total_ticks: 25,
            ticks_left: 1,
            passengers,
        });
        snap.next_transfer_id += 1;
    }
    snap
}

fn assert_free(game: &System, id: u32) {
    let unit = game.entity(id).unwrap();
    let pose = unit.pose(game.body(unit.body_id).unwrap()).unwrap();
    let radius = unit.kind.footprint();
    assert!(
        game.surface(unit.body_id)
            .unwrap()
            .walk_disc(pose, 0., radius)
            .is_some()
    );
    for e in game
        .entities()
        .iter()
        .filter(|e| e.id != id && e.body_id == unit.body_id)
    {
        assert!(
            game.surface_distance(id, e.id).unwrap() >= radius + e.kind.footprint(),
            "overlap {id} and {}",
            e.id
        );
    }
}

#[test]
fn successive_jobs_do_not_stack_at_the_exit() {
    let game = trained(System::standard(42, 2, 0, 15).unwrap().snapshot().version);
    let next = game.snapshot().next_entity_id;
    assert_eq!(
        next,
        System::standard(42, 2, 0, 15)
            .unwrap()
            .snapshot()
            .next_entity_id
            + 8
    );
    for id in next - 8..next {
        assert_free(&game, id);
    }
}

#[test]
fn simultaneous_landings_and_a_reserved_foundation_are_disjoint() {
    let mut start = landing();
    let centre = start.transfers[0].landing_up;
    let forward = start.transfers[0].landing_forward;
    let builder = start
        .entities
        .iter_mut()
        .find(|e| e.kind == EntityKind::Soldier && e.owner == Some(0))
        .unwrap();
    builder.kind = EntityKind::Villager;
    builder.body_id = 1;
    builder.up = centre;
    builder.forward = forward;
    builder.order = EntityOrder::FoundBuilding {
        granary: None,
        kind: EntityKind::TownCentre,
        target_up: centre,
        target_forward: forward,
        ticks_left: 5,
    };
    let builder_id = builder.id;
    let ids: Vec<_> = start
        .transfers
        .iter()
        .flat_map(|t| t.passengers.iter().map(|p| p.id))
        .collect();
    let mut game = System::restore(start.clone()).unwrap();
    game.step();
    assert_eq!(game.snapshot(), replay(start, &[], 1).unwrap().snapshot());
    assert!(game.transfers().is_empty());
    for id in ids {
        assert_free(&game, id);
        assert!(game.surface_distance(id, builder_id).unwrap() >= 4.35);
    }
}

#[test]
fn legacy_saves_keep_the_original_exit_and_version() {
    let snap = trained(1).snapshot();
    let game =
        System::restore(serde_json::from_slice(&serde_json::to_vec(&snap).unwrap()).unwrap())
            .unwrap();
    assert_eq!(game.snapshot().version, 1);
    let next = snap.next_entity_id;
    assert_eq!(
        game.entity(next - 1).unwrap().up,
        game.entity(next - 2).unwrap().up
    );
}

#[test]
fn blocked_arrivals_survive_reload_and_retry_without_charging_twice() {
    let mut game = System::restore(landing()).unwrap();
    let town = game
        .entities()
        .iter()
        .find(|e| e.owner == Some(0) && e.kind == EntityKind::TownCentre)
        .unwrap()
        .clone();
    game.command(
        0,
        Command::Train {
            building_id: town.id,
            kind: EntityKind::Villager,
        },
    )
    .unwrap();
    let mut snap = game.snapshot();
    snap.entities
        .iter_mut()
        .find(|e| e.id == town.id)
        .unwrap()
        .queue[0]
        .ticks_left = 1;
    let first_blocker = snap.next_entity_id;
    let t = &snap.transfers[0];
    let moon = game
        .body(1)
        .unwrap()
        .pose(t.landing_up, t.landing_forward)
        .unwrap();
    let home = town.pose(game.body(0).unwrap()).unwrap();
    for centre in [moon, home] {
        for i in 0..8 {
            let pose = centre
                .turn(f64::from(i) * std::f64::consts::FRAC_PI_4)
                .unwrap()
                .advance(4.)
                .unwrap();
            let mut blocker = town.clone();
            blocker.id = snap.next_entity_id;
            snap.next_entity_id += 1;
            blocker.kind = EntityKind::Launchpad;
            blocker.body_id = centre.body().id();
            blocker.up = pose.up();
            blocker.forward = pose.forward();
            snap.entities.push(blocker);
        }
    }
    let paid = snap.players[0].stock;
    let mut blocked = replay(snap, &[], 1).unwrap().snapshot();
    assert_eq!(blocked.transfers.len(), 2);
    assert!(
        blocked
            .transfers
            .iter()
            .all(|t| t.ticks_left == 0 && t.passengers.len() == 2)
    );
    blocked.entities.retain(|e| e.id < first_blocker);
    let restored = serde_json::from_slice(&serde_json::to_vec(&blocked).unwrap()).unwrap();
    let before = replay(restored, &[], 9).unwrap();
    assert_eq!(before.entity(town.id).unwrap().queue[0].ticks_left, 0);
    assert_eq!(before.transfers().len(), 2);
    let after = replay(before.snapshot(), &[], 10).unwrap();
    assert!(after.transfers().is_empty());
    assert!(after.entity(town.id).unwrap().queue.is_empty());
    assert_eq!(after.snapshot().players[0].stock, paid);
    assert_free(&after, blocked.next_entity_id);
    for p in blocked.transfers.iter().flat_map(|t| &t.passengers) {
        assert_free(&after, p.id);
    }
}

#[test]
fn population_stays_reserved_in_flight_and_on_the_moon() {
    let base = System::standard(42, 2, 0, 15).unwrap();
    assert!(base.population(0).is_none());
    assert!(base.clone().with_world_limit(99).is_none());
    let mut game = System::restore(landing())
        .unwrap()
        .with_world_limit(0)
        .unwrap();
    let expected = base
        .entities()
        .iter()
        .filter(|e| e.owner == Some(0) && e.kind.is_mobile())
        .count();
    let before = game.population(0).unwrap();
    assert_eq!((before.active, before.capacity), (expected, 200));
    for _ in 0..3 {
        game.step()
    }
    assert!(game.transfers().is_empty());
    assert_eq!(game.population(0).unwrap().active, expected);
}

#[test]
fn population_limits_batch_before_payment_and_cancel_releases_one_slot() {
    use earth_sim::globe::system::{CommandError, JobKind};
    let mut snap = System::standard(42, 2, 0, 15)
        .unwrap()
        .with_shared_sites(true)
        .unwrap()
        .with_world_limit(100)
        .unwrap()
        .snapshot();
    let unit = snap
        .entities
        .iter()
        .find(|e| e.owner == Some(0) && e.kind == EntityKind::Villager)
        .unwrap()
        .clone();
    let initial = snap
        .entities
        .iter()
        .filter(|e| e.owner == Some(0) && e.kind.is_mobile())
        .count();
    for _ in initial..48 {
        let mut next = unit.clone();
        next.id = snap.next_entity_id;
        snap.next_entity_id += 1;
        snap.entities.push(next);
    }
    let mut game = System::restore(snap).unwrap();
    let site = |kind| {
        game.entities()
            .iter()
            .find(|e| e.owner == Some(0) && e.kind == kind)
            .unwrap()
            .id
    };
    let town = site(EntityKind::TownCentre);
    let barracks = site(EntityKind::Barracks);
    let stock = game.players()[0].stock;
    let mut single = game.clone();
    single
        .command(
            0,
            Command::Train {
                building_id: town,
                kind: EntityKind::Villager,
            },
        )
        .unwrap();
    game.command(
        0,
        Command::TrainFive {
            building_id: town,
            kind: EntityKind::Villager,
        },
    )
    .unwrap();
    let pop = game.population(0).unwrap();
    assert_eq!(
        (pop.active, pop.reserved, pop.capacity, pop.free),
        (48, 2, 50, 0)
    );
    assert_eq!(
        stock.food - game.players()[0].stock.food,
        2 * (stock.food - single.players()[0].stock.food)
    );
    let hash = game.sim_hash();
    let recruit = Command::Train {
        building_id: barracks,
        kind: EntityKind::Soldier,
    };
    assert_eq!(
        game.command(0, recruit.clone()),
        Err(CommandError::PopulationFull)
    );
    assert_eq!(game.sim_hash(), hash);
    game.command(
        0,
        Command::CancelJob {
            building_id: town,
            index: 1,
            length: 2,
            kind: JobKind::Villager,
            seen_tick: 0,
        },
    )
    .unwrap();
    assert_eq!(game.players()[0].stock, single.players()[0].stock);
    assert_eq!(game.population(0).unwrap().free, 1);
    game.command(0, recruit).unwrap();
    assert_eq!(game.population(0).unwrap().free, 0);
    assert!(game.population(1).unwrap().free > 0);
}
