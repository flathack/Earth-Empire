use earth_sim::globe::system::{
    Command, CommandError,
    EntityKind::{self, *},
    EntityOrder, JobKind, RecordedCommand, System, replay,
};

fn own(s: &System, kind: EntityKind) -> u32 {
    s.entities()
        .iter()
        .find(|e| e.owner == Some(0) && e.kind == kind)
        .unwrap()
        .id
}
fn order(s: &mut System, log: &mut Vec<RecordedCommand>, cmd: Command) {
    s.command(0, cmd.clone()).unwrap();
    log.push(RecordedCommand {
        tick: s.tick(),
        player: 0,
        command: cmd,
    });
}
fn build(s: &mut System, log: &mut Vec<RecordedCommand>, kind: EntityKind) {
    let builder_id = own(s, Villager);
    let centre = s
        .entity(own(s, TownCentre))
        .unwrap()
        .pose(s.body(0).unwrap())
        .unwrap();
    for ring in 1..=5 {
        for i in 0..6 * ring {
            let site = centre
                .turn(std::f64::consts::TAU * f64::from(i) / f64::from(6 * ring))
                .unwrap()
                .advance(16. * f64::from(ring))
                .unwrap();
            let command = Command::FoundBuilding {
                builder_id,
                kind,
                body_id: 0,
                target_up: site.up(),
                target_forward: site.forward(),
            };
            if s.command(0, command.clone()).is_err() {
                continue;
            }
            log.push(RecordedCommand {
                tick: s.tick(),
                player: 0,
                command,
            });
            for _ in 0..600 {
                s.step();
                if s.entity(builder_id).unwrap().order == EntityOrder::Idle {
                    return;
                }
            }
        }
    }
    panic!("failed to build {kind:?}");
}

#[test]
fn age_cost_priority_and_replay_survive_a_restart() {
    let mut s = System::standard(42, 2, 0, 14).unwrap();
    let start = s.snapshot();
    let mut log = vec![];
    let building_id = own(&s, TownCentre);
    let advance = Command::Advance { building_id };
    assert_eq!(
        s.command(0, advance.clone()),
        Err(CommandError::AgeUnavailable)
    );
    build(&mut s, &mut log, Barracks);
    assert_eq!(s.command(1, advance.clone()), Err(CommandError::NotOwned));
    for _ in 0..2 {
        order(
            &mut s,
            &mut log,
            Command::Train {
                building_id,
                kind: Villager,
            },
        );
    }
    let mut poor = s.snapshot();
    poor.players[0].stock.iron = 1499;
    let mut poor = System::restore(poor).unwrap();
    let before = poor.snapshot();
    assert_eq!(
        poor.command(0, advance.clone()),
        Err(CommandError::InsufficientResources)
    );
    assert_eq!(poor.snapshot(), before);
    order(&mut s, &mut log, advance.clone());
    assert_eq!(
        s.command(0, advance.clone()),
        Err(CommandError::AgeUnavailable)
    );
    assert_eq!(s.players()[0].stock.food, 11900);
    assert_eq!(s.players()[0].stock.gold, 8500);
    assert_eq!(s.players()[0].stock.iron, 8500);
    assert_eq!(
        s.entity(building_id).unwrap().queue[1].kind,
        JobKind::Advance
    );
    for _ in 0..Villager.build_ticks() + 379 {
        s.step();
    }
    assert!(!s.players()[0].space_flight);
    let bytes = serde_json::to_vec(&s.snapshot()).unwrap();
    let mut restored = System::restore(serde_json::from_slice(&bytes).unwrap()).unwrap();
    restored.step();
    assert!(restored.players()[0].space_flight);
    assert_eq!(restored.players()[1].epoch, 14);
    assert_eq!(
        restored.command(0, advance),
        Err(CommandError::AgeUnavailable)
    );
    assert_eq!(
        restored.snapshot(),
        replay(start, &log, restored.tick()).unwrap().snapshot()
    );
}

#[test]
fn prehistoric_to_moon_with_only_normal_commands() {
    for radius in [2048, 4096, 12000] {
        play_to_moon(radius, false);
    }
}

#[test]
fn river_watch_stock_to_moon_without_trade_or_cheats() {
    play_to_moon(2048, true);
}

