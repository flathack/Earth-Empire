use earth_sim::strategic::{
    ATOMIC_INNER_DAMAGE, ATOMIC_INNER_RADIUS, ATOMIC_OUTER_DAMAGE, ATOMIC_OUTER_RADIUS, Airspace,
    CONV_INNER_DAMAGE, CONV_INNER_RADIUS, CONV_OUTER_DAMAGE, CONV_OUTER_RADIUS, CraftKind,
    CraftPhase, DefenseKind, Error, GroundKind, SAM_RANGE, STINGER_RANGE, aa_hit_damage,
    blast_damage,
};

#[test]
fn epochs_and_profiles_gate_air_defense_and_strategic_weapons() {
    assert_eq!(Airspace::new(false, 15), Err(Error::Epoch));
    assert!(Airspace::new(true, 15).is_ok());

    let mut early = Airspace::new(false, 9).unwrap();
    assert_eq!(
        early.add_ground(0, GroundKind::Airfield, [-10.0, 0.0], 11000, 3.0),
        Err(Error::Epoch)
    );
    assert_eq!(
        early.add_defense(0, DefenseKind::Flak, [0.0, 0.0]),
        Err(Error::Epoch)
    );

    let mut wwi = Airspace::new(false, 10).unwrap();
    let base = wwi
        .add_ground(0, GroundKind::Airfield, [-20.125, 4.375], 11000, 3.0)
        .unwrap();
    assert!(wwi.add_defense(1, DefenseKind::Flak, [15.25, -2.5]).is_ok());
    assert_eq!(
        wwi.add_defense(1, DefenseKind::Stinger, [15.0, 0.0]),
        Err(Error::Epoch)
    );
    assert_eq!(
        wwi.add_aircraft(base, CraftKind::AtomicBomber),
        Err(Error::Epoch)
    );
    assert!(wwi.add_aircraft(base, CraftKind::StrategicBomber).is_ok());
    assert_eq!(
        wwi.add_ground(0, GroundKind::MissileSilo, [-25.0, 0.0], 900, 6.0),
        Err(Error::Epoch)
    );

    let mut wwii = Airspace::new(false, 11).unwrap();
    let base11 = wwii
        .add_ground(0, GroundKind::Airfield, [-20.0, 0.0], 11000, 3.0)
        .unwrap();
    assert!(wwii.add_aircraft(base11, CraftKind::AtomicBomber).is_ok());
}

#[test]
fn stinger_and_sam_respect_exact_range_sight_and_parked_stealth() {
    for expansion in [false, true] {
        // Stinger (object 19, attack 55, class 40): 125% vs Fighter (family 5, armor 0) => 69.
        assert_eq!(
            aa_hit_damage(DefenseKind::Stinger, CraftKind::Fighter, expansion),
            69
        );
        // 100% vs StrategicBomber (armor 2) => 53; AtomicBomber (armor 4) => 51.
        assert_eq!(
            aa_hit_damage(DefenseKind::Stinger, CraftKind::StrategicBomber, expansion),
            53
        );
        assert_eq!(
            aa_hit_damage(DefenseKind::Stinger, CraftKind::AtomicBomber, expansion),
            51
        );

        let mut space = Airspace::new(expansion, 12).unwrap();
        let base = space
            .add_ground(0, GroundKind::Airfield, [0.0, 0.0], 11000, 3.0)
            .unwrap();
        let fighter = space.add_aircraft(base, CraftKind::Fighter).unwrap();
        // SAM at [14.0, 0.0] has range 14.0 m but own sight 10.0 m.
        let _sam = space
            .add_defense(1, DefenseKind::Sam, [SAM_RANGE, 0.0])
            .unwrap();
        // Parked aircraft is hidden and never targeted even if spotted.
        assert!(!space.visible_aircraft(1, fighter));
        space.step();
        assert_eq!(space.aa_shots(), 0);
        assert_eq!(space.craft(fighter).unwrap().hp, CraftKind::Fighter.hp());

        // Dispatch fighter away so it starts airborne at [0, 0]: within SAM range (14.0)
        // but outside SAM own sight (10.0) -> still invisible and unengaged!
        space.dispatch(fighter, [-10.0, 0.0]).unwrap();
        assert!(!space.visible_aircraft(1, fighter));
        space.step();
        assert_eq!(space.aa_shots(), 0);

        // Now add a forward spotter at [5.0, 0.0] with sight 8.0 -> reveals fighter at [-1.2, 0.0],
        // which is at distance 15.2 > SAM_RANGE (14.0), so SAM still cannot fire.
        space
            .add_ground(1, GroundKind::Infantry, [5.0, 0.0], 100, 8.0)
            .unwrap();
        assert!(space.visible_aircraft(1, fighter));
        space.step();
        assert_eq!(space.aa_shots(), 0);

        // Stinger at [0.0, STINGER_RANGE + 0.01] vs fighter dispatched to [0.0, 0.0]:
        let mut edge = Airspace::new(expansion, 12).unwrap();
        let eb = edge
            .add_ground(0, GroundKind::Airfield, [0.0, 0.0], 11000, 3.0)
            .unwrap();
        let f = edge.add_aircraft(eb, CraftKind::Fighter).unwrap();
        edge.add_defense(1, DefenseKind::Stinger, [0.0, STINGER_RANGE + 0.01])
            .unwrap();
        edge.dispatch(f, [0.0, -5.0]).unwrap();
        edge.step();
        assert_eq!(edge.aa_shots(), 0);

        // Stinger at exact STINGER_RANGE hits on tick 1.
        let mut exact = Airspace::new(expansion, 12).unwrap();
        let eb2 = exact
            .add_ground(0, GroundKind::Airfield, [0.0, 0.0], 11000, 3.0)
            .unwrap();
        let f2 = exact.add_aircraft(eb2, CraftKind::Fighter).unwrap();
        exact
            .add_defense(1, DefenseKind::Stinger, [0.0, STINGER_RANGE])
            .unwrap();
        exact.dispatch(f2, [0.0, -5.0]).unwrap();
        exact.step();
        assert_eq!(exact.aa_shots(), 1);
        assert_eq!(exact.craft(f2).unwrap().hp, CraftKind::Fighter.hp() - 69);
    }
}

