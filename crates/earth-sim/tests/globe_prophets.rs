//! Prophets, calamities and temple wards on the globe (#621).
use earth_sim::{
    faith::{affliction_ticks, disaster_stat, faith_hp},
    globe::{
        Vector,
        system::{
            Command, CommandError, Entity, EntityKind, EntityKind::*, MoraleMode, PlayerState,
            Setup, Spell, System, WonderRule,
        },
    },
};

fn rank(player: &PlayerState, ids: std::ops::RangeInclusive<u8>) -> u32 {
    let done = player.economy.iter().flatten();
    done.filter(|id| ids.contains(*id)).count() as u32
}

fn game(epoch: u8, prophets: bool, ai: u8) -> System {
    System::standard(42, 2, ai, epoch)
        .and_then(|s| s.with_shared_sites(true))
        .and_then(|s| s.with_morale(MoraleMode::Standard))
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
        .and_then(|s| s.with_world_limit(0))
        .and_then(|s| s.with_economy(true))
        .and_then(|s| s.with_medicine(true))
        .and_then(|s| s.with_workshop(true))
        .and_then(|s| s.with_university(true))
        .and_then(|s| s.with_clergy(true))
        .and_then(|s| s.with_prophets(prophets))
        .and_then(|s| s.with_wonders(Some(WonderRule::default())))
        .unwrap()
}

/// Put a finished entity next to the home town of the first seat.
fn place(game: System, owner: u8, kind: EntityKind, metres: f64, angle: f64) -> (System, u32) {
    let body = game.body(0).unwrap();
    let pose = game
        .entities()
        .iter()
        .find(|e| e.owner == Some(0) && e.kind == TownCentre)
        .and_then(|e| e.pose(body))
        .and_then(|p| p.turn(angle)?.advance(40. + metres))
        .unwrap();
    let mut state = game.snapshot();
    let player = state.players[usize::from(owner)].clone();
    let model = state
        .entities
        .iter()
        .find(|e| {
            e.owner == Some(owner) && e.kind == if kind == Soldier { Soldier } else { Villager }
        })
        .unwrap()
        .clone();
    let id = state.next_entity_id;
    state.next_entity_id += 1;
    let hp = match kind {
        Soldier => model.max_hp,
        Priest => faith_hp(false, rank(&player, 57..=61)) as i32,
        Prophet => faith_hp(true, rank(&player, 73..=76)) as i32,
        Villager => model.max_hp,
        _ => player.building_hp(kind),
    };
    state.entities.push(Entity {
        id,
        kind,
        up: pose.up(),
        forward: pose.forward(),
        hp,
        max_hp: hp,
        power: (kind == Prophet).then_some(100),
        ..model
    });
    (System::restore(state).unwrap(), id)
}

fn strike(game: &mut System, unit_id: u32, spell: Spell, target: u32) -> Result<(), CommandError> {
    let up = game.entity(target).unwrap().up;
    let (target_id, target_up) = if spell.targeted() {
        (Some(target), None)
    } else {
        (None, Some(up))
    };
    game.command(
        0,
        Command::Invoke {
            unit_id,
            spell,
            target_id,
            target_up,
        },
    )
}

fn run(game: &mut System, ticks: u32) {
    for _ in 0..ticks {
        game.step();
    }
}

fn hp(game: &System, id: u32) -> i32 {
    game.entity(id).map_or(0, |e| e.hp)
}

#[test]
fn energy_is_paid_at_once_and_renews_slowly() {
    let (game, prophet) = place(game(4, true, 0), 0, Prophet, 0., 0.);
    let (mut game, hall) = place(game, 1, Granary, 15., 0.);
    strike(&mut game, prophet, Spell::Earthquake, hall).unwrap();
    let e = game.entity(prophet).unwrap();
    assert_eq!((e.power, e.cooldown), (Some(30), 40));
    assert_eq!(
        strike(&mut game, prophet, Spell::Firestorm, hall),
        Err(CommandError::Recovering)
    );
    run(&mut game, 40);
    assert_eq!(game.entity(prophet).unwrap().power, Some(38));
    assert_eq!(
        strike(&mut game, prophet, Spell::Firestorm, hall),
        Err(CommandError::InsufficientResources)
    );
}

#[test]
fn earthquakes_shake_buildings_and_spare_people() {
    let (game, prophet) = place(game(4, true, 0), 0, Prophet, 0., 0.);
    let (game, hall) = place(game, 1, Granary, 15., 0.);
    let (game, far) = place(game, 1, House, 15., 1.);
    let (mut game, soldier) = place(game, 1, Soldier, 8., 0.);
    let whole = [hall, far, soldier].map(|id| hp(&game, id));
    strike(&mut game, prophet, Spell::Earthquake, hall).unwrap();
    run(&mut game, 9);
    assert!(game.calamities().is_empty());
    run(&mut game, 6);
    // Half way through, the field is part of the saved match.
    assert_eq!(game.calamities().len(), 1);
    let mut game = System::from_json(&game.to_json().unwrap()).unwrap();
    run(&mut game, 20);
    assert!(game.calamities().is_empty());
    let (pulses, damage) = (disaster_stat(1, 2) as i32, disaster_stat(1, 3) as i32);
    assert_eq!(
        [hall, far, soldier].map(|id| hp(&game, id)),
        [whole[0] - pulses * damage, whole[1], whole[2]]
    );
}