fn play_to_moon(radius: u32, river: bool) {
    let mut s = System::with_radius(42, 2, 0, 1, radius)
        .unwrap()
        .with_shared_sites(true)
        .unwrap()
        .with_setup(river.then_some(earth_sim::globe::system::Setup {
            deathmatch: false,
            extra_groves: true,
            speed: 1.,
        }))
        .unwrap();
    let start = s.snapshot();
    let mut log = vec![];
    let town = own(&s, TownCentre);
    let workers: Vec<_> = s
        .entities()
        .iter()
        .filter(|e| e.owner == Some(0) && e.kind == Villager)
        .map(|e| e.id)
        .collect();
    if river {
        // Gather construction wood from the local camp before committing it.
        for _ in 0..3000 {
            if s.players()[0].stock.wood >= 6500 {
                break;
            }
            let resource_id = s
                .entities()
                .iter()
                .filter(|e| e.kind == Tree && e.body_id == 0)
                .min_by(|a, b| {
                    s.surface_distance(town, a.id)
                        .unwrap()
                        .total_cmp(&s.surface_distance(town, b.id).unwrap())
                })
                .unwrap()
                .id;
            assert!(s.surface_distance(town, resource_id).unwrap() < 24.);
            for &unit_id in &workers[1..] {
                if s.entity(unit_id).unwrap().order == EntityOrder::Idle {
                    order(
                        &mut s,
                        &mut log,
                        Command::Gather {
                            unit_id,
                            resource_id,
                        },
                    );
                }
            }
            for _ in 0..20 {
                s.step();
            }
        }
        assert!(s.players()[0].stock.wood >= 6500);
    }
    for age in 2..=15 {
        while s.advancement(0).unwrap().built < 2 * (age - 1) {
            build(&mut s, &mut log, Barracks);
        }
        let mut next = s.advancement(0).unwrap();
        if age == 15 {
            next.price.gold += 100;
            next.price.iron += 200;
        }
        assert_eq!(u32::from(next.target), age);
        let mut assigned = None;
        let deadline = s.tick() + 50000;
        while !s.players()[0].stock.can_afford(next.price) {
            let stock = s.players()[0].stock;
            assert!(s.tick() < deadline, "age {age} {stock:?}");
            let kind = if stock.food < next.price.food {
                Berries
            } else if stock.gold < next.price.gold {
                Gold
            } else {
                Iron
            };
            let resource_id = s
                .entities()
                .iter()
                .filter(|e| e.kind == kind && e.body_id == 0)
                .min_by(|a, b| {
                    s.surface_distance(town, a.id)
                        .unwrap()
                        .total_cmp(&s.surface_distance(town, b.id).unwrap())
                })
                .unwrap()
                .id;
            assert!(s.surface_distance(town, resource_id).unwrap() < 24.);
            for &unit_id in &workers[1..] {
                if assigned != Some(resource_id)
                    || s.entity(unit_id).unwrap().order == EntityOrder::Idle
                {
                    order(
                        &mut s,
                        &mut log,
                        Command::Gather {
                            unit_id,
                            resource_id,
                        },
                    );
                }
            }
            assigned = Some(resource_id);
            for _ in 0..10 {
                s.step();
            }
        }
        order(&mut s, &mut log, Command::Advance { building_id: town });
        for _ in 0..next.ticks {
            s.step();
        }
        assert_eq!(u32::from(s.players()[0].epoch), age);
    }
    build(&mut s, &mut log, Launchpad);
    let landing = s.dry_landing_pose(1, 0).unwrap();
    order(
        &mut s,
        &mut log,
        Command::LaunchTransfer {
            passenger_ids: vec![workers[0]],
            from_body: 0,
            to_body: 1,
            landing_up: landing.up(),
            landing_forward: landing.forward(),
        },
    );
    for _ in 0..25 {
        s.step();
    }
    assert_eq!(s.entity(workers[0]).unwrap().body_id, 1);
    assert_eq!(
        s.snapshot(),
        replay(start, &log, s.tick()).unwrap().snapshot()
    );
}

