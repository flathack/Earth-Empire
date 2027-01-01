use earth_sim::globe::system::{
    Command, CommandError, EntityKind, RecordedCommand, System, VictoryState, replay, run_audit,
    transit_ticks,
};

#[test]
fn identical_coordinates_on_different_bodies_never_interact() {
    let mut sim = System::standard(42, 2, 0, 15).unwrap();
    let p0_villager = sim
        .entities()
        .iter()
        .find(|e| e.owner == Some(0) && e.kind == EntityKind::Villager)
        .unwrap()
        .id;
    let p0_town = sim
        .entities()
        .iter()
        .find(|e| e.owner == Some(0) && e.kind == EntityKind::TownCentre)
        .unwrap()
        .id;
    let p1_soldier = sim
        .entities()
        .iter()
        .find(|e| e.owner == Some(1) && e.kind == EntityKind::Soldier)
        .unwrap()
        .id;
    let moon_tree = sim
        .entities()
        .iter()
        .find(|e| e.body_id == 1 && e.kind == EntityKind::Tree)
        .unwrap()
        .id;

    // Player 0 has no vision on the Moon or Second Planet before sending units there.
    assert!(sim.visible_entities(0, 1).is_empty());
    assert!(sim.visible_entities(0, 2).is_empty());
    assert!(!sim.visible_entities(0, 0).is_empty());

    // Cross-body surface distance is None, and cross-body commands are rejected.
    assert_eq!(sim.surface_distance(p0_villager, moon_tree), None);
    assert_eq!(
        sim.command(
            0,
            Command::Gather {
                unit_id: p0_villager,
                resource_id: moon_tree,
            }
        ),
        Err(CommandError::WrongBody)
    );
    let moon_pose = sim.dry_landing_pose(1, 0).unwrap();
    assert_eq!(
        sim.command(
            0,
            Command::Move {
                unit_id: p0_villager,
                body_id: 1,
                target_up: moon_pose.up(),
            }
        ),
        Err(CommandError::WrongBody)
    );

    // Clone snapshot placing player 1's soldier at the EXACT same (up, forward) on Body 1 as player 0's TownCentre on Body 0.
    let mut snap = sim.snapshot();
    let town_up = snap.entities.iter().find(|e| e.id == p0_town).unwrap().up;
    let town_fwd = snap
        .entities
        .iter()
        .find(|e| e.id == p0_town)
        .unwrap()
        .forward;
    let s1 = snap
        .entities
        .iter_mut()
        .find(|e| e.id == p1_soldier)
        .unwrap();
    s1.body_id = 1;
    s1.up = town_up;
    s1.forward = town_fwd;
    let mut isolated = System::restore(snap).unwrap();

    // Even with bit-identical vectors, bodies remain completely isolated.
    assert_eq!(isolated.surface_distance(p0_town, p1_soldier), None);
    assert!(!isolated.visible_entities(0, 0).contains(&p1_soldier));
    assert!(!isolated.visible_entities(0, 1).contains(&p1_soldier));
    assert!(!isolated.visible_entities(1, 0).contains(&p0_town));
    assert_eq!(
        isolated.command(
            1,
            Command::Attack {
                unit_id: p1_soldier,
                target_id: p0_town,
            }
        ),
        Err(CommandError::WrongBody)
    );
}

#[test]
fn switching_camera_never_pauses_or_alters_simulation_on_other_bodies() {
    let mut stay = System::standard(42, 2, 0b10, 15).unwrap();
    let mut roam = System::standard(42, 2, 0b10, 15).unwrap();
    let town = stay
        .entities()
        .iter()
        .find(|e| e.owner == Some(0) && e.kind == EntityKind::TownCentre)
        .unwrap()
        .id;
    stay.command(
        0,
        Command::Train {
            building_id: town,
            kind: EntityKind::Villager,
        },
    )
    .unwrap();
    roam.command(
        0,
        Command::Train {
            building_id: town,
            kind: EntityKind::Villager,
        },
    )
    .unwrap();

    for tick in 0..2 * EntityKind::Soldier.build_ticks() + 30 {
        if tick % 5 == 0 {
            roam.command(
                0,
                Command::SetCamera {
                    body_id: (tick / 5) % 3,
                },
            )
            .unwrap();
        }
        stay.step();
        roam.step();
        assert_eq!(stay.sim_hash(), roam.sim_hash());
    }
    // Both human and AI trained units on Body 0 even while player 0 viewed Moon/Planet 2.
    assert_eq!(
        roam.entities()
            .iter()
            .filter(|e| e.owner == Some(0) && e.body_id == 0 && e.kind == EntityKind::Villager)
            .count(),
        5
    );
    assert!(
        roam.entities()
            .iter()
            .filter(|e| e.owner == Some(1) && e.body_id == 0 && e.kind == EntityKind::Soldier)
            .count()
            >= 3
    );
}

