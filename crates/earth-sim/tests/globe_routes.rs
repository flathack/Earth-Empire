use earth_sim::globe::{
    Pose,
    settlement::camps,
    surface::Progress,
    system::{Command, CommandError, EntityKind, EntityOrder, RecordedCommand, System, replay},
};

// The atlas expedition fixture crosses a real bay on the seeded Moon.
fn coast(kind: EntityKind) -> (System, u32, Pose, Pose, Pose) {
    let game = System::standard(2, 2, 0, 15).unwrap();
    let moon = game.body(1).unwrap();
    let centre = camps(moon, 2, 8).unwrap()[7].centre;
    let start = centre.advance(25.).unwrap();
    let end = start.advance(250.).unwrap();
    let island = centre
        .turn(24. * std::f64::consts::TAU / 36.)
        .unwrap()
        .advance(948.)
        .unwrap();
    let mut snap = game.snapshot();
    let e = snap
        .entities
        .iter_mut()
        .find(|e| e.owner == Some(0) && e.kind == kind)
        .unwrap();
    e.up = start.up();
    e.forward = start.forward();
    e.body_id = 1;
    let id = e.id;
    (System::restore(snap).unwrap(), id, start, end, island)
}
fn go(id: u32, p: Pose) -> Command {
    Command::Move {
        unit_id: id,
        body_id: 1,
        target_up: p.up(),
    }
}

#[test]
fn march_crosses_sectors_on_dry_arcs_and_replays_after_save() {
    let (mut game, id, start, end, _) = coast(EntityKind::Villager);
    let initial = game.snapshot();
    let surface = game.surface(1).unwrap();
    assert_eq!(
        surface.walk_disc(start, 250., 0.35).unwrap().progress,
        Progress::Coast
    );
    let cmd = go(id, end);
    game.command(0, cmd.clone()).unwrap();
    assert!(!game.entity(id).unwrap().waypoints.is_empty());
    let first = game.address_of(id).unwrap().sector();
    let mut previous = start;
    for tick in 1..=2400 {
        game.step();
        if tick == 10 {
            assert!(!game.entity(id).unwrap().waypoints.is_empty());
            game = System::from_json(&game.to_json().unwrap()).unwrap();
        }
        let e = game.entity(id).unwrap();
        let now = e.pose(start.body()).unwrap();
        let distance = previous.distance(now).unwrap();
        assert!(distance <= 0.360001);
        let heading = start
            .body()
            .pose(previous.up(), now.up())
            .unwrap_or(previous);
        assert_eq!(
            surface.walk_disc(heading, distance, 0.35).unwrap().progress,
            Progress::Complete
        );
        previous = now;
        if e.order == EntityOrder::Idle {
            break;
        }
    }
    assert!(previous.distance(end).unwrap() < 0.11);
    assert_ne!(first, game.address_of(id).unwrap().sector());
    assert!(game.entity(id).unwrap().waypoints.is_empty());
    let log = [RecordedCommand {
        tick: 0,
        player: 0,
        command: cmd,
    }];
    assert_eq!(
        game.snapshot(),
        replay(initial, &log, game.tick()).unwrap().snapshot()
    );
}

#[test]
fn island_is_rejected_without_cancelling_previous_route_and_redirection_clears_it() {
    let (mut game, id, start, end, island) = coast(EntityKind::Villager);
    game.command(0, go(id, end)).unwrap();
    game.step();
    let before = game.snapshot();
    assert_eq!(
        game.command(0, go(id, island)),
        Err(CommandError::BlockedSite)
    );
    assert_eq!(game.snapshot(), before);
    game.command(0, go(id, start)).unwrap();
    assert!(game.entity(id).unwrap().waypoints.is_empty());
    game.step();
    assert_eq!(game.entity(id).unwrap().order, EntityOrder::Idle);
}

#[test]
fn old_save_keeps_direct_route_until_coast() {
    let (game, id, _, end, _) = coast(EntityKind::Villager);
    let mut snap = game.snapshot();
    snap.navigation = None;
    let mut game = System::restore(snap).unwrap();
    let raw = game.to_json().unwrap();
    assert!(!raw.contains("navigation") && !raw.contains("waypoints"));
    game = System::from_json(&raw).unwrap();
    game.command(0, go(id, end)).unwrap();
    assert!(game.entity(id).unwrap().waypoints.is_empty());
    for _ in 0..800 {
        game.step();
        if game.entity(id).unwrap().order == EntityOrder::Idle {
            break;
        }
    }
    assert!(
        game.entity(id)
            .unwrap()
            .pose(end.body())
            .unwrap()
            .distance(end)
            .unwrap()
            > 1.
    );
}

#[test]
fn rally_recruits_go_around_water() {
    let (mut game, id, _, end, _) = coast(EntityKind::TownCentre);
    game.command(
        0,
        Command::SetRally {
            building_id: id,
            body_id: 1,
            target_up: Some(end.up()),
        },
    )
    .unwrap();
    game.command(
        0,
        Command::Train {
            building_id: id,
            kind: EntityKind::Soldier,
        },
    )
    .unwrap();
    for _ in 0..EntityKind::Soldier.build_ticks() {
        game.step();
    }
    let new = game.entities().last().unwrap();
    assert_eq!(new.kind, EntityKind::Soldier);
    assert!(!new.waypoints.is_empty());
    let soldier = new.id;
    for _ in 0..2200 {
        game.step();
        if game.entity(soldier).unwrap().order == EntityOrder::Idle {
            break;
        }
    }
    assert!(
        game.entity(soldier)
            .unwrap()
            .pose(end.body())
            .unwrap()
            .distance(end)
            .unwrap()
            < 0.11
    );
}