#[test]
fn switching_sources_delivers_old_cargo_before_mining() {
    let mut game = System::standard(42, 2, 0, 1).unwrap();
    let unit_id = own(&game, Villager);
    let source = |kind| {
        game.entities()
            .iter()
            .find(|e| e.kind == kind && e.body_id == 0)
            .unwrap()
            .id
    };
    let (berries, gold) = (source(Berries), source(Gold));
    game.command(
        0,
        Command::Gather {
            unit_id,
            resource_id: berries,
        },
    )
    .unwrap();
    for _ in 0..100 {
        game.step();
        if game.entity(unit_id).unwrap().carry > 0 {
            break;
        }
    }
    let partial = game.entity(unit_id).unwrap().carry;
    assert!((1..10).contains(&partial));
    game.command(
        0,
        Command::Gather {
            unit_id,
            resource_id: gold,
        },
    )
    .unwrap();
    let mut restored = System::from_json(&game.to_json().unwrap()).unwrap();
    for _ in 0..250 {
        restored.step();
    }
    let stock = restored.players()[0].stock;
    assert_eq!(stock.food, 15000 + partial);
    assert!(stock.gold >= 10020);
    assert_eq!(stock.iron, 10000);
    assert_eq!(stock.wood, 15000);
}

#[test]
fn malformed_advancement_and_invalid_epochs_cannot_be_loaded() {
    let mut game = System::standard(42, 2, 0, 14).unwrap();
    let building_id = own(&game, TownCentre);
    build(&mut game, &mut vec![], Barracks);
    game.command(0, Command::Advance { building_id }).unwrap();
    for invalid in [0, 16] {
        assert!(System::standard(42, 2, 0, invalid).is_none());
        let mut snapshot = game.snapshot();
        snapshot.players[0].epoch = invalid;
        assert!(System::restore(snapshot).is_none());
    }
    let mut snapshot = game.snapshot();
    let town = snapshot
        .entities
        .iter_mut()
        .find(|e| e.id == building_id)
        .unwrap();
    town.queue.push(town.queue[0]);
    assert!(System::restore(snapshot).is_none());
}

#[test]
fn barracks_train_soldiers_in_parallel_and_replay_after_save() {
    let mut game = System::standard(42, 2, 0, 14).unwrap();
    let start = game.snapshot();
    let mut log = vec![];
    let barracks = own(&game, Barracks);
    let town = own(&game, TownCentre);
    let train = |building_id, kind| Command::Train { building_id, kind };
    let mut old = start.clone();
    old.version = 3;
    assert_eq!(
        System::restore(old)
            .unwrap()
            .command(0, train(barracks, Soldier)),
        Err(CommandError::InvalidTarget)
    );
    assert_eq!(
        game.command(1, train(barracks, Soldier)),
        Err(CommandError::NotOwned)
    );
    assert_eq!(
        game.command(0, train(barracks, Villager)),
        Err(CommandError::InvalidTarget)
    );
    assert_eq!(game.snapshot(), start);
    order(&mut game, &mut log, train(town, Soldier));
    order(&mut game, &mut log, train(barracks, Soldier));
    assert_eq!(
        game.players()[0].stock.food,
        start.players[0].stock.food - 60
    );
    assert_eq!(
        game.players()[0].stock.iron,
        start.players[0].stock.iron - 60
    );
    game.step();
    for invalid in [JobKind::Villager, JobKind::Advance] {
        let mut bad = game.snapshot();
        bad.entities
            .iter_mut()
            .find(|e| e.id == barracks)
            .unwrap()
            .queue[0]
            .kind = invalid;
        assert!(System::restore(bad).is_none());
    }
    let mut restored = System::restore(game.snapshot()).unwrap();
    for _ in 1..Soldier.build_ticks() {
        restored.step();
    }
    for id in [town, barracks] {
        assert!(restored.entity(id).unwrap().queue.is_empty());
    }
    assert_eq!(restored.entities().len(), start.entities.len() + 2);
    assert_eq!(
        restored.snapshot(),
        replay(start, &log, restored.tick()).unwrap().snapshot()
    );
}