#[test]
fn space_transfers_enforce_epoch_launchpad_range_and_dry_landing() {
    let mut pre_space = System::standard(42, 2, 0, 14).unwrap();
    let v0 = pre_space
        .entities()
        .iter()
        .find(|e| e.owner == Some(0) && e.kind == EntityKind::Villager)
        .unwrap()
        .id;
    let moon_site = pre_space.dry_landing_pose(1, 0).unwrap();
    assert_eq!(
        pre_space.command(
            0,
            Command::LaunchTransfer {
                passenger_ids: vec![v0],
                from_body: 0,
                to_body: 1,
                landing_up: moon_site.up(),
                landing_forward: moon_site.forward(),
            }
        ),
        Err(CommandError::SpaceFlightRequired)
    );

    let mut space = System::standard(42, 2, 0, 15).unwrap();
    assert_eq!(
        space.command(
            0,
            Command::LaunchTransfer {
                passenger_ids: vec![v0],
                from_body: 0,
                to_body: 1,
                landing_up: moon_site.up(),
                landing_forward: moon_site.forward(),
            }
        ),
        Err(CommandError::LaunchpadRequired)
    );
    assert_eq!(
        space.command(
            0,
            Command::LaunchTransfer {
                passenger_ids: vec![v0, v0],
                from_body: 0,
                to_body: 1,
                landing_up: moon_site.up(),
                landing_forward: moon_site.forward(),
            }
        ),
        Err(CommandError::InvalidPassengers)
    );
    assert_eq!(transit_ticks(0, 1), 25);
    assert_eq!(transit_ticks(1, 2), 45);
    assert_eq!(transit_ticks(0, 2), 60);
    assert_eq!(transit_ticks(0, 0), 0);
}

