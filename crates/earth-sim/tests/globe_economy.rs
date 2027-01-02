//! Economic research on new globe matches uses the shared harvest discounts.
use earth_sim::globe::system::{Command, EntityKind, EpochProfile, JobKind, Setup, System};
use earth_sim::harvest::{gather_interval, harvest_upgrade};

fn start(economy: bool) -> System {
    System::with_landscape(42, 2, 0, 3, 2048, EpochProfile::Expansion, vec![], 1)
        .and_then(|system| system.with_shared_sites(true))
        .and_then(|system| {
            system.with_setup(Some(Setup {
                deathmatch: false,
                extra_groves: false,
                speed: 1.,
            }))
        })
        .map(System::continuous_harvest)
        .map(|system| system.with_reference_tempo(true))
        .and_then(|system| system.with_economy(economy))
        .unwrap()
}

fn own(system: &System, kind: EntityKind) -> u32 {
    system
        .entities()
        .iter()
        .find(|e| e.owner == Some(0) && e.kind == kind)
        .unwrap()
        .id
}

#[test]
fn older_matches_reject_research_and_keep_the_base_interval() {
    let mut game = start(false);
    let town = own(&game, EntityKind::TownCentre);
    assert!(game.players()[0].economy.is_none());
    assert!(
        game.command(
            0,
            Command::Research {
                building_id: town,
                tech: 4,
            },
        )
        .is_err()
    );
    assert_eq!(
        earth_sim::globe::system::gather_cost(None, EntityKind::Tree, true),
        gather_interval(true)
    );
}

#[test]
fn one_technology_is_paid_once_across_sites() {
    let mut saved = start(true).snapshot();
    let town = saved
        .entities
        .iter()
        .find(|e| e.owner == Some(0) && e.kind == EntityKind::TownCentre)
        .unwrap()
        .clone();
    // A second hall on the other side of the world.
    let id = saved.next_entity_id;
    saved.next_entity_id += 1;
    let mut second = town.clone();
    second.id = id;
    second.up = second.up.map(|v| -v);
    saved.entities.push(second);
    let mut game = System::from_json(&serde_json::to_string(&saved).unwrap()).unwrap();
    let order = |building_id| Command::Research {
        building_id,
        tech: 4,
    };
    game.command(0, order(town.id)).unwrap();
    let stock = game.players()[0].stock;
    assert!(!game.research_offers(0).iter().any(|tech| tech.id == 4));
    assert!(game.command(0, order(id)).is_err());
    assert_eq!(game.players()[0].stock, stock);
    for _ in 0..80 {
        game.step();
    }
    let copy = System::from_json(&game.to_json().unwrap()).unwrap();
    assert_eq!(copy.players()[0].economy, Some(vec![1, 4]));
}

#[test]
fn computer_players_improve_their_gathering() {
    let mut game = System::with_landscape(42, 2, 2, 3, 2048, EpochProfile::Expansion, vec![], 1)
        .and_then(|system| system.with_shared_sites(true))
        .map(System::continuous_harvest)
        .and_then(|system| system.with_economy(true))
        .unwrap();
    for _ in 0..12000 {
        game.step();
    }
    let done = game.players()[1].economy.as_ref().unwrap();
    assert!(
        done.len() > 1,
        "{done:?} in age {}",
        game.players()[1].epoch
    );
}

#[test]
fn hand_axe_shortens_wood_work_and_survives_replay() {
    let mut game = start(true);
    let town = own(&game, EntityKind::TownCentre);
    assert!(game.players()[0].economy.as_ref().unwrap().contains(&1));
    assert!(!game.players()[0].economy.as_ref().unwrap().contains(&4));
    assert!(game.research_offers(0).iter().any(|tech| tech.id == 4));
    let start = game.snapshot();
    game.command(
        0,
        Command::Research {
            building_id: town,
            tech: 4,
        },
    )
    .unwrap();
    assert_eq!(game.entity(town).unwrap().queue[0].kind, JobKind::Research);
    for _ in 0..80 {
        game.step();
    }
    assert!(game.players()[0].economy.as_ref().unwrap().contains(&4));
    assert_eq!(
        earth_sim::globe::system::gather_cost(
            game.players()[0].economy.as_deref(),
            EntityKind::Tree,
            true
        ),
        harvest_upgrade(gather_interval(true), 15)
    );
    let recorded = earth_sim::globe::system::replay(
        start,
        &[earth_sim::globe::system::RecordedCommand {
            tick: 0,
            player: 0,
            command: Command::Research {
                building_id: town,
                tech: 4,
            },
        }],
        80,
    )
    .unwrap();
    assert!(recorded.players()[0].economy.as_ref().unwrap().contains(&4));
}