#[test]
fn cancel_paid_jobs_without_advancing_or_charging_twice() {
    let mut game = System::standard(42, 2, 0, 14).unwrap();
    let start = game.snapshot();
    let mut log = vec![];
    build(&mut game, &mut log, Barracks);
    let town = own(&game, TownCentre);
    let barracks = own(&game, Barracks);
    let funds = game.players()[0].stock;
    for (building_id, kind) in [(town, Villager), (town, Soldier), (barracks, Soldier)] {
        order(&mut game, &mut log, Command::Train { building_id, kind });
    }
    order(&mut game, &mut log, Command::Advance { building_id: town });
    game.step();
    let tick = game.tick();
    let cancel = |building_id, index, length, kind| Command::CancelJob {
        building_id,
        index,
        length,
        kind,
        seen_tick: tick,
    };
    let age = cancel(town, 1, 3, JobKind::Advance);
    let before = game.snapshot();
    assert_eq!(game.command(1, age.clone()), Err(CommandError::NotOwned));
    for cmd in [
        cancel(town, 1, 2, JobKind::Advance),
        cancel(town, 0, 3, JobKind::Soldier),
        cancel(town, u32::MAX, 3, JobKind::Advance),
    ] {
        assert_eq!(game.command(0, cmd), Err(CommandError::InvalidTarget));
    }
    assert_eq!(game.snapshot(), before);
    order(&mut game, &mut log, age.clone());
    assert_eq!(game.command(0, age), Err(CommandError::InvalidTarget));
    assert!(game.advancement(0).unwrap().remaining.is_none());
    order(&mut game, &mut log, cancel(town, 1, 2, JobKind::Soldier));
    assert_eq!(
        game.entity(town).unwrap().queue[0].ticks_left,
        Villager.build_ticks() - 1
    );
    order(&mut game, &mut log, cancel(town, 0, 1, JobKind::Villager));
    order(
        &mut game,
        &mut log,
        cancel(barracks, 0, 1, JobKind::Soldier),
    );
    assert_eq!(game.players()[0].stock, funds);
    order(&mut game, &mut log, Command::Advance { building_id: town });
    game.step();
    let mut game = System::restore(game.snapshot()).unwrap();
    order(&mut game, &mut log, cancel(town, 0, 1, JobKind::Advance));
    assert_eq!(game.players()[0].stock, funds);
    assert_eq!(game.players()[0].epoch, 14);
    game.step();
    assert_eq!(
        game.snapshot(),
        replay(start, &log, game.tick()).unwrap().snapshot()
    );
}

#[test]
fn shift_training_limits_payment_to_queue_capacity_and_available_resources() {
    let mut game = System::standard(42, 2, 0, 14).unwrap();
    let start = game.snapshot();
    let barracks = own(&game, Barracks);
    let batch = Command::TrainFive {
        building_id: barracks,
        kind: Soldier,
    };
    assert_eq!(game.command(1, batch.clone()), Err(CommandError::NotOwned));
    assert_eq!(
        game.command(
            0,
            Command::TrainFive {
                building_id: barracks,
                kind: Villager
            }
        ),
        Err(CommandError::InvalidTarget)
    );
    assert_eq!(game.snapshot(), start);
    let mut poor = start.clone();
    poor.players[0].stock.iron = 89;
    let mut poor = System::restore(poor).unwrap();
    poor.command(0, batch.clone()).unwrap();
    assert_eq!(poor.entity(barracks).unwrap().queue.len(), 2);
    assert_eq!(poor.players()[0].stock.iron, 29);
    let before = poor.snapshot();
    assert_eq!(
        poor.command(0, batch.clone()),
        Err(CommandError::InsufficientResources)
    );
    assert_eq!(poor.snapshot(), before);

    let mut log = vec![];
    for count in [5, 8] {
        order(&mut game, &mut log, batch.clone());
        assert_eq!(game.entity(barracks).unwrap().queue.len(), count);
        assert_eq!(
            game.players()[0].stock.iron,
            start.players[0].stock.iron - 30 * count as u32
        );
        assert_eq!(
            game.players()[0].stock.food,
            start.players[0].stock.food - 30 * count as u32
        );
    }
    let before = game.snapshot();
    assert_eq!(game.command(0, batch), Err(CommandError::QueueFull));
    assert_eq!(game.snapshot(), before);
    order(
        &mut game,
        &mut log,
        Command::CancelJob {
            building_id: barracks,
            index: 4,
            length: 8,
            kind: JobKind::Soldier,
            seen_tick: 0,
        },
    );
    assert_eq!(
        game.players()[0].stock.iron,
        start.players[0].stock.iron - 210
    );
    game.step();
    let mut game = System::restore(game.snapshot()).unwrap();
    for _ in 1..7 * Soldier.build_ticks() {
        game.step();
    }
    assert_eq!(game.entities().len(), start.entities.len() + 7);
    assert_eq!(
        game.snapshot(),
        replay(start, &log, game.tick()).unwrap().snapshot()
    );
}