#[test]
fn mid_transfer_save_reload_replay_and_cross_body_survival_victory() {
    let mut sim = System::standard(42, 2, 0, 15).unwrap();
    let initial = sim.snapshot();
    let mut orders = Vec::new();
    let mut send = |sim: &mut System, player: u8, cmd: Command| {
        let tick = sim.tick();
        sim.command(player, cmd.clone()).unwrap();
        orders.push(RecordedCommand {
            tick,
            player,
            command: cmd,
        });
    };

    let p0_villager = sim
        .entities()
        .iter()
        .find(|e| e.owner == Some(0) && e.kind == EntityKind::Villager)
        .unwrap()
        .id;
    let p0_town = sim
        .entities()
        .iter()
        .find(|e| e.owner == Some(0) && e.kind == EntityKind::TownCentre)
        .unwrap()
        .id;
    let home = sim.body(0).unwrap();
    let town_pose = sim.entity(p0_town).unwrap().pose(home).unwrap();
    let pad_pose = (0..12)
        .map(|i| {
            let angle = f64::from(i) * std::f64::consts::TAU / 12.0;
            town_pose
                .turn(angle)
                .unwrap()
                .advance(11.0)
                .unwrap()
                .turn(-angle)
                .unwrap()
        })
        .find(|p| {
            let mut probe = sim.clone();
            probe
                .command(
                    0,
                    Command::FoundBuilding {
                        builder_id: p0_villager,
                        kind: EntityKind::Launchpad,
                        body_id: 0,
                        target_up: p.up(),
                        target_forward: p.forward(),
                    },
                )
                .is_ok()
        })
        .unwrap();
    send(
        &mut sim,
        0,
        Command::FoundBuilding {
            builder_id: p0_villager,
            kind: EntityKind::Launchpad,
            body_id: 0,
            target_up: pad_pose.up(),
            target_forward: pad_pose.forward(),
        },
    );
    for _ in 0..40 {
        sim.step();
    }

    let moon_site = sim.dry_landing_pose(1, 0).unwrap();
    send(
        &mut sim,
        0,
        Command::LaunchTransfer {
            passenger_ids: vec![p0_villager],
            from_body: 0,
            to_body: 1,
            landing_up: moon_site.up(),
            landing_forward: moon_site.forward(),
        },
    );
    for _ in 0..10 {
        sim.step();
    }
    assert_eq!(sim.transfers().len(), 1);
    assert_eq!(sim.transfers()[0].ticks_left, 15);
    let mut duplicate = sim.snapshot();
    duplicate
        .entities
        .push(duplicate.transfers[0].passengers[0].clone());
    assert!(System::restore(duplicate).is_none());
    let mut wrong_owner = sim.snapshot();
    wrong_owner.transfers[0].passengers[0].owner = Some(1);
    assert!(System::restore(wrong_owner).is_none());
    assert!(sim.entity(p0_villager).is_none());

    // Save mid-transfer to JSON, restore, and prove replay matches bit-for-bit.
    let json = sim.to_json().unwrap();
    let restored = System::from_json(&json).unwrap();
    assert_eq!(restored.snapshot(), sim.snapshot());
    assert_eq!(restored.sim_hash(), sim.sim_hash());
    let mid_replay = replay(initial.clone(), &orders, sim.tick()).unwrap();
    assert_eq!(mid_replay.snapshot(), restored.snapshot());
    assert_eq!(mid_replay.sim_hash(), restored.sim_hash());

    // Eliminate ALL of Player 0's units/buildings on Body 0 while their transfer is STILL IN FLIGHT!
    let mut snap = restored.snapshot();
    snap.entities.retain(|e| e.owner != Some(0));
    let mut evac = System::restore(snap).unwrap();
    evac.step();
    // Player 0 survives because of the in-flight transfer to the Moon!
    assert_eq!(evac.victory(), VictoryState::Ongoing);

    // Wait until arrival on the Moon -> Player 0 lands and still keeps the match ongoing!
    for _ in 0..20 {
        evac.step();
    }
    assert!(evac.transfers().is_empty());
    assert_eq!(evac.victory(), VictoryState::Ongoing);
    assert_eq!(evac.entity(p0_villager).unwrap().body_id, 1);

    // Eliminating the last survivor on the Moon finally awards Team 1 victory.
    evac.command(0, Command::Resign).unwrap();
    assert_eq!(evac.victory(), VictoryState::TeamWon(1));
}

#[test]
fn multi_seed_end_to_end_audit_succeeds_deterministically() {
    for seed in [0, 2, 7, 42] {
        let a = run_audit(seed).unwrap();
        let b = run_audit(seed).unwrap();
        assert_eq!(a, b);
        assert_eq!(a[8], 3, "seed {seed}: expected all 3 bodies colonized");
        assert_eq!(
            a[9], 1,
            "seed {seed}: expected home unit trained while camera away"
        );
        assert_eq!(a[10], 100, "seed {seed}: expected Team 0 victory");
        assert_eq!(a[11], 31, "seed {seed}: expected all 5 audit flags set");
    }
}

#[test]
fn pending_build_reserves_site_even_after_reload() {
    let mut s = System::standard(42, 2, 0, 15).unwrap();
    let ids: Vec<_> = s
        .entities()
        .iter()
        .filter(|e| e.owner == Some(0) && e.kind == EntityKind::Villager)
        .map(|e| e.id)
        .collect();
    let centre = s
        .entities()
        .iter()
        .find(|e| e.owner == Some(0) && e.kind == EntityKind::TownCentre)
        .unwrap()
        .pose(s.body(0).unwrap())
        .unwrap();
    let p = centre
        .turn(std::f64::consts::FRAC_PI_2)
        .unwrap()
        .advance(11.)
        .unwrap();
    let cmd = |builder_id| Command::FoundBuilding {
        builder_id,
        kind: EntityKind::Launchpad,
        body_id: 0,
        target_up: p.up(),
        target_forward: p.forward(),
    };
    s.command(0, cmd(ids[0])).unwrap();
    let mut s = System::from_json(&s.to_json().unwrap()).unwrap();
    let mut reassigned = s.clone();
    reassigned
        .command(
            0,
            Command::Move {
                unit_id: ids[0],
                body_id: 0,
                target_up: p.up(),
            },
        )
        .unwrap();
    reassigned.command(0, cmd(ids[1])).unwrap();
    let before = s.snapshot();
    assert_eq!(s.command(0, cmd(ids[1])), Err(CommandError::BlockedSite));
    assert_eq!(before, s.snapshot());
    for _ in 0..300 {
        s.step()
    }
    assert_eq!(
        s.entities()
            .iter()
            .filter(|e| e.kind == EntityKind::Launchpad)
            .count(),
        1
    );
}