#[test]
fn aa_interception_destroys_atomic_bomber_before_payload_release() {
    let mut space = Airspace::new(false, 12).unwrap();
    let base = space
        .add_ground(0, GroundKind::Airfield, [-20.0, 0.0], 11000, 3.0)
        .unwrap();
    let bomber = space.add_aircraft(base, CraftKind::AtomicBomber).unwrap();
    let target_town = space
        .add_ground(1, GroundKind::Building, [20.0, 0.0], 4000, 8.0)
        .unwrap();
    // Forward radar + dense SAM corridor along the approach.
    space
        .add_ground(1, GroundKind::Building, [0.0, 0.0], 800, 22.0)
        .unwrap();
    for x in [2.0, 6.0, 10.0, 14.0] {
        space.add_defense(1, DefenseKind::Sam, [x, 4.0]).unwrap();
        space.add_defense(1, DefenseKind::Sam, [x, -4.0]).unwrap();
    }
    space.dispatch(bomber, [20.0, 0.0]).unwrap();
    for _ in 0..80 {
        space.step();
    }
    assert_eq!(space.craft(bomber).unwrap().hp, 0);
    assert!(space.blasts().is_empty());
    assert_eq!(space.ground(target_town).unwrap().hp, 4000);
}

#[test]
fn strategic_blast_checks_exact_rings_friendly_fire_and_submerged_immunity() {
    assert_eq!(
        blast_damage(false, CONV_INNER_RADIUS, 0.0),
        CONV_INNER_DAMAGE
    );
    assert_eq!(
        blast_damage(false, CONV_INNER_RADIUS + 0.01, 0.0),
        CONV_OUTER_DAMAGE
    );
    assert_eq!(
        blast_damage(false, CONV_OUTER_RADIUS, 0.0),
        CONV_OUTER_DAMAGE
    );
    assert_eq!(blast_damage(false, CONV_OUTER_RADIUS + 0.01, 0.0), 0);

    assert_eq!(
        blast_damage(true, ATOMIC_INNER_RADIUS, 0.0),
        ATOMIC_INNER_DAMAGE
    );
    assert_eq!(
        blast_damage(true, ATOMIC_INNER_RADIUS + 0.01, 0.0),
        ATOMIC_OUTER_DAMAGE
    );
    assert_eq!(
        blast_damage(true, ATOMIC_OUTER_RADIUS, 0.0),
        ATOMIC_OUTER_DAMAGE
    );
    assert_eq!(blast_damage(true, ATOMIC_OUTER_RADIUS + 0.01, 0.0), 0);
    assert_eq!(blast_damage(true, f64::NAN, 0.0), 0);

    let mut space = Airspace::new(true, 15).unwrap();
    let base = space
        .add_ground(0, GroundKind::Airfield, [-25.0, 0.0], 11000, 3.0)
        .unwrap();
    let bomber = space.add_aircraft(base, CraftKind::AtomicBomber).unwrap();
    let enemy_core = space
        .add_ground(1, GroundKind::Building, [20.0, 0.0], 2000, 6.0)
        .unwrap();
    let enemy_ring = space
        .add_ground(1, GroundKind::Ship, [30.0, 0.0], 900, 6.0)
        .unwrap();
    let enemy_safe = space
        .add_ground(1, GroundKind::Infantry, [30.01, 0.0], 100, 6.0)
        .unwrap();
    let enemy_sub = space
        .add_ground(1, GroundKind::Submarine, [21.0, 0.0], 300, 6.0)
        .unwrap();
    let friendly_core = space
        .add_ground(0, GroundKind::Infantry, [17.0, 0.0], 100, 6.0)
        .unwrap();

    space.dispatch(bomber, [20.0, 0.0]).unwrap();
    for _ in 0..70 {
        space.step();
    }
    assert_eq!(space.blasts().len(), 1);
    let blast = &space.blasts()[0];
    assert!(blast.atomic);
    assert_eq!(blast.victims, 3);
    assert_eq!(blast.friendly_victims, 1);
    assert_eq!(space.ground(enemy_core).unwrap().hp, 800);
    assert_eq!(space.ground(enemy_ring).unwrap().hp, 450);
    assert_eq!(space.ground(enemy_safe).unwrap().hp, 100);
    assert_eq!(space.ground(enemy_sub).unwrap().hp, 300);
    assert_eq!(space.ground(friendly_core).unwrap().hp, 0);
    assert_eq!(space.craft(bomber).unwrap().phase, CraftPhase::Returning);
}