#[test]
fn rally_is_private_to_the_site_and_taken_at_exit() {
    for (epoch, site, unit) in [(14, Barracks, Soldier), (15, TownCentre, Villager)] {
        let mut game = System::standard(42, 2, 0, epoch).unwrap();
        let start = game.snapshot();
        let mut log = vec![];
        let building_id = own(&game, site);
        let body = game.body(0).unwrap();
        let origin = game.entity(building_id).unwrap().pose(body).unwrap();
        let goal = origin.advance(12.).unwrap();
        let rally = |target_up| Command::SetRally {
            building_id,
            body_id: 0,
            target_up,
        };
        let set = rally(Some(goal.up()));
        let water = (0..128)
            .map(|i| origin.advance(f64::from(i) * 100.).unwrap().up())
            .find(|&up| game.surface(0).unwrap().height(up).unwrap() < 0.)
            .unwrap();
        assert_eq!(
            game.command(0, rally(Some(water))),
            Err(CommandError::NotDryLand)
        );
        assert_eq!(
            game.command(0, rally(Some([0.; 3]))),
            Err(CommandError::InvalidTarget)
        );
        assert_eq!(game.command(1, set.clone()), Err(CommandError::NotOwned));
        assert_eq!(
            game.command(
                0,
                Command::SetRally {
                    building_id,
                    body_id: 1,
                    target_up: None
                }
            ),
            Err(CommandError::WrongBody)
        );
        assert_eq!(
            game.command(
                0,
                Command::SetRally {
                    building_id: own(&game, Villager),
                    body_id: 0,
                    target_up: Some(goal.up())
                }
            ),
            Err(CommandError::InvalidTarget)
        );
        assert_eq!(game.snapshot(), start);
        for _ in 0..2 {
            order(
                &mut game,
                &mut log,
                Command::Train {
                    building_id,
                    kind: unit,
                },
            );
        }
        let hash = game.sim_hash();
        order(&mut game, &mut log, set);
        assert_ne!(hash, game.sim_hash());
        let mut game = System::from_json(&game.to_json().unwrap()).unwrap();
        for _ in 0..unit.build_ticks() {
            game.step();
        }
        let first = game.entities().last().unwrap().id;
        assert!(matches!(
            game.entity(first).unwrap().order,
            EntityOrder::MoveTo { .. }
        ));
        order(&mut game, &mut log, rally(None));
        for _ in 0..unit.build_ticks() {
            game.step();
        }
        let second = game.entities().last().unwrap();
        assert_ne!(first, second.id);
        assert_eq!(second.order, EntityOrder::Idle);
        let exit = second.up;
        for _ in 0..100 {
            game.step();
        }
        assert_eq!(game.entities().last().unwrap().up, exit);
        assert!(
            game.entity(first)
                .unwrap()
                .pose(body)
                .unwrap()
                .distance(goal)
                .unwrap()
                < 0.11
        );
        assert_eq!(
            game.snapshot(),
            replay(start, &log, game.tick()).unwrap().snapshot()
        );
    }
}

#[test]
fn rally_reserves_distinct_destinations_for_a_batch() {
    let mut game = System::standard(42, 2, 0, 14).unwrap();
    let building_id = own(&game, Barracks);
    let body = game.body(0).unwrap();
    let goal = game
        .entity(building_id)
        .unwrap()
        .pose(body)
        .unwrap()
        .advance(16.)
        .unwrap();
    let start = game.entities().len();
    game.command(
        0,
        Command::SetRally {
            building_id,
            body_id: 0,
            target_up: Some(goal.up()),
        },
    )
    .unwrap();
    game.command(
        0,
        Command::TrainFive {
            building_id,
            kind: Soldier,
        },
    )
    .unwrap();
    for _ in 0..5 * Soldier.build_ticks() + 100 {
        game.step();
    }
    let group = &game.entities()[start..];
    assert_eq!(group.len(), 5);
    for (index, e) in group.iter().enumerate() {
        let pose = e.pose(body).unwrap();
        assert!(pose.distance(goal).unwrap() < 3.);
        for other in &group[..index] {
            assert!(pose.distance(other.pose(body).unwrap()).unwrap() > 0.8);
        }
    }
}