#[test]
fn restore_requires_unique_ids_and_fresh_counters() {
    let s = System::standard(42, 2, 0, 15).unwrap();
    let mut state = s.snapshot();
    state.entities.push(state.entities[0].clone());
    assert!(System::restore(state).is_none());
    let mut state = s.snapshot();
    state.bodies.push(state.bodies[0]);
    assert!(System::restore(state).is_none());
    let mut state = s.snapshot();
    state.next_entity_id = state.entities[0].id;
    assert!(System::restore(state).is_none());
}

#[test]
fn live_builds_respect_field_clearance_on_built_and_reserved_sites() {
    let mut snapshot = System::standard(42, 2, 0, 15).unwrap().snapshot();
    snapshot.entities.retain(|e| !e.kind.is_resource());
    let sim = System::restore(snapshot).unwrap();
    let centre = sim
        .entities()
        .iter()
        .find(|e| e.owner == Some(0) && e.kind == EntityKind::TownCentre)
        .unwrap()
        .pose(sim.body(0).unwrap())
        .unwrap();
    let ids: Vec<_> = sim
        .entities()
        .iter()
        .filter(|e| e.owner == Some(0) && e.kind == EntityKind::Villager)
        .map(|e| e.id)
        .collect();
    let at = |builder_id, metres| {
        let p = centre.advance(metres).unwrap();
        Command::FoundBuilding {
            builder_id,
            kind: EntityKind::Launchpad,
            body_id: 0,
            target_up: p.up(),
            target_forward: p.forward(),
        }
    };
    let mut s = sim.clone();
    assert_eq!(
        s.command(0, at(ids[0], 8.749)),
        Err(CommandError::BlockedSite)
    );
    assert_eq!(s.snapshot(), sim.snapshot());
    s.command(0, at(ids[0], 8.751)).unwrap();
    let mut s = System::from_json(&s.to_json().unwrap()).unwrap();
    let before = s.snapshot();
    assert_eq!(
        s.command(0, at(ids[1], 18.0)),
        Err(CommandError::BlockedSite)
    );
    assert_eq!(s.snapshot(), before);
    s.command(0, at(ids[1], 18.002)).unwrap();
}

#[test]
fn departure_sites_follow_each_passenger_and_deduplicate_shared_pads() {
    let game = System::standard(42, 2, 0, 15).unwrap();
    let mut snapshot = game.snapshot();
    let home = game.body(0).unwrap();
    let landing = game.dry_landing_pose(1, 0).unwrap();
    let mut people = snapshot
        .entities
        .iter_mut()
        .filter(|e| e.owner == Some(0) && e.kind == EntityKind::Villager);
    let first = people.next().unwrap();
    let origin = first.pose(home).unwrap();
    let mut ids = vec![first.id];
    for offset in [1.0, 16.0] {
        let p = people.next().unwrap();
        let pose = origin.advance(offset).unwrap();
        p.up = pose.up();
        p.forward = pose.forward();
        ids.push(p.id);
    }
    let template = game
        .entities()
        .iter()
        .find(|e| e.owner == Some(0) && e.kind == EntityKind::TownCentre)
        .unwrap();
    let start = snapshot.next_entity_id;
    // The first pad is in range of the first passenger but farther than the second.
    for offset in [11.0, -6.0, 29.0] {
        let mut pad = template.clone();
        let pose = origin.advance(offset).unwrap();
        pad.up = pose.up();
        pad.forward = pose.forward();
        pad.kind = EntityKind::Launchpad;
        pad.id = snapshot.next_entity_id;
        snapshot.next_entity_id += 1;
        snapshot.entities.push(pad);
    }
    let mut sim = System::restore(snapshot).unwrap();
    sim.command(
        0,
        Command::LaunchTransfer {
            passenger_ids: ids,
            from_body: 0,
            to_body: 1,
            landing_up: landing.up(),
            landing_forward: landing.forward(),
        },
    )
    .unwrap();
    let id = sim.transfers()[0].id;
    assert_eq!(
        sim.launch_sites(id)
            .unwrap()
            .iter()
            .copied()
            .collect::<Vec<_>>(),
        [start, start + 1]
    );
    sim.command(0, Command::Resign).unwrap();
    assert!(sim.launch_sites(id).is_none());
}