#[test]
fn fire_spreads_once_and_burns_out() {
    let (game, prophet) = place(game(4, true, 0), 0, Prophet, 0., 0.);
    let (game, first) = place(game, 1, House, 12., 0.);
    let (game, second) = place(game, 1, House, 16.9, 0.);
    let (mut game, far) = place(game, 1, House, 12., 1.);
    let whole = hp(&game, first);
    strike(&mut game, prophet, Spell::Firestorm, first).unwrap();
    run(&mut game, 10);
    assert!(game.entity(first).unwrap().burning.is_some());
    run(&mut game, 60);
    let damage = disaster_stat(0, 3) as i32;
    assert_eq!(
        hp(&game, first),
        whole - disaster_stat(0, 2) as i32 * damage
    );
    assert!(hp(&game, second) < whole && hp(&game, second) > hp(&game, first));
    assert_eq!(hp(&game, far), whole);
    assert!(game.entities().iter().all(|e| e.burning.is_none()));
}

#[test]
fn illness_weakens_people_and_plague_travels() {
    let (game, prophet) = place(game(6, true, 0), 0, Prophet, 0., 0.);
    let (game, sick) = place(game, 1, Villager, 14., 0.);
    let (game, near) = place(game, 1, Soldier, 15.5, 0.);
    let (mut game, far) = place(game, 1, Soldier, 14., 1.);
    let whole = [near, far].map(|id| hp(&game, id));
    strike(&mut game, prophet, Spell::Malaria, sick).unwrap();
    run(&mut game, 10);
    assert_eq!(
        game.entity(sick).unwrap().affliction.unwrap().left,
        affliction_ticks(4)
    );
    run(&mut game, affliction_ticks(4) + 260);
    // Malaria alone never kills.
    assert!(hp(&game, sick) >= 1);
    assert!(hp(&game, near) < whole[0]);
    assert_eq!(hp(&game, far), whole[1]);

    run(&mut game, 300);
    let before = hp(&game, near);
    strike(&mut game, prophet, Spell::Plague, sick).unwrap();
    run(&mut game, 10 + affliction_ticks(5) * 2);
    assert!(hp(&game, near) < before);
    assert_eq!(hp(&game, far), whole[1]);
}

#[test]
fn volcanoes_hit_several_places_and_temples_keep_them_away() {
    let (game, prophet) = place(game(6, true, 0), 0, Prophet, 0., 0.);
    let (game, hall) = place(game, 1, Barracks, 15., 0.);
    let (mut open, _) = place(game.clone(), 0, House, 30., 3.);
    let whole = hp(&open, hall);
    strike(&mut open, prophet, Spell::Volcano, hall).unwrap();
    run(&mut open, 10);
    let first: Vector = open.impact(&open.calamities()[0]).unwrap();
    run(&mut open, 15);
    assert_ne!(open.impact(&open.calamities()[0]).unwrap(), first);
    run(&mut open, 90);
    assert!(open.calamities().is_empty());
    assert!(hp(&open, hall) < whole);

    // The ward of a strange temple covers eight metres for everyone to see.
    let (mut safe, _) = place(game.clone(), 1, Temple, 22., 0.);
    assert_eq!(
        strike(&mut safe, prophet, Spell::Volcano, hall),
        Err(CommandError::InvalidTarget)
    );
    // Beyond that, research silently stops the calamity at the end.
    let (mut hidden, _) = place(game, 1, Temple, 24., 0.);
    strike(&mut hidden, prophet, Spell::Volcano, hall).unwrap();
    run(&mut hidden, 30);
    assert!(hidden.calamities().is_empty());
    assert_eq!(hp(&hidden, hall), whole);
    assert!(hidden.entity(prophet).unwrap().power.unwrap() < 10);
}

#[test]
fn matches_without_prophets_keep_their_rules() {
    let (mut old, temple) = place(game(6, false, 0), 0, Temple, 0., 0.);
    let json = old.to_json().unwrap();
    for word in ["prophets", "calamities", "power", "affliction", "burning"] {
        assert!(!json.contains(word), "{word}");
    }
    let train = |kind| Command::Train {
        building_id: temple,
        kind,
    };
    assert_eq!(
        old.command(0, train(Prophet)),
        Err(CommandError::InvalidTarget)
    );
    assert!(
        old.research_offers(0)
            .iter()
            .all(|t| !t.key.starts_with("prophet") && !t.key.starts_with("temple"))
    );
    let (mut fresh, temple) = place(game(6, true, 0), 0, Temple, 0., 0.);
    fresh
        .command(
            0,
            Command::Train {
                building_id: temple,
                kind: Prophet,
            },
        )
        .unwrap();
    run(&mut fresh, 100);
    let prophet = fresh.entities().iter().find(|e| e.kind == Prophet).unwrap();
    assert_eq!(
        (prophet.max_hp, prophet.power),
        (faith_hp(true, 2) as i32, Some(100))
    );
    assert_eq!(fresh.players()[0].prophecy().unwrap().range, 20.);
}