#[test]
fn shared_harvest_counts_work_not_travel_and_keeps_half_steps_across_reload() {
    use earth_sim::globe::system::Setup;
    for shared in [true, false] {
        let options = Setup {
            deathmatch: false,
            extra_groves: false,
            speed: 1.,
        };
        let game = System::standard(42, 2, 0, 1)
            .unwrap()
            .with_setup(shared.then_some(options))
            .unwrap();
        let unit_id = own(&game, Villager);
        let resource_id = game
            .entities()
            .iter()
            .find(|e| e.kind == Berries && e.body_id == 0)
            .unwrap()
            .id;
        let mut start = game.snapshot();
        start.shared_economy = shared;
        let mut game = System::restore(start).unwrap();
        assert_eq!(
            game.players()[0].stock.food,
            if shared { 1200 } else { 15000 }
        );
        assert_eq!(game.training_ticks(Villager), if shared { 56 } else { 10 });
        assert_eq!(game.training_ticks(Soldier), if shared { 64 } else { 12 });
        game.command(
            0,
            Command::Gather {
                unit_id,
                resource_id,
            },
        )
        .unwrap();
        let initial = game.entity(resource_id).unwrap().hp;
        let mut work = 0;
        for _ in 0..150 {
            game.step();
            let worker = game.entity(unit_id).unwrap();
            if work == 0
                && worker.carry == 0
                && !matches!(
                    worker.order,
                    EntityOrder::Gather {
                        effort: Some(_),
                        ..
                    }
                )
            {
                continue;
            }
            work += 1;
            let load = if shared { work / 2 } else { work * 2 };
            assert_eq!(worker.carry, load);
            assert_eq!(initial - game.entity(resource_id).unwrap().hp, load as i32);
            if work == 1 {
                let restored = System::from_json(&game.to_json().unwrap()).unwrap();
                assert_eq!(game.sim_hash(), restored.sim_hash());
                game = restored;
            }
            if load == 10 {
                break;
            }
        }
        assert_eq!(work, if shared { 20 } else { 5 });
    }
}

#[test]
fn separate_recruitment_sites_apply_at_all_start_ages_and_replay() {
    for age in 1..=15 {
        let mut game = System::standard(42, 2, 0, age)
            .unwrap()
            .with_shared_sites(true)
            .unwrap();
        let initial = game.snapshot();
        let mut log = vec![];
        for (site, allowed, forbidden) in [
            (TownCentre, Villager, Soldier),
            (Barracks, Soldier, Villager),
        ] {
            let building_id = own(&game, site);
            let stock = game.players()[0].stock;
            assert_eq!(
                game.command(
                    0,
                    Command::Train {
                        building_id,
                        kind: forbidden
                    }
                ),
                Err(CommandError::InvalidTarget)
            );
            assert_eq!(game.players()[0].stock, stock);
            order(
                &mut game,
                &mut log,
                Command::Train {
                    building_id,
                    kind: allowed,
                },
            );
        }
        let queued = System::from_json(&game.to_json().unwrap()).unwrap();
        assert_eq!(queued.snapshot(), game.snapshot());
        for _ in 0..64 {
            game.step();
        }
        assert_eq!(
            game.snapshot(),
            replay(initial, &log, 64).unwrap().snapshot()
        );
    }
}

#[test]
fn one_builder_refunds_follow_rectangular_crew_pulses() {
    use earth_sim::construction::{Phase, crew::*};
    let game = System::standard(42, 2, 0, 1)
        .unwrap()
        .with_shared_sites(true)
        .unwrap();
    for (kind, max_hp, wood) in [(TownCentre, 2000., 100), (Barracks, 1500., 225)] {
        let (price, total) = game.site_quote(kind);
        assert_eq!(price.wood, wood);
        assert_eq!(price.stone, 0);
        assert_eq!(total, 90);
        let mut site = BuildSite {
            hp: 1.,
            max_hp,
            build_total: total.into(),
            completed_hp: 1.,
            build_left: total.into(),
            is_farm: false,
        };
        let mut worker = BuildWorker {
            elapsed: 0,
            phase: Phase::New,
            has_pending: false,
        };
        for left in (0..total).rev() {
            let result = construct_crew(&mut site, std::slice::from_ref(&worker));
            if let BuildAction::Keep { elapsed, phase, .. } = result.actions[0] {
                worker.elapsed = elapsed;
                worker.phase = phase;
            }
            assert_eq!(game.site_remaining(kind, left), site.build_left as u32);
            assert_eq!(result.completed, left == 0);
        }
    }
}