#[test]
fn missile_interception_requires_ready_battery_and_radar_while_base_loss_diverts_bomber() {
    let mut space = Airspace::new(true, 15).unwrap();
    let silo = space
        .add_ground(0, GroundKind::MissileSilo, [-40.0, 0.0], 1200, 6.0)
        .unwrap();
    let target = space
        .add_ground(1, GroundKind::Building, [40.0, 0.0], 2000, 6.0)
        .unwrap();
    let abm = space
        .add_defense(1, DefenseKind::AntiMissile, [30.0, 0.0])
        .unwrap();
    // Forward radar lets ABM intercept at its full 16 m envelope (beyond its 12 m own sight).
    space
        .add_ground(1, GroundKind::Building, [16.0, 0.0], 500, 10.0)
        .unwrap();

    let m1 = space.launch_missile(silo, [40.0, 0.0]).unwrap();
    assert_eq!(
        space.launch_missile(silo, [40.0, 0.0]),
        Err(Error::Cooldown)
    );
    for _ in 0..45 {
        space.step();
    }
    assert!(space.missile(m1).unwrap().intercepted);
    assert!(!space.missile(m1).unwrap().detonated);
    assert_eq!(space.intercepted_missiles(), 1);
    assert_eq!(space.ground(target).unwrap().hp, 2000);

    // Destroy ABM battery, wait for silo reload, launch second missile -> detonates on target.
    space.hurt_defense(abm, 900).unwrap();
    for _ in 0..140 {
        space.step();
    }
    let m2 = space.launch_missile(silo, [40.0, 0.0]).unwrap();
    for _ in 0..45 {
        space.step();
    }
    assert!(!space.missile(m2).unwrap().intercepted);
    assert!(space.missile(m2).unwrap().detonated);
    assert_eq!(space.ground(target).unwrap().hp, 800);

    // Returning bomber diverts to alternate surviving airfield when home airfield is destroyed.
    let home = space
        .add_ground(0, GroundKind::Airfield, [-30.0, 10.0], 11000, 3.0)
        .unwrap();
    let backup = space
        .add_ground(0, GroundKind::Airfield, [-30.0, -10.0], 11000, 3.0)
        .unwrap();
    let parked = space.add_aircraft(home, CraftKind::Fighter).unwrap();
    let bomber = space
        .add_aircraft(home, CraftKind::StrategicBomber)
        .unwrap();
    space.dispatch(bomber, [-10.0, 10.0]).unwrap();
    for _ in 0..5 {
        space.step();
    }
    space.destroy_ground(home).unwrap();
    // Parked craft dies with home airfield; airborne bomber survives and diverts to backup.
    assert_eq!(space.craft(parked).unwrap().hp, 0);
    assert!(space.craft(bomber).unwrap().hp > 0);
    for _ in 0..80 {
        space.step();
    }
    let landed = space.craft(bomber).unwrap();
    assert_eq!(landed.phase, CraftPhase::Parked);
    assert_eq!(landed.home, backup);
    assert_eq!(landed.point, [-30.0, -10.0]);
}
