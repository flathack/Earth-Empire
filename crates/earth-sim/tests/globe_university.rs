//! University with sight and masonry research on the globe (#621).
use earth_sim::globe::system::{
    Command, CommandError, EntityKind, EntityKind::*, Setup, Stock, System,
};

fn game(epoch: u8, university: bool, ai: u8) -> System {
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
        .and_then(|s| s.with_economy(true))
        .and_then(|s| s.with_medicine(true))
        .and_then(|s| s.with_university(university))
        .unwrap()
}

fn own(game: &System, kind: EntityKind) -> u32 {
    game.entities()
        .iter()
        .find(|e| e.owner == Some(0) && e.kind == kind)
        .unwrap()
        .id
}

fn found(game: &mut System, kind: EntityKind) -> Result<(), CommandError> {
    let builder_id = own(game, Villager);
    let town = game
        .entity(own(game, TownCentre))
        .unwrap()
        .pose(game.body(0).unwrap())
        .unwrap();
    let mut last = Err(CommandError::BlockedSite);
    for i in 0..64 {
        let site = town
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
        if !matches!(
            last,
            Err(CommandError::BlockedSite | CommandError::NotDryLand)
        ) {
            break;
        }
    }
    last
}

fn finish(game: &mut System, kind: EntityKind) -> u32 {
    found(game, kind).unwrap();
    for _ in 0..800 {
        game.step();
        if game
            .entities()
            .iter()
            .any(|e| e.owner == Some(0) && e.kind == kind)
        {
            return own(game, kind);
        }
    }
    panic!("{kind:?} never finished")
}

fn study(game: &mut System, building_id: u32, key: &str) -> Result<(), CommandError> {
    let (tech, ticks) = game
        .research_offers(0)
        .into_iter()
        .find(|t| t.key == key)
        .map(|t| (t.id, t.ticks))
        .ok_or(CommandError::AgeUnavailable)?;
    game.command(0, Command::Research { building_id, tech })?;
    for _ in 0..ticks {
        game.step();
    }
    Ok(())
}

#[test]
fn prices_and_ages_match_the_rectangular_maps() {
    // Key, age, wood, stone, iron, ticks. Same rows as docs/gebaeudeforschung.md.
    let rows: Vec<_> = earth_sim::globe::system::economy_catalogue()
        .into_iter()
        .filter(|t| t.site == University && t.resource.key() != "universityWard")
        .map(|t| {
            assert_eq!((t.food, t.gold), (0, 0));
            (t.key, t.epoch, t.wood, t.stone, t.iron, t.ticks)
        })
        .collect();
    assert_eq!(
        rows,
        [
            ("oilLamp", 3, 100, 0, 50, 50),
            ("lantern", 6, 100, 0, 75, 50),
            ("gasLamp", 9, 150, 0, 100, 50),
            ("pulley", 4, 300, 200, 0, 80),
            ("concrete", 8, 325, 225, 0, 80),
            ("buildingCodes", 12, 350, 250, 0, 80),
        ]
    );
    assert_eq!(
        University.cost(),
        Stock {
            wood: 175,
            stone: 50,
            ..Stock::default()
        }
    );
    assert_eq!((University.build_ticks(), University.max_hp()), (110, 1000));
}

#[test]
fn lamps_and_masonry_reach_every_building_but_no_wonder() {
    let mut game = game(4, true, 0);
    // The oil lamp belongs to an earlier age, the pulley to this one.
    let town = own(&game, TownCentre);
    assert_eq!(
        game.sight(game.entity(town).unwrap()),
        TownCentre.sight() + 1.
    );
    assert_eq!(game.entity(town).unwrap().max_hp, 900);
    let unit = own(&game, Villager);
    assert_eq!(game.sight(game.entity(unit).unwrap()), Villager.sight());

    let hall = finish(&mut game, University);
    assert_eq!(game.entity(hall).unwrap().max_hp, 1000);
    let mut state = game.snapshot();
    state.entities.iter_mut().find(|e| e.id == town).unwrap().hp = 301;
    let mut game = System::restore(state).unwrap();
    study(&mut game, hall, "pulley").unwrap();
    let (walls, main) = (game.entity(hall).unwrap(), game.entity(town).unwrap());
    assert_eq!((walls.hp, walls.max_hp), (1500, 1500));
    assert_eq!((main.hp, main.max_hp), (452, 1350));
    // Later sites start with the better walls.
    let house = finish(&mut game, Granary);
    assert_eq!(game.entity(house).unwrap().max_hp, Granary.max_hp() * 3 / 2);
    assert_eq!(
        study(&mut game, hall, "concrete"),
        Err(CommandError::AgeUnavailable)
    );
    assert_eq!(game.players()[0].building_hp(Zeus), Zeus.max_hp());

    let copy = System::from_json(&game.to_json().unwrap()).unwrap();
    assert_eq!(copy.sim_hash(), game.sim_hash());
    // Strength without the research behind it is rejected.
    let mut state = game.snapshot();
    let e = state.entities.iter_mut().find(|e| e.id == hall).unwrap();
    (e.hp, e.max_hp) = (2000, 2000);
    assert!(System::restore(state).is_none());
}

#[test]
fn earlier_matches_keep_their_buildings() {
    let mut old = game(12, false, 0);
    assert!(!old.to_json().unwrap().contains("university"));
    assert_eq!(
        found(&mut old, University),
        Err(CommandError::InvalidTarget)
    );
    assert!(old.research_offers(0).iter().all(|t| t.site != University));
    let town = old.entity(own(&old, TownCentre)).unwrap();
    assert_eq!((town.max_hp, old.sight(town)), (900, TownCentre.sight()));
    let fresh = game(12, true, 0);
    let town = fresh.entity(own(&fresh, TownCentre)).unwrap();
    // Two of three steps precede the twelfth age, and all three lamps.
    assert_eq!((town.max_hp, town.hp), (1800, 1800));
    assert_eq!(fresh.sight(town), TownCentre.sight() + 3.);
}

#[test]
fn computer_players_build_it_and_study() {
    let mut game = game(8, true, 2);
    for _ in 0..12_000 {
        game.step();
        if game.players()[1].economy.as_ref().unwrap().contains(&50) {
            return;
        }
    }
    panic!("no concrete after 12000 steps")
}