#[test]
fn barracks_upgrade_preserves_injuries_paid_orders_and_replay() {
    let s = System::standard(42, 2, 0, 2)
        .unwrap()
        .with_shared_sites(true)
        .unwrap()
        .with_infantry(true)
        .unwrap();
    let mut snap = s.snapshot();
    let veteran = own(&s, Soldier);
    let unit = snap.entities.iter_mut().find(|e| e.id == veteran).unwrap();
    unit.troop = Some(20);
    unit.max_hp = 135;
    unit.hp = 68;
    let mut s = System::restore(snap).unwrap();
    let start = s.snapshot();
    let mut log = vec![];
    let barracks = own(&s, Barracks);
    let town = own(&s, TownCentre);
    let buy = |building_id, object, upgrade| Command::Infantry {
        building_id,
        object,
        upgrade,
        batch: false,
    };
    assert!(s.command(0, buy(barracks, 21, true)).is_err());
    build(&mut s, &mut log, Barracks);
    let second = s
        .entities()
        .iter()
        .find(|e| e.kind == Barracks && e.owner == Some(0) && e.id != barracks)
        .unwrap()
        .id;
    order(&mut s, &mut log, Command::Advance { building_id: town });
    for _ in 0..s.advancement(0).unwrap().remaining.unwrap() {
        s.step()
    }
    assert_eq!(s.entity(veteran).unwrap().troop, Some(20));
    let offer = s.players()[0]
        .offers()
        .into_iter()
        .find(|o| o.object == 21 && o.upgrade)
        .unwrap();
    assert!(s.command(0, buy(barracks, 21, false)).is_err());
    let before = s.players()[0].stock;
    order(&mut s, &mut log, buy(barracks, 21, true));
    assert_eq!(s.players()[0].stock.food + offer.cost.food, before.food);
    assert!(s.command(0, buy(second, 21, true)).is_err());
    for _ in 1..offer.ticks {
        s.step()
    }
    let stock = s.players()[0].stock;
    for _ in 0..2 {
        order(&mut s, &mut log, buy(second, 20, false))
    }
    let mut s = System::from_json(&s.to_json().unwrap()).unwrap();
    assert_eq!(s.entity(veteran).unwrap().troop, Some(20));
    s.step();
    let upgraded = s.entity(veteran).unwrap();
    assert_eq!(upgraded.troop, Some(21));
    assert!((upgraded.hp * 2 - upgraded.max_hp).abs() <= 3);
    assert_eq!(s.entity(second).unwrap().queue[0].troop, Some(20));
    let mut s = System::from_json(&s.to_json().unwrap()).unwrap();
    let seen_tick = s.tick();
    order(
        &mut s,
        &mut log,
        Command::CancelJob {
            building_id: second,
            index: 1,
            length: 2,
            kind: JobKind::Soldier,
            seen_tick,
        },
    );
    assert_eq!(s.players()[0].stock.food, stock.food - 30);
    assert_eq!(s.players()[0].stock.iron, stock.iron - 30);
    for _ in 1..64 {
        s.step()
    }
    assert!(s.entity(second).unwrap().queue.is_empty());
    assert_eq!(
        s.entities()
            .iter()
            .filter(|e| e.owner == Some(0) && e.troop == Some(21))
            .count(),
        2
    );
    assert_eq!(
        s.snapshot(),
        replay(start, &log, s.tick()).unwrap().snapshot()
    );
}

#[test]
fn shared_workplaces_reserve_return_trips_and_reject_whole_groups() {
    let mut s = System::standard(42, 2, 0, 1).unwrap();
    let town = own(&s, TownCentre);
    s.command(
        0,
        Command::TrainFive {
            building_id: town,
            kind: Villager,
        },
    )
    .unwrap();
    for _ in 0..300 {
        s.step()
    }
    let workers: Vec<_> = s
        .entities()
        .iter()
        .filter(|e| e.owner == Some(0) && e.kind == Villager)
        .take(7)
        .map(|e| e.id)
        .collect();
    assert_eq!(workers.len(), 7);
    let source = |kind| {
        s.entities()
            .iter()
            .find(|e| e.kind == kind && e.body_id == 0)
            .unwrap()
            .id
    };
    let (gold, berries, tree) = (source(Gold), source(Berries), source(Tree));
    let group = |resource_id, n| Command::GatherGroup {
        unit_ids: workers[..n].to_vec(),
        resource_id,
    };
    let mut legacy = s.snapshot();
    legacy.limited_workplaces = false;
    System::restore(legacy)
        .unwrap()
        .command(0, group(gold, 7))
        .unwrap();
    s.command(0, group(tree, 7)).unwrap();
    for site in [berries, gold] {
        let before = s.snapshot();
        assert!(s.command(0, group(site, 7)).is_err());
        assert_eq!(s.snapshot(), before);
        s.command(0, group(site, 6)).unwrap();
        s.command(0, group(site, 6)).unwrap();
    }
    for _ in 0..200 {
        s.step();
        if workers[..6].iter().any(|&id| {
            matches!(
                s.entity(id).unwrap().order,
                EntityOrder::ReturnResource { .. }
            )
        }) {
            break;
        }
    }
    assert!(workers[..6].iter().any(|&id| matches!(
        s.entity(id).unwrap().order,
        EntityOrder::ReturnResource { .. }
    )));
    let mut s = System::from_json(&s.to_json().unwrap()).unwrap();
    let join = Command::Gather {
        unit_id: workers[6],
        resource_id: gold,
    };
    assert!(s.command(0, join.clone()).is_err());
    s.command(
        0,
        Command::Gather {
            unit_id: workers[0],
            resource_id: tree,
        },
    )
    .unwrap();
    s.command(0, join).unwrap();
}