#[test]
fn full_manifest_charges_once_and_rejects_an_extra_or_distant_passenger_atomically() {
    use earth_sim::globe::system::{BOARDING_RANGE, LAUNCH_COST, MAX_PASSENGERS};
    let game = System::standard(42, 2, 0, 15).unwrap();
    let mut snapshot = game.snapshot();
    let home = game.body(0).unwrap();
    let landing = game.dry_landing_pose(1, 0).unwrap();
    let mut pad = game
        .entities()
        .iter()
        .find(|e| e.owner == Some(0) && e.kind == EntityKind::TownCentre)
        .unwrap()
        .clone();
    pad.kind = EntityKind::Launchpad;
    pad.id = snapshot.next_entity_id;
    snapshot.next_entity_id += 1;
    let centre = pad.pose(home).unwrap();
    let pad_id = pad.id;
    snapshot.entities.push(pad);
    let worker = game
        .entities()
        .iter()
        .find(|e| e.owner == Some(0) && e.kind == EntityKind::Villager)
        .unwrap();
    let mut group = Vec::new();
    for i in 0..MAX_PASSENGERS + 2 {
        let mut unit = worker.clone();
        let distance = if i == MAX_PASSENGERS + 1 {
            BOARDING_RANGE + 0.1
        } else {
            8.
        };
        let site = centre
            .turn(i as f64 * 0.6)
            .unwrap()
            .advance(distance)
            .unwrap();
        unit.up = site.up();
        unit.forward = site.forward();
        unit.id = snapshot.next_entity_id;
        snapshot.next_entity_id += 1;
        group.push(unit.id);
        snapshot.entities.push(unit);
    }
    let mut sim = System::restore(snapshot.clone()).unwrap();
    let sites = sim.boarding_sites(0);
    let distant = group.pop().unwrap();
    assert!(!sites.contains_key(&distant));
    assert!(group.iter().all(|id| sites.get(id) == Some(&pad_id)));
    let order = |passenger_ids| Command::LaunchTransfer {
        passenger_ids,
        from_body: 0,
        to_body: 1,
        landing_up: landing.up(),
        landing_forward: landing.forward(),
    };
    assert_eq!(
        sim.command(0, order(group.clone())),
        Err(CommandError::InvalidPassengers)
    );
    assert_eq!(
        sim.command(0, order(vec![group[0], distant])),
        Err(CommandError::OutOfBoardingRange)
    );
    assert_eq!(sim.snapshot(), snapshot);
    group.pop();
    sim.command(0, order(group.clone())).unwrap();
    assert_eq!(sim.transfers()[0].passengers.len(), MAX_PASSENGERS);
    let mut resumed = System::from_json(&sim.to_json().unwrap()).unwrap();
    let mut expected = snapshot.players[0].stock;
    assert!(expected.deduct(LAUNCH_COST));
    assert_eq!(sim.players()[0].stock, expected);
    for _ in 0..transit_ticks(0, 1) {
        sim.step();
        resumed.step();
    }
    let log = [RecordedCommand {
        tick: snapshot.tick,
        player: 0,
        command: order(group.clone()),
    }];
    assert_eq!(sim.snapshot(), resumed.snapshot());
    assert_eq!(
        sim.snapshot(),
        replay(snapshot, &log, sim.tick()).unwrap().snapshot()
    );
    assert!(group.iter().all(|&id| sim.entity(id).unwrap().body_id == 1));
}
