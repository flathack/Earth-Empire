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

fn logging_site(isolated: bool) -> (System, u32, Command, Pose) {
    let (_, _, start, end, island) = coast(EntityKind::Villager);
    let mut snap = System::standard(2, 2, 0, 14).unwrap().snapshot();
    let mut place = |kind, pose: Pose| {
        let e = snap
            .entities
            .iter_mut()
            .find(|e| e.kind == kind && e.body_id == 0 && e.owner.unwrap_or(0) == 0)
            .unwrap();
        e.body_id = 1;
        e.up = pose.up();
        e.forward = pose.forward();
        if kind == EntityKind::Tree {
            e.hp = 13;
        }
        e.id
    };
    let unit_id = place(EntityKind::Villager, start);
    place(EntityKind::TownCentre, start);
    let resource_id = place(EntityKind::Tree, if isolated { island } else { end });
    (
        System::restore(snap).unwrap(),
        unit_id,
        Command::Gather {
            unit_id,
            resource_id,
        },
        end,
    )
}

#[test]
fn logging_round_trip_delivers_full_and_partial_loads_after_restart() {
    let (mut game, id, cmd, _) = logging_site(false);
    let initial = game.snapshot();
    let wood = game.players()[0].stock.wood;
    game.command(0, cmd.clone()).unwrap();
    assert!(!game.entity(id).unwrap().waypoints.is_empty());
    let mut restarted = false;
    for _ in 0..6000 {
        game.step();
        let worker = game.entity(id).unwrap();
        if worker.order == EntityOrder::Idle {
            break;
        }
        if !restarted && worker.carry == 10 {
            assert!(!worker.waypoints.is_empty());
            game = System::from_json(&game.to_json().unwrap()).unwrap();
            restarted = true;
        }
    }
    assert!(restarted);
    assert_eq!(game.players()[0].stock.wood, wood + 13);
    assert_eq!(game.entity(id).unwrap().carry, 0);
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
fn island_jobs_preserve_route_and_stock_and_old_workers_go_direct() {
    let (mut game, id, cmd, end) = logging_site(true);
    game.command(0, go(id, end)).unwrap();
    let before = game.snapshot();
    assert!(game.command(0, cmd.clone()).is_err());
    let (_, _, _, _, island) = coast(EntityKind::Villager);
    assert!(
        game.command(
            0,
            Command::FoundBuilding {
                builder_id: id,
                kind: EntityKind::Barracks,
                body_id: 1,
                target_up: island.up(),
                target_forward: island.forward()
            }
        )
        .is_err()
    );
    assert_eq!(game.snapshot(), before);
    let mut legacy = before;
    legacy.navigation = Some(1);
    let mut old = System::restore(legacy).unwrap();
    old.command(0, cmd).unwrap();
    assert!(old.entity(id).unwrap().waypoints.is_empty());
}

#[test]
fn builder_takes_land_route_and_finishes_after_reload() {
    let (mut game, id, cmd, end) = logging_site(false);
    game.command(0, cmd).unwrap();
    let site = end.advance(12.).unwrap();
    game.command(
        0,
        Command::FoundBuilding {
            builder_id: id,
            kind: EntityKind::Barracks,
            body_id: 1,
            target_up: site.up(),
            target_forward: site.forward(),
        },
    )
    .unwrap();
    assert!(!game.entity(id).unwrap().waypoints.is_empty());
    game = System::from_json(&game.to_json().unwrap()).unwrap();
    for _ in 0..2500 {
        game.step();
        if game.entity(id).unwrap().order == EntityOrder::Idle {
            break;
        }
    }
    assert!(
        game.entities()
            .iter()
            .any(|e| e.kind == EntityKind::Barracks
                && e.body_id == 1
                && e.pose(site.body()).unwrap().distance(site).unwrap() < 0.01)
    );
}

// A scout across the bay provides team vision for the attacking soldier.
fn skirmish(isolated: bool) -> (System, u32, u32, u32, Pose, Pose) {
    let (game, unit, start, end, island) = coast(EntityKind::Soldier);
    let mut snap = game.snapshot();
    let goal = if isolated { island } else { end };
    let mut place = |seat, kind| {
        let entity = snap
            .entities
            .iter_mut()
            .find(|e| e.owner == Some(seat) && e.kind == kind)
            .unwrap();
        entity.up = goal.up();
        entity.forward = goal.forward();
        entity.body_id = 1;
        entity.id
    };
    let scout = place(0, EntityKind::TownCentre);
    let enemy = place(1, EntityKind::Villager);
    (
        System::restore(snap).unwrap(),
        unit,
        enemy,
        scout,
        start,
        end,
    )
}

fn attack(unit_id: u32, target_id: u32) -> Command {
    Command::Attack { unit_id, target_id }
}

#[test]
fn soldier_rounds_bay_tracks_moving_target_and_replays_after_save() {
    let (mut game, id, enemy, _, _, end) = skirmish(false);
    let initial = game.snapshot();
    let log = [
        RecordedCommand {
            tick: 0,
            player: 0,
            command: attack(id, enemy),
        },
        RecordedCommand {
            tick: 10,
            player: 1,
            command: go(enemy, end.advance(12.).unwrap()),
        },
    ];
    game.command(0, log[0].command.clone()).unwrap();
    assert!(!game.entity(id).unwrap().waypoints.is_empty());
    let mut hit = false;
    for tick in 0..2500 {
        if tick == 10 {
            game.command(1, log[1].command.clone()).unwrap();
        }
        if tick == 60 {
            let EntityOrder::Attack {
                aim_up: Some(aim), ..
            } = game.entity(id).unwrap().order
            else {
                panic!("lost target")
            };
            assert_ne!(aim, end.up());
            game = System::from_json(&game.to_json().unwrap()).unwrap();
        }
        let hp = game.entity(enemy).map(|e| e.hp);
        game.step();
        if let Some(old) = hp
            && let Some(target) = game.entity(enemy)
            && target.hp < old
        {
            let soldier = game.entity(id).unwrap();
            assert!(
                game.surface_distance(id, enemy).unwrap()
                    <= soldier.attack_range() + target.kind.footprint()
            );
            assert!(soldier.waypoints.is_empty());
            hit = true;
        }
        if game.entity(id).unwrap().order == EntityOrder::Idle {
            break;
        }
    }
    assert!(hit && game.entity(enemy).is_none());
    assert_eq!(game.entity(id).unwrap().order, EntityOrder::Idle);
    assert_eq!(
        game.snapshot(),
        replay(initial, &log, game.tick()).unwrap().snapshot()
    );
}

#[test]
fn hidden_enemy_leaves_only_the_last_known_land_route() {
    let (mut game, id, enemy, scout, _, end) = skirmish(false);
    game.command(0, attack(id, enemy)).unwrap();
    let mut snap = game.snapshot();
    snap.entities.retain(|e| e.id != scout);
    let mut game = System::restore(snap).unwrap();
    assert!(!game.visible_entities(0, 1).contains(&enemy));
    game.command(1, go(enemy, end.advance(12.).unwrap()))
        .unwrap();
    game.step();
    let soldier = game.entity(id).unwrap();
    assert_eq!(
        soldier.order,
        EntityOrder::MoveTo {
            target_up: end.up()
        }
    );
    assert!(!soldier.waypoints.is_empty());
    for _ in 0..2200 {
        game.step();
        if game.entity(id).unwrap().order == EntityOrder::Idle {
            break;
        }
    }
    let here = game.entity(id).unwrap().pose(end.body()).unwrap();
    assert!(here.distance(end).unwrap() < 0.1);
    assert_eq!(
        game.entity(enemy).unwrap().hp,
        EntityKind::Villager.max_hp()
    );
}

#[test]
fn unreachable_attack_preserves_march_and_legacy_attacks_remain_direct() {
    let (mut game, id, enemy, _, _, end) = skirmish(true);
    game.command(0, go(id, end)).unwrap();
    let before = game.snapshot();
    assert_eq!(
        game.command(0, attack(id, enemy)),
        Err(CommandError::BlockedSite)
    );
    assert_eq!(before, game.snapshot());
    let mut old = before;
    old.navigation = Some(2);
    let mut legacy = System::restore(old).unwrap();
    legacy.command(0, attack(id, enemy)).unwrap();
    assert!(legacy.entity(id).unwrap().waypoints.is_empty());
    let raw = legacy.to_json().unwrap();
    assert!(!raw.contains("aim_up"));
    assert_eq!(
        System::from_json(&raw).unwrap().snapshot(),
        legacy.snapshot()
    );
    let mut invalid = legacy.snapshot();
    invalid.navigation = Some(3);
    assert!(System::restore(invalid).is_none());
}

// Cross the dry centre of a lunar camp. No other observer is on this moon.
fn foundation_lane() -> (System, u32, Pose, Pose) {
    let (_, _, start, _, _) = coast(EntityKind::Villager);
    let mut snap = System::standard(2, 2, 0, 14).unwrap().snapshot();
    let unit = snap
        .entities
        .iter_mut()
        .find(|e| e.owner == Some(0) && e.kind == EntityKind::Villager)
        .unwrap();
    unit.body_id = 1;
    unit.up = start.up();
    unit.forward = start.forward();
    let id = unit.id;
    let game = System::restore(snap).unwrap();
    let centre = start
        .turn(std::f64::consts::PI)
        .unwrap()
        .advance(25.)
        .unwrap();
    let end = centre.advance(18.).unwrap();
    (game, id, centre, end)
}
fn foundation(game: &System, owner: u8, kind: EntityKind, at: Pose) -> System {
    let mut snap = game.snapshot();
    let mut site = snap
        .entities
        .iter()
        .find(|e| e.kind == EntityKind::TownCentre)
        .unwrap()
        .clone();
    site.id = snap.next_entity_id;
    snap.next_entity_id += 1;
    site.owner = Some(owner);
    site.kind = kind;
    site.hp = kind.max_hp();
    site.max_hp = site.hp;
    site.order = EntityOrder::Idle;
    site.up = at.up();
    site.forward = at.forward();
    site.body_id = 1;
    snap.entities.push(site);
    System::restore(snap).unwrap()
}
fn finish_lane(game: &mut System, id: u32, end: Pose, sites: &[(Pose, f64)]) {
    for _ in 0..250 {
        game.step();
        let e = game.entity(id).unwrap();
        let pose = e.pose(end.body()).unwrap();
        for &(site, radius) in sites {
            assert!(pose.distance(site).unwrap() >= radius + 0.35 - 1e-7);
        }
        if e.order == EntityOrder::Idle {
            assert!(pose.distance(end).unwrap() < 0.11);
            return;
        }
    }
    panic!("failed to reach the far side of the lane");
}

#[test]
fn foundations_redirect_and_replay_but_old_marches_are_unchanged() {
    let (base, id, centre, end) = foundation_lane();
    for kind in [
        EntityKind::TownCentre,
        EntityKind::Barracks,
        EntityKind::Launchpad,
    ] {
        let mut game = foundation(&base, 0, kind, centre);
        let mut initial = game.snapshot();
        game.command(0, go(id, end)).unwrap();
        assert!(!game.entity(id).unwrap().waypoints.is_empty());
        game.step();
        game = System::from_json(&game.to_json().unwrap()).unwrap();
        finish_lane(&mut game, id, end, &[(centre, kind.footprint())]);
        let log = [RecordedCommand {
            tick: 0,
            player: 0,
            command: go(id, end),
        }];
        assert_eq!(
            game.snapshot(),
            replay(initial.clone(), &log, game.tick())
                .unwrap()
                .snapshot()
        );
        game.command(0, go(id, centre)).unwrap();
        for _ in 0..80 {
            game.step();
        }
        let e = game.entity(id).unwrap();
        assert_eq!(e.order, EntityOrder::Idle);
        let gap = e.pose(centre.body()).unwrap().distance(centre).unwrap() - kind.footprint();
        assert!((0.35..0.45).contains(&gap));
        initial.navigation = Some(3);
        let mut legacy = System::restore(initial).unwrap();
        legacy.command(0, go(id, end)).unwrap();
        assert!(legacy.entity(id).unwrap().waypoints.is_empty());
    }
}

#[test]
fn invisible_or_new_construction_changes_only_an_approaching_march() {
    let (mut base, id, centre, end) = foundation_lane();
    let mut hidden = foundation(&base, 1, EntityKind::TownCentre, centre);
    base.command(0, go(id, end)).unwrap();
    hidden.command(0, go(id, end)).unwrap();
    assert_eq!(base.entity(id), hidden.entity(id));
    for _ in 0..20 {
        base.step();
        hidden.step();
        assert_eq!(base.entity(id), hidden.entity(id));
    }
    let mut late = foundation(&base, 0, EntityKind::TownCentre, centre);
    for game in [&mut late, &mut hidden] {
        finish_lane(game, id, end, &[(centre, 4.)]);
    }
}

#[test]
fn a_person_fits_through_an_eighty_centimetre_gap_but_not_sixty() {
    let (base, id, centre, end) = foundation_lane();
    for width in [0.8, 0.6] {
        let side = |sign: f64| {
            centre
                .turn(sign * std::f64::consts::FRAC_PI_2)
                .unwrap()
                .advance(4. + width / 2.)
                .unwrap()
        };
        let a = side(-1.);
        let b = side(1.);
        let mut game = foundation(
            &foundation(&base, 0, EntityKind::TownCentre, a),
            0,
            EntityKind::TownCentre,
            b,
        );
        game.command(0, go(id, end)).unwrap();
        assert_eq!(game.entity(id).unwrap().waypoints.is_empty(), width > 0.7);
        finish_lane(&mut game, id, end, &[(a, 4.), (b, 4.)]);
    }
}

fn squad() -> (System, Vec<u32>, Pose) {
    let (game, first, centre, _) = foundation_lane();
    let mut snap = game.snapshot();
    let mut ids = vec![first];
    for e in snap
        .entities
        .iter_mut()
        .filter(|e| e.owner == Some(0) && e.body_id == 0 && e.kind.is_mobile())
        .take(3)
    {
        ids.push(e.id);
        let start = centre.advance(ids.len() as f64 + 7.).unwrap();
        e.up = start.up();
        e.forward = start.forward();
        e.body_id = 1;
    }
    assert_eq!(ids.len(), 4);
    (System::restore(snap).unwrap(), ids, centre)
}

#[test]
fn formation_commands_reach_distinct_slots_and_replay_after_restart() {
    use earth_sim::globe::field::{Formation, formation_slots};
    for formation in [Formation::Line, Formation::Wedge, Formation::Box] {
        let (mut game, ids, dest) = squad();
        let initial = game.snapshot();
        let command = Command::MoveGroup {
            unit_ids: ids.clone(),
            body_id: 1,
            target_up: dest.up(),
            target_forward: dest.forward(),
            formation,
        };
        game.command(0, command.clone()).unwrap();
        for tick in 0..110 {
            game.step();
            if tick == 10 {
                game = System::from_json(&game.to_json().unwrap()).unwrap();
            }
        }
        let slots = formation_slots(dest, formation, ids.len(), 1.8).unwrap();
        for (id, slot) in ids.iter().zip(slots) {
            let e = game.entity(*id).unwrap();
            assert_eq!(e.order, EntityOrder::Idle);
            assert!(e.pose(dest.body()).unwrap().distance(slot).unwrap() < 0.11);
        }
        let log = [RecordedCommand {
            tick: 0,
            player: 0,
            command,
        }];
        assert_eq!(
            replay(initial, &log, game.tick()).unwrap().snapshot(),
            game.snapshot()
        );
    }
}

#[test]
fn group_orders_are_atomic_for_foreign_duplicate_or_obstructed_slots() {
    use earth_sim::globe::field::{Formation, formation_slots};
    let (game, ids, dest) = squad();
    let slots = formation_slots(dest, Formation::Line, 4, 1.8).unwrap();
    // Only the last slot is inside this foundation.
    let last = slots[3]
        .turn(std::f64::consts::FRAC_PI_2)
        .unwrap()
        .advance(3.5)
        .unwrap();
    let mut game = foundation(&game, 0, EntityKind::TownCentre, last);
    game.command(0, go(ids[0], dest.advance(5.).unwrap()))
        .unwrap();
    let before = game.snapshot();
    let enemy = game
        .entities()
        .iter()
        .find(|e| e.owner == Some(1) && e.kind.is_mobile())
        .unwrap()
        .id;
    let home = game
        .entities()
        .iter()
        .find(|e| e.owner == Some(0) && e.body_id == 0 && e.kind.is_mobile())
        .unwrap()
        .id;
    let cmd = |unit_ids| Command::MoveGroup {
        unit_ids,
        body_id: 1,
        target_up: dest.up(),
        target_forward: dest.forward(),
        formation: Formation::Line,
    };
    for (group, reason) in [
        (vec![ids[0], enemy], CommandError::NotOwned),
        (vec![ids[0], home], CommandError::WrongBody),
        (vec![ids[0]; 2], CommandError::InvalidUnit),
        (vec![ids[0]; 13], CommandError::InvalidUnit),
        (ids.clone(), CommandError::BlockedSite),
    ] {
        assert_eq!(game.command(0, cmd(group)), Err(reason));
        assert_eq!(game.snapshot(), before);
    }
    let mut legacy = before;
    legacy.navigation = Some(3);
    let mut old = System::restore(legacy).unwrap();
    assert_eq!(old.formation_limit(), 0);
    assert_eq!(old.command(0, cmd(ids)), Err(CommandError::InvalidUnit));
}

#[test]
fn shared_attack_keeps_all_jobs_on_rejection_and_replays_after_save() {
    let (game, ids, centre) = squad();
    let mut initial = game.snapshot();
    let target = initial
        .entities
        .iter_mut()
        .find(|e| e.owner == Some(1) && e.kind == EntityKind::Soldier)
        .unwrap();
    target.body_id = 1;
    target.up = centre.up();
    target.forward = centre.forward();
    let enemy = target.id;
    let mut game = System::restore(initial.clone()).unwrap();
    let group = |unit_ids, target_id| Command::AttackGroup {
        unit_ids,
        target_id,
    };
    let cmd = group(ids.clone(), enemy);
    game.command(0, cmd.clone()).unwrap();
    for &id in &ids {
        assert!(
            matches!(game.entity(id).unwrap().order, EntityOrder::Attack{target_id,..} if target_id==enemy)
        );
    }
    let mut halted = System::restore(game.snapshot()).unwrap();
    let hp = halted.entity(enemy).unwrap().hp;
    halted
        .command(
            0,
            Command::Stop {
                unit_ids: ids.clone(),
                body_id: 1,
            },
        )
        .unwrap();
    for _ in 0..100 {
        halted.step();
    }
    assert_eq!(halted.entity(enemy).unwrap().hp, hp);
    for id in &ids {
        let unit = halted.entity(*id).unwrap();
        assert_eq!(unit.order, EntityOrder::Idle);
        assert!(unit.waypoints.is_empty());
        assert_eq!(unit.up, game.entity(*id).unwrap().up);
    }
    let before = game.snapshot();
    for bad in [
        group(vec![ids[0]], enemy),
        group(vec![ids[0], ids[0]], enemy),
        group(vec![ids[0], enemy], enemy),
        group(ids.clone(), ids[0]),
        group(vec![ids[0], u32::MAX], enemy),
        group(vec![ids[0]; 13], enemy),
    ] {
        assert!(game.command(0, bad).is_err());
        assert_eq!(before, game.snapshot());
    }
    for tick in 0..400 {
        if tick == 5 {
            game = System::from_json(&game.to_json().unwrap()).unwrap();
        }
        game.step();
        if game.entity(enemy).is_none() {
            break;
        }
    }
    assert!(game.entity(enemy).is_none());
    let log = [RecordedCommand {
        tick: 0,
        player: 0,
        command: cmd,
    }];
    assert_eq!(
        replay(initial, &log, game.tick()).unwrap().snapshot(),
        game.snapshot()
    );
}

#[test]
fn unreachable_second_attacker_does_not_redirect_first() {
    let (game, far, enemy, _, _, _) = skirmish(true);
    let mut snapshot = game.snapshot();
    let target = game.entity(enemy).unwrap();
    let near = snapshot
        .entities
        .iter_mut()
        .find(|e| e.owner == Some(0) && e.kind == EntityKind::Villager)
        .unwrap();
    near.up = target.up;
    near.forward = target.forward;
    near.body_id = target.body_id;
    let id = near.id;
    let mut state = System::restore(snapshot).unwrap();
    let before = state.snapshot();
    assert_eq!(
        state.command(
            0,
            Command::AttackGroup {
                unit_ids: vec![id, far],
                target_id: enemy
            }
        ),
        Err(CommandError::BlockedSite)
    );
    assert_eq!(state.snapshot(), before);
    state.command(0, attack(id, enemy)).unwrap();
}

#[test]
fn crew_delivers_old_cargo_then_shares_finite_tree_and_replays() {
    let (game, first, cmd, end) = logging_site(false);
    let Command::Gather { resource_id, .. } = cmd else {
        unreachable!()
    };
    let mut snap = game.snapshot();
    let start = game.entity(first).unwrap();
    let other = snap
        .entities
        .iter_mut()
        .find(|e| e.owner == Some(0) && e.kind == EntityKind::Villager && e.id != first)
        .unwrap();
    other.body_id = start.body_id;
    other.up = start.up;
    other.forward = start.forward;
    other.carry = 3;
    other.cargo = Some((EntityKind::Gold, resource_id + 1));
    let second = other.id;
    let mut game = System::restore(snap).unwrap();
    game.command(0, go(first, end)).unwrap();
    let initial = game.snapshot();
    let group = |ids| Command::GatherGroup {
        unit_ids: ids,
        resource_id,
    };
    let soldier = game
        .entities()
        .iter()
        .find(|e| e.owner == Some(0) && e.kind == EntityKind::Soldier)
        .unwrap()
        .id;
    let foreign = game
        .entities()
        .iter()
        .find(|e| e.owner == Some(1) && e.kind == EntityKind::Villager)
        .unwrap()
        .id;
    for ids in [
        vec![first],
        vec![first, first],
        vec![first, foreign],
        vec![first, soldier],
        vec![first, u32::MAX],
        vec![first; 13],
    ] {
        assert!(game.command(0, group(ids)).is_err());
        assert_eq!(initial, game.snapshot());
    }
    let command = group(vec![first, second]);
    game.command(0, command.clone()).unwrap();
    assert!(matches!(
        game.entity(second).unwrap().order,
        EntityOrder::ReturnResource { .. }
    ));
    game = System::from_json(&game.to_json().unwrap()).unwrap();
    game.step();
    assert!(matches!(
        game.entity(second).unwrap().order,
        EntityOrder::Gather { .. }
    ));
    for _ in 0..6000 {
        game.step();
        if [first, second]
            .iter()
            .all(|&id| game.entity(id).unwrap().order == EntityOrder::Idle)
        {
            break;
        }
    }
    let stock = &game.players()[0].stock;
    assert_eq!(stock.gold, initial.players[0].stock.gold + 3);
    assert_eq!(stock.wood, initial.players[0].stock.wood + 13);
    let log = [RecordedCommand {
        tick: 0,
        player: 0,
        command,
    }];
    assert_eq!(
        game.snapshot(),
        replay(initial, &log, game.tick()).unwrap().snapshot()
    );
}

#[test]
fn abandoned_foundation_returns_only_unused_material_and_replays() {
    let (mut game, id, gather, end) = logging_site(false);
    let initial = game.snapshot();
    let site = end.advance(12.).unwrap();
    let kind = EntityKind::Barracks;
    let build = Command::FoundBuilding {
        builder_id: id,
        kind,
        body_id: 1,
        target_up: site.up(),
        target_forward: site.forward(),
    };
    let cancel = |seen_tick| Command::CancelBuilding {
        builder_id: id,
        kind,
        seen_tick,
    };
    let wood = game.players()[0].stock.wood;
    game.command(0, build.clone()).unwrap();
    let pending = game.snapshot();
    assert_eq!(game.players()[0].stock.wood, wood - 225);
    assert!(game.command(0, build.clone()).is_err());
    assert!(game.command(1, cancel(0)).is_err());
    assert!(game.command(0, cancel(1)).is_err());
    assert_eq!(game.snapshot(), pending);
    for cmd in [cancel(0), go(id, end), gather] {
        let mut copy = System::restore(pending.clone()).unwrap();
        copy.command(0, cmd).unwrap();
        assert_eq!(copy.players()[0].stock.wood, wood);
        assert!(copy.command(0, cancel(0)).is_err());
        assert_eq!(copy.players()[0].stock.wood, wood);
        copy.command(0, build.clone()).unwrap();
    }
    let mut legacy = pending;
    legacy.navigation = Some(4);
    let mut old = System::restore(legacy).unwrap();
    assert!(old.command(0, cancel(0)).is_err());
    old.command(0, go(id, end)).unwrap();
    assert_eq!(old.players()[0].stock.wood, wood - 225);

    for _ in 0..2500 {
        game.step();
        if matches!(
            game.entity(id).unwrap().order,
            EntityOrder::FoundBuilding { ticks_left: 45, .. }
        ) {
            break;
        }
    }
    let mut game = System::from_json(&game.to_json().unwrap()).unwrap();
    assert_eq!(
        game.construction_refund(game.entity(id).unwrap())
            .unwrap()
            .wood,
        112
    );
    let tick = game.tick();
    game.command(0, cancel(tick)).unwrap();
    assert_eq!(game.players()[0].stock.wood, wood - 113);
    assert_eq!(game.entity(id).unwrap().order, EntityOrder::Idle);
    assert!(game.entity(id).unwrap().waypoints.is_empty());
    let log = [
        RecordedCommand {
            tick: 0,
            player: 0,
            command: build,
        },
        RecordedCommand {
            tick,
            player: 0,
            command: cancel(tick),
        },
    ];
    game.step();
    assert_eq!(
        game.snapshot(),
        replay(initial, &log, tick + 1).unwrap().snapshot()
    );
}

#[test]
fn group_releases_two_foundations_only_after_all_routes_succeed() {
    use earth_sim::globe::field::Formation;
    let (mut game, ids, dest) = squad();
    let before = game.players()[0].stock;
    for (builder_id, kind, distance) in [
        (ids[0], EntityKind::Barracks, 10.),
        (ids[1], EntityKind::TownCentre, 26.),
    ] {
        let site = dest.advance(distance).unwrap();
        game.command(
            0,
            Command::FoundBuilding {
                builder_id,
                kind,
                body_id: 1,
                target_up: site.up(),
                target_forward: site.forward(),
            },
        )
        .unwrap();
    }
    let pending = game.snapshot();
    assert_eq!(game.players()[0].stock.wood, before.wood - 425);
    assert_eq!(game.players()[0].stock.stone, before.stone - 100);
    let march = |unit_ids| Command::MoveGroup {
        unit_ids,
        body_id: 1,
        target_up: dest.up(),
        target_forward: dest.forward(),
        formation: Formation::Line,
    };
    assert!(
        game.command(0, march(vec![ids[0], ids[1], u32::MAX]))
            .is_err()
    );
    assert_eq!(game.snapshot(), pending);
    for _ in 0..2 {
        game.command(0, march(ids.clone())).unwrap();
        assert_eq!(game.players()[0].stock, before);
    }
}

#[test]
fn stop_returning_worker_keeps_cargo_and_position_across_reload_and_replay() {
    let (mut game, id, gather, _) = logging_site(false);
    game.command(0, gather.clone()).unwrap();
    for _ in 0..3000 {
        game.step();
        if game.entity(id).unwrap().carry == 10 {
            break;
        }
    }
    let initial = game.snapshot();
    let worker = game.entity(id).unwrap();
    let (up, cargo) = (worker.up, worker.cargo);
    assert!(matches!(worker.order, EntityOrder::ReturnResource { .. }));
    assert!(!worker.waypoints.is_empty());
    let stop = Command::Stop {
        unit_ids: vec![id],
        body_id: 1,
    };
    let mut legacy = initial.clone();
    legacy.navigation = Some(4);
    assert!(
        System::restore(legacy)
            .unwrap()
            .command(0, stop.clone())
            .is_err()
    );
    let log = [RecordedCommand {
        tick: game.tick(),
        player: 0,
        command: stop.clone(),
    }];
    game.command(0, stop).unwrap();
    let mut game = System::from_json(&game.to_json().unwrap()).unwrap();
    for _ in 0..50 {
        game.step();
    }
    let worker = game.entity(id).unwrap();
    assert_eq!(worker.order, EntityOrder::Idle);
    assert_eq!(worker.up, up);
    assert_eq!(worker.cargo, cargo);
    assert_eq!(worker.carry, 10);
    assert!(worker.waypoints.is_empty());
    assert_eq!(
        game.snapshot(),
        replay(initial, &log, game.tick()).unwrap().snapshot()
    );
    let wood = game.players()[0].stock.wood;
    game.command(0, gather).unwrap();
    for _ in 0..6000 {
        game.step();
        if game.entity(id).unwrap().order == EntityOrder::Idle {
            break;
        }
    }
    assert_eq!(game.players()[0].stock.wood, wood + 13);
}

#[test]
fn stop_group_is_atomic_and_refunds_the_builder_once() {
    let (mut game, ids, dest) = squad();
    let stock = game.players()[0].stock;
    let site = dest.advance(10.).unwrap();
    game.command(
        0,
        Command::FoundBuilding {
            builder_id: ids[0],
            kind: EntityKind::Barracks,
            body_id: 1,
            target_up: site.up(),
            target_forward: site.forward(),
        },
    )
    .unwrap();
    game.command(0, go(ids[1], dest)).unwrap();
    let pending = game.snapshot();
    let stop = |unit_ids| Command::Stop {
        unit_ids,
        body_id: 1,
    };
    let guest = game
        .entities()
        .iter()
        .find(|e| e.owner == Some(1))
        .unwrap()
        .id;
    for invalid in [
        vec![],
        vec![ids[0], guest],
        vec![ids[0], ids[0]],
        vec![ids[0], u32::MAX],
        vec![ids[0]; 13],
    ] {
        assert!(game.command(0, stop(invalid)).is_err());
        assert_eq!(game.snapshot(), pending);
    }
    for _ in 0..2 {
        game.command(0, stop(ids.clone())).unwrap();
        assert_eq!(game.players()[0].stock, stock);
        assert!(
            ids.iter()
                .all(|&id| game.entity(id).unwrap().order == EntityOrder::Idle)
        );
    }
}

#[test]
fn one_off_delivery_respects_destination_and_never_resumes_after_reload() {
    let (game, first, cmd, end) = logging_site(false);
    let Command::Gather { resource_id, .. } = cmd else {
        unreachable!()
    };
    let (_, _, start, _, island) = coast(EntityKind::Villager);
    let game = foundation(&game, 0, EntityKind::TownCentre, island);
    let blocked = game.entities().last().unwrap().id;
    let game = foundation(&game, 1, EntityKind::TownCentre, end.advance(30.).unwrap());
    let foreign = game.entities().last().unwrap().id;
    let home = game
        .entities()
        .iter()
        .find(|e| {
            e.owner == Some(0)
                && e.body_id == 1
                && e.kind == EntityKind::TownCentre
                && e.id != blocked
        })
        .unwrap()
        .id;
    let mut snap = game.snapshot();
    let mut ids = Vec::new();
    for (i, e) in snap
        .entities
        .iter_mut()
        .filter(|e| e.owner == Some(0) && e.kind == EntityKind::Villager)
        .take(3)
        .enumerate()
    {
        ids.push(e.id);
        let pose = if i == 0 { end } else { start };
        e.up = pose.up();
        e.forward = pose.forward();
        e.body_id = 1;
        if i < 2 {
            e.carry = 3 + i as u32;
            e.carry_wood = i == 0;
            e.cargo = Some((
                if i == 0 {
                    EntityKind::Tree
                } else {
                    EntityKind::Gold
                },
                resource_id,
            ));
        }
    }
    assert_eq!(ids[0], first);
    let mut game = System::restore(snap).unwrap();
    game.command(0, go(ids[2], end)).unwrap();
    let initial = game.snapshot();
    let deliver = |depot_id| Command::Deliver {
        unit_ids: ids.clone(),
        body_id: 1,
        depot_id,
    };
    for depot in [foreign, blocked, resource_id, u32::MAX] {
        assert!(game.command(0, deliver(Some(depot))).is_err());
        assert_eq!(game.snapshot(), initial);
    }
    for target in [None, Some(home)] {
        let mut game = System::restore(initial.clone()).unwrap();
        let command = deliver(target);
        game.command(0, command.clone()).unwrap();
        assert_eq!(
            game.entity(first).unwrap().order,
            EntityOrder::ReturnResource { depot_id: home }
        );
        assert!(!game.entity(first).unwrap().waypoints.is_empty());
        assert!(matches!(
            game.entity(ids[2]).unwrap().order,
            EntityOrder::MoveTo { .. }
        ));
        game = System::from_json(&game.to_json().unwrap()).unwrap();
        for _ in 0..2500 {
            game.step();
            if game.entity(first).unwrap().order == EntityOrder::Idle {
                break;
            }
        }
        let stock = game.players()[0].stock;
        assert_eq!(stock.wood, initial.players[0].stock.wood + 3);
        assert_eq!(stock.gold, initial.players[0].stock.gold + 4);
        for &id in &ids[..2] {
            let worker = game.entity(id).unwrap();
            assert_eq!(worker.order, EntityOrder::Idle);
            assert_eq!(worker.cargo, None);
        }
        assert!(game.command(0, deliver(target)).is_err());
        let log = [RecordedCommand {
            tick: 0,
            player: 0,
            command,
        }];
        assert_eq!(
            game.snapshot(),
            replay(initial.clone(), &log, game.tick())
                .unwrap()
                .snapshot()
        );
    }
}

#[test]
fn continuous_harvest_handles_competing_workers_and_replays_in_both_start_modes() {
    use EntityKind::*;
    for epoch in [1, 15] {
        let mut snap = System::standard(42, 2, 0, epoch)
            .unwrap()
            .continuous_harvest()
            .snapshot();
        let town = snap
            .entities
            .iter()
            .find(|e| e.owner == Some(0) && e.kind == TownCentre)
            .unwrap()
            .clone();
        let mut workers = vec![];
        for worker in snap
            .entities
            .iter_mut()
            .filter(|e| e.owner == Some(0) && e.kind == Villager)
            .take(2)
        {
            worker.up = town.up;
            worker.forward = town.forward;
            workers.push(worker.id);
        }
        let mut trees = vec![];
        for tree in snap
            .entities
            .iter_mut()
            .filter(|e| e.kind == Tree && e.body_id == 0)
            .take(3)
        {
            tree.up = town.up;
            tree.forward = town.forward;
            tree.hp = if trees.is_empty() { 3 } else { 100 };
            trees.push(tree.id);
        }
        let mut game = System::restore(snap.clone()).unwrap();
        let cmd = Command::GatherGroup {
            unit_ids: workers.clone(),
            resource_id: trees[0],
        };
        game.command(0, cmd.clone()).unwrap();
        for _ in 0..4 {
            game.step()
        }
        assert!(game.entity(trees[0]).is_none());
        for (i, &id) in workers.iter().enumerate() {
            let e = game.entity(id).unwrap();
            assert_eq!(e.carry, 2 - i as u32);
            assert_eq!(e.cargo, Some((Tree, trees[1])));
            assert!(matches!(e.order, EntityOrder::ReturnResource { .. }));
        }
        let mut game = System::from_json(&game.to_json().unwrap()).unwrap();
        game.step();
        assert_eq!(game.players()[0].stock.wood, snap.players[0].stock.wood + 3);
        for _ in 0..42 {
            game.step()
        }
        assert_eq!(
            game.players()[0].stock.wood,
            snap.players[0].stock.wood + 43
        );
        assert_eq!(game.entity(trees[1]).unwrap().hp, 60);
        assert_eq!(game.entity(trees[2]).unwrap().hp, 100);
        let log = [RecordedCommand {
            tick: 0,
            player: 0,
            command: cmd,
        }];
        assert_eq!(
            game.snapshot(),
            replay(snap, &log, game.tick()).unwrap().snapshot()
        );
    }
}

#[test]
fn continuous_harvest_keeps_the_search_local() {
    use EntityKind::*;
    let (game, worker, cmd, end) = logging_site(false);
    let mut snap = game.continuous_harvest().snapshot();
    let Command::Gather { resource_id, .. } = cmd else {
        unreachable!()
    };
    for e in &mut snap.entities {
        if e.id == worker {
            e.up = end.up();
            e.forward = end.forward()
        }
        if e.kind == Tree && e.id != resource_id {
            e.body_id = 0;
            e.up = end.up();
            e.forward = end.forward()
        }
        if e.id == resource_id {
            e.hp = 1
        }
    }
    let distant = end.advance(12.5).unwrap();
    let tree = snap
        .entities
        .iter_mut()
        .find(|e| e.kind == Tree && e.id != resource_id)
        .unwrap();
    tree.body_id = 1;
    tree.up = distant.up();
    tree.forward = distant.forward();
    let mut game = System::restore(snap).unwrap();
    game.command(0, cmd).unwrap();
    game.step();
    game.step();
    assert_eq!(game.entity(worker).unwrap().cargo, Some((Tree, 0)));
}

#[test]
fn reference_walk_is_faster_without_overshooting_or_altering_old_replays() {
    for kind in [EntityKind::Villager, EntityKind::Soldier] {
        let (slow, id, start, _, _) = coast(kind);
        let target = start.advance(6.).unwrap();
        for pace in 0..=3 {
            let mut s = slow
                .clone()
                .with_brisk_walk(pace == 1)
                .with_reference_tempo(pace >= 2)
                .with_quick_walk(pace == 3);
            let stock = s.players()[0].stock;
            let initial = s.snapshot();
            let command = go(id, target);
            s.command(0, command.clone()).unwrap();
            s.step();
            let unit = s.entity(id).unwrap();
            let distance = start.distance(unit.pose(start.body()).unwrap()).unwrap();
            let expected = match kind {
                EntityKind::Villager => 0.36,
                _ => 0.45,
            } * [1., 2., 2.25, 2.7][pace];
            assert!(
                (distance - expected).abs() < 0.001,
                "{distance}, {expected}"
            );
            let mut s = System::from_json(&s.to_json().unwrap()).unwrap();
            for _ in 0..20 {
                s.step()
            }
            let unit = s.entity(id).unwrap();
            assert_eq!(unit.order, EntityOrder::Idle);
            assert!(target.distance(unit.pose(start.body()).unwrap()).unwrap() < 0.1);
            assert_eq!(s.players()[0].stock, stock);
            let orders = [RecordedCommand {
                tick: 0,
                player: 0,
                command,
            }];
            assert_eq!(
                s.snapshot(),
                replay(initial, &orders, s.tick()).unwrap().snapshot()
            );
        }
    }
}