#[test]
fn final_epoch_limits_orders_ai_saves_and_replay() {
    use earth_sim::globe::system::EpochProfile;
    for profile in [EpochProfile::Base, EpochProfile::Expansion] {
        let original = System::with_profile(42, 2, 2, 2, 2048, profile).unwrap();
        for invalid in [0, 1, profile.last() + 1] {
            assert!(original.clone().with_end_epoch(invalid).is_none())
        }
        assert_eq!(
            original
                .clone()
                .with_end_epoch(profile.last())
                .unwrap()
                .sim_hash(),
            original.sim_hash()
        );
        let mut game = original.clone().with_end_epoch(3).unwrap();
        assert_ne!(original.sim_hash(), game.sim_hash());
        let mut log = vec![];
        let initial = game.snapshot();
        let town = own(&game, TownCentre);
        build(&mut game, &mut log, Barracks);
        let advance = Command::Advance { building_id: town };
        order(&mut game, &mut log, advance.clone());
        let mut invalid = game.snapshot();
        invalid.end_epoch = Some(2);
        assert!(System::restore(invalid).is_none());
        for _ in 0..1800 {
            game.step()
        }
        for p in game.players() {
            assert_eq!(p.epoch, 3);
            assert!(!p.space_flight);
            assert!(game.advancement(p.seat).is_none());
        }
        let mut restored = System::restore(game.snapshot()).unwrap();
        assert_eq!(
            restored.command(0, advance),
            Err(CommandError::AgeUnavailable)
        );
        assert_eq!(
            replay(initial, &log, game.tick()).unwrap().snapshot(),
            restored.snapshot()
        );
    }
}

#[test]
fn housing_is_paid_resumable_and_never_reserves_population() {
    use earth_sim::globe::system::MoraleMode;
    for epoch in [1, 15] {
        let mut game = System::standard(42, 2, 0, epoch)
            .unwrap()
            .with_shared_sites(true)
            .unwrap()
            .with_world_limit(100)
            .unwrap()
            .with_morale(MoraleMode::Standard)
            .unwrap();
        let stock = game.players()[0].stock;
        let free = game.population(0).unwrap().free;
        let start = game.snapshot();
        let mut log = vec![];
        build(&mut game, &mut log, House);
        let house = game.entity(own(&game, House)).unwrap();
        assert_eq!(house.hp, 500);
        assert_eq!(House.footprint(), 4.);
        assert_eq!(game.site_quote(House).1, 70);
        assert_eq!(game.players()[0].stock.wood, stock.wood - 50);
        assert_eq!(game.players()[0].stock.stone, stock.stone - 40);
        assert_eq!(game.population(0).unwrap().free, free);
        assert_eq!(
            replay(start.clone(), &log, game.tick()).unwrap().snapshot(),
            game.snapshot()
        );
        let mut pending = replay(start, &log, game.tick() - 20).unwrap();
        assert!(pending.morale_levels().is_empty());
        let builder_id = own(&pending, Villager);
        let refund = pending
            .construction_refund(pending.entity(builder_id).unwrap())
            .unwrap();
        assert!(refund.wood > 0 && refund.wood < 50 && refund.stone > 0 && refund.stone < 40);
        let seen_tick = pending.tick();
        pending
            .command(
                0,
                Command::CancelBuilding {
                    builder_id,
                    kind: House,
                    seen_tick,
                },
            )
            .unwrap();
        assert_eq!(
            pending.players()[0].stock.wood,
            stock.wood - 50 + refund.wood
        );
        assert_eq!(
            pending.players()[0].stock.stone,
            stock.stone - 40 + refund.stone
        );
        let mut legacy = game.snapshot();
        legacy.morale_mode = None;
        assert!(System::restore(legacy).is_none());
    }
}
