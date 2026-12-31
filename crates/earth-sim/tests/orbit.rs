use earth_sim::damage::{Hit, Rounding};
use earth_sim::orbit::powers::{ALL as ALL_POWERS, Power};
use earth_sim::orbit::space::{Board, Domain, PLANET_RADIUS, PLANETS};
use earth_sim::orbit::{
    Error::*, METEOR_COST, METEOR_DAMAGE, METEOR_PULSES, METEOR_RADIUS, ORBITAL_STATION_RADIUS,
    PowerOrder, PowerOrder::*, Resource::*, Role, Role::*, SPACE_DOCK_REPAIR_TICKS,
    SPACE_TURRET_DAMAGE, SPACE_TURRET_RANGE, Sector, Stock,
};

fn advance(s: &mut Sector, ticks: u32) {
    for _ in 0..ticks {
        s.step();
    }
}

fn hit(attack: f64) -> Hit {
    Hit {
        attack,
        armor: 0.0,
        weapon: 0,
        target_weapon: 0,
        family_percent: 100,
        morale: 0.0,
        morale_limit: 10.0,
        rounding: Rounding::Nearest,
        height_probe: None,
        status_probe: false,
        computer_percent: 100,
    }
}

#[test]
fn all_23_civilizations_enforce_epoch_bounds_and_profile_switch_isolation() {
    assert_eq!(ALL_POWERS.len(), 23);
    for (idx, &power) in ALL_POWERS.iter().enumerate() {
        let preset = (idx + 1) as u32;
        assert_eq!(Power::for_preset(true, preset), Some(power));
        assert_eq!(Power::for_preset(false, preset), None);
        let spec = power.spec();
        assert!((1..=15).contains(&spec.min_epoch));
        assert!((spec.min_epoch..=15).contains(&spec.max_epoch));
        assert!(spec.cooldown > 0);
        if spec.min_epoch > 1 {
            assert!(!power.allows_epoch(spec.min_epoch - 1));
        }
        assert!(power.allows_epoch(spec.min_epoch));
        assert!(power.allows_epoch(spec.max_epoch));
        if spec.max_epoch < 15 {
            assert!(!power.allows_epoch(spec.max_epoch + 1));
        }

        // EE refuses assigning any AoC civilization preset.
        let mut ee = Sector::new(false, spec.min_epoch.min(14), 12).unwrap();
        assert_eq!(ee.assign_civ(0, preset), Err(Profile));
        assert_eq!(ee.civ_power(0), None);

        // Switching from AoC to EE clears the assigned power and clamps epoch to <= 14.
        let mut aoc = Sector::new(true, spec.max_epoch, 12).unwrap();
        assert_eq!(aoc.assign_civ(0, preset), Ok(power));
        assert_eq!(aoc.civ_power(0), Some(power));
        aoc.switch_profile(false).unwrap();
        assert!(!aoc.expansion());
        assert!(aoc.epoch() <= 14);
        assert_eq!(aoc.civ_power(0), None);
        assert_eq!(aoc.assign_civ(0, preset), Err(Profile));
    }
}

#[test]
fn civ_powers_1_to_8_activation_duration_and_countermeasures() {
    // 1. Flaming Arrows (3..=9, dur 60, cd 120): fire DoT, extinguished as countermeasure.
    {
        let mut s = Sector::new(true, 2, 10).unwrap();
        s.assign_civ(0, 1).unwrap();
        let archer = s.add(0, Archer, [-32.0, 0.0], 80).unwrap();
        let enemy_tower = s.add(1, Tower, [-24.0, 0.0], 400).unwrap();
        assert_eq!(
            s.activate_power(
                0,
                FlamingArrows {
                    archer,
                    target: enemy_tower
                }
            ),
            Err(Epoch)
        );
        s.set_epoch(10).unwrap();
        assert_eq!(
            s.activate_power(
                0,
                FlamingArrows {
                    archer,
                    target: enemy_tower
                }
            ),
            Err(Epoch)
        );
        s.set_epoch(5).unwrap();
        s.activate_power(
            0,
            FlamingArrows {
                archer,
                target: enemy_tower,
            },
        )
        .unwrap();
        assert_eq!(
            s.activate_power(
                0,
                FlamingArrows {
                    archer,
                    target: enemy_tower
                }
            ),
            Err(Busy)
        );
        advance(&mut s, 20);
        assert_eq!(s.get(enemy_tower).unwrap().hp, 394);
        // Countermeasure: extinguish stops further burn damage.
        s.extinguish(1, enemy_tower).unwrap();
        advance(&mut s, 50);
        assert_eq!(s.get(enemy_tower).unwrap().hp, 394);
        // Profile switch while burning also clears fire.
        advance(&mut s, 50);
        s.activate_power(
            0,
            FlamingArrows {
                archer,
                target: enemy_tower,
            },
        )
        .unwrap();
        s.switch_profile(false).unwrap();
        advance(&mut s, 30);
        assert_eq!(s.get(enemy_tower).unwrap().hp, 394);
    }

    // 2. Spoils of War (1..=15, cd 80): 3 kills spawn free citizen; full pop blocks it.
    {
        let mut s = Sector::new(true, 3, 2).unwrap();
        s.assign_civ(0, 2).unwrap();
        let town = s.add(0, Town, [-36.0, 0.0], 1000).unwrap();
        let killer = s.add(0, Infantry, [-30.0, 0.0], 100).unwrap();
        assert_eq!(s.activate_power(0, SpoilsOfWar { town }), Err(Power));
        for i in 0..3 {
            let foe = s.add(1, Infantry, [-29.0, i as f64], 10).unwrap();
            s.strike(killer, foe, hit(30.0), 0, false).unwrap();
        }
        s.activate_power(0, SpoilsOfWar { town }).unwrap();
        // Now at pop 2/2: another 3 kills cannot spawn because pop cap blocks it.
        advance(&mut s, 80);
        for i in 0..3 {
            let foe = s.add(1, Infantry, [-29.0, i as f64], 10).unwrap();
            s.strike(killer, foe, hit(30.0), 0, false).unwrap();
        }
        assert_eq!(s.activate_power(0, SpoilsOfWar { town }), Err(Full));
    }

    // 3. Adaptation (1..=15, dur 100, cd 150): converting enemy town boosts morale/stocks; University blocks.
    {
        let mut s = Sector::new(true, 4, 10).unwrap();
        s.assign_civ(0, 3).unwrap();
        let priest = s.add(0, Priest, [-30.0, 0.0], 100).unwrap();
        let soldier = s.add(0, Infantry, [-32.0, 0.0], 100).unwrap();
        let enemy_town = s.add(1, Town, [-24.0, 0.0], 1000).unwrap();
        let uni = s.add(1, University, [-24.0, 6.0], 800).unwrap();
        // Countermeasure: University ward protects enemy town.
        assert_eq!(
            s.activate_power(0, Adaptation { priest, enemy_town }),
            Err(Protected)
        );
        s.hurt(uni, 800).unwrap();
        let gold_before = s.stock(0).unwrap().gold;
        s.activate_power(0, Adaptation { priest, enemy_town })
            .unwrap();
        assert_eq!(s.get(enemy_town).unwrap().owner, 0);
        assert_eq!(s.stock(0).unwrap().gold, gold_before + 150);
        assert_eq!(s.morale(soldier, 1).unwrap(), 3);
        advance(&mut s, 99);
        assert_eq!(s.morale(soldier, 1).unwrap(), 3);
        s.step();
        assert_eq!(s.morale(soldier, 1).unwrap(), 1);
    }

    // 4. Priest Tower (3..=15, dur 80, cd 40): extended 12 m range; destroying tower interrupts.
    {
        let mut s = Sector::new(true, 2, 10).unwrap();
        s.assign_civ(0, 4).unwrap();
        let priest = s.add(0, Priest, [-36.0, 0.0], 100).unwrap();
        let tower = s.add(0, Tower, [-34.0, 0.0], 400).unwrap();
        let foe = s.add(1, Infantry, [-22.0, 0.0], 100).unwrap();
        assert_eq!(
            s.activate_power(
                0,
                PriestTower {
                    priest,
                    tower,
                    target: foe
                }
            ),
            Err(Epoch)
        );
        s.set_epoch(3).unwrap();
        s.activate_power(
            0,
            PriestTower {
                priest,
                tower,
                target: foe,
            },
        )
        .unwrap();
        assert_eq!(s.get(priest).unwrap().garrisoned_in, Some(tower));
        advance(&mut s, 15);
        // Countermeasure: destroying the tower cancels the conversion channel.
        s.hurt(tower, 400).unwrap();
        advance(&mut s, 25);
        assert_eq!(s.get(foe).unwrap().owner, 1);
        assert_eq!(s.get(priest).unwrap().garrisoned_in, None);
        // Rebuild tower and complete conversion + verify garrison ejects after 80 ticks.
        let tower2 = s.add(0, Tower, [-34.0, 0.0], 400).unwrap();
        s.activate_power(
            0,
            PriestTower {
                priest,
                tower: tower2,
                target: foe,
            },
        )
        .unwrap();
        advance(&mut s, 30);
        assert_eq!(s.get(foe).unwrap().owner, 0);
        advance(&mut s, 49);
        assert_eq!(s.get(priest).unwrap().garrisoned_in, Some(tower2));
        s.step();
        assert_eq!(s.get(priest).unwrap().garrisoned_in, None);
    }

    // 5. Insurance (5..=15, dur 120, cd 180): refunds on death, NOT on conversion or after expiry.
    {
        let mut s = Sector::new(true, 4, 10).unwrap();
        s.assign_civ(0, 5).unwrap();
        assert_eq!(s.activate_power(0, Insurance), Err(Epoch));
        s.set_epoch(5).unwrap();
        s.assign_civ(1, 10).unwrap(); // Crusaders to test conversion countermeasure
        let u1 = s.add(0, Infantry, [-34.0, 0.0], 50).unwrap();
        let u2 = s.add(0, Infantry, [-33.0, 0.0], 50).unwrap();
        let u3 = s.add(0, Infantry, [-32.0, 0.0], 50).unwrap();
        let crusader = s.add(1, Cavalry, [-31.0, 0.0], 120).unwrap();
        s.activate_power(0, Insurance).unwrap();
        let gold0 = s.stock(0).unwrap().gold;
        s.hurt(u1, 50).unwrap();
        assert_eq!(s.stock(0).unwrap().gold, gold0 + 30);
        // Countermeasure: converting u2 triggers NO insurance payout.
        s.activate_power(
            1,
            Crusaders {
                cavalry: crusader,
                target: u2,
            },
        )
        .unwrap();
        advance(&mut s, 30);
        assert_eq!(s.get(u2).unwrap().owner, 1);
        assert_eq!(s.stock(0).unwrap().gold, gold0 + 30);
        // After 120 ticks expiry, death gives no refund.
        advance(&mut s, 90);
        s.hurt(u3, 50).unwrap();
        assert_eq!(s.stock(0).unwrap().gold, gold0 + 30);
    }

    // 6. Pathfinding (1..=15, dur 80, cd 100): +25% speed, combat damage interrupts burst.
    {
        let mut s = Sector::new(true, 1, 10).unwrap();
        s.assign_civ(0, 6).unwrap();
        let scout = s.add(0, Infantry, [-34.0, 0.0], 100).unwrap();
        assert_eq!(s.unit_speed_percent(scout), 100);
        s.activate_power(0, Pathfinding { unit: scout }).unwrap();
        assert_eq!(s.unit_speed_percent(scout), 125);
        // Countermeasure: taking combat damage ends sprint immediately.
        s.hurt(scout, 10).unwrap();
        assert_eq!(s.unit_speed_percent(scout), 100);
        advance(&mut s, 100);
        s.activate_power(0, Pathfinding { unit: scout }).unwrap();
        advance(&mut s, 79);
        assert_eq!(s.unit_speed_percent(scout), 125);
        s.step();
        assert_eq!(s.unit_speed_percent(scout), 100);
    }

    // 7. Just-In-Time (9..=15, cd 90): instant infantry for 150 food; resource starvation blocks.
    {
        let mut s = Sector::new(true, 8, 10).unwrap();
        s.assign_civ(0, 7).unwrap();
        let barracks = s.add(0, Barracks, [-34.0, 0.0], 800).unwrap();
        assert_eq!(s.activate_power(0, JustInTime { barracks }), Err(Epoch));
        s.set_epoch(9).unwrap();
        let food0 = s.stock(0).unwrap().food;
        s.activate_power(0, JustInTime { barracks }).unwrap();
        assert_eq!(s.stock(0).unwrap().food, food0 - 150);
        assert_eq!(s.units().len(), 2);
        // Countermeasure: starving food below 150 blocks next instant train.
        advance(&mut s, 90);
        s.set_stock(
            0,
            Stock {
                food: 100,
                ..Stock::initial()
            },
        )
        .unwrap();
        assert_eq!(s.activate_power(0, JustInTime { barracks }), Err(Resources));
    }

    // 8. Exploration (1..=15, dur 100, cd 150): Town sight 12 -> 20 m; cloaked enemy still hidden.
    {
        let mut s = Sector::new(true, 4, 10).unwrap();
        s.assign_civ(0, 8).unwrap();
        s.assign_civ(1, 9).unwrap(); // Camouflage
        let town = s.add(0, Town, [-36.0, 0.0], 1000).unwrap();
        let far_enemy = s.add(1, Infantry, [-20.0, 0.0], 100).unwrap(); // 16 m away
        assert!(!s.visible_to(0, far_enemy));
        s.activate_power(0, Exploration { town }).unwrap();
        assert_eq!(s.unit_sight(town), 20.0);
        assert!(s.visible_to(0, far_enemy));
        // Countermeasure: enemy camouflages after 20 idle ticks; Exploration is NOT stealth detection.
        advance(&mut s, 20);
        s.activate_power(1, Camouflage { unit: far_enemy }).unwrap();
        assert!(!s.visible_to(0, far_enemy));
        advance(&mut s, 80);
        assert_eq!(s.unit_sight(town), 12.0);
    }
}

#[test]
fn civ_powers_9_to_16_activation_duration_and_countermeasures() {
    // 9. Camouflage (4..=15, dur 60, cd 60): needs 20 idle ticks; SpySatellite detects or move breaks.
    {
        let mut s = Sector::new(true, 3, 10).unwrap();
        s.assign_civ(0, 9).unwrap();
        let soldier = s.add(0, Infantry, [-30.0, 0.0], 100).unwrap();
        assert_eq!(
            s.activate_power(0, Camouflage { unit: soldier }),
            Err(Epoch)
        );
        s.set_epoch(13).unwrap();
        assert_eq!(
            s.activate_power(0, Camouflage { unit: soldier }),
            Err(NotIdle)
        );
        let watcher = s.add(1, Infantry, [-25.0, 0.0], 100).unwrap();
        advance(&mut s, 20);
        s.activate_power(0, Camouflage { unit: soldier }).unwrap();
        assert!(s.is_cloaked(soldier));
        assert!(!s.visible_to(1, soldier));
        // Countermeasure 1: SpySatellite reveals camouflaged soldier.
        let sat = s.add(1, SpySatellite, [-20.0, 0.0], 100).unwrap();
        assert!(s.visible_to(1, soldier));
        s.hurt(sat, 100).unwrap();
        assert!(!s.visible_to(1, soldier));
        // Countermeasure 2: moving breaks camouflage.
        s.relocate(soldier, [-31.0, 0.0]).unwrap();
        assert!(!s.is_cloaked(soldier));
        assert!(s.visible_to(1, soldier));
        let _ = watcher;
    }

    // 10. Crusaders (5..=10, dur 30, cd 80): Cavalry converts infantry; University ward blocks.
    {
        let mut s = Sector::new(true, 11, 10).unwrap();
        s.assign_civ(0, 10).unwrap();
        let cav = s.add(0, Cavalry, [-30.0, 0.0], 120).unwrap();
        let foe = s.add(1, Infantry, [-26.0, 0.0], 100).unwrap();
        assert_eq!(
            s.activate_power(
                0,
                Crusaders {
                    cavalry: cav,
                    target: foe
                }
            ),
            Err(Epoch)
        );
        s.set_epoch(7).unwrap();
        let uni = s.add(1, University, [-24.0, 4.0], 800).unwrap();
        assert_eq!(
            s.activate_power(
                0,
                Crusaders {
                    cavalry: cav,
                    target: foe
                }
            ),
            Err(Protected)
        );
        s.hurt(uni, 800).unwrap();
        s.activate_power(
            0,
            Crusaders {
                cavalry: cav,
                target: foe,
            },
        )
        .unwrap();
        advance(&mut s, 29);
        assert_eq!(s.get(foe).unwrap().owner, 1);
        s.step();
        assert_eq!(s.get(foe).unwrap().owner, 0);
    }

    // 11. Militia Call (9..=15, dur 90, cd 140): boosts citizen attack for 90 ticks, then reverts.
    {
        let mut s = Sector::new(true, 8, 10).unwrap();
        s.assign_civ(0, 11).unwrap();
        let cit = s.add(0, Citizen, [-30.0, 0.0], 65).unwrap();
        let foe = s.add(1, Infantry, [-29.0, 0.0], 100).unwrap();
        assert_eq!(
            s.activate_power(0, MilitiaCall { citizen: cit }),
            Err(Epoch)
        );
        s.set_epoch(9).unwrap();
        s.activate_power(0, MilitiaCall { citizen: cit }).unwrap();
        assert_eq!(s.strike(cit, foe, hit(5.0), 0, false).unwrap(), 13);
        // Countermeasure: waiting out 90 ticks reverts attack to base 5.
        advance(&mut s, 90);
        assert_eq!(s.strike(cit, foe, hit(5.0), 0, false).unwrap(), 5);
    }

    // 12. Palisades (1..=6, dur 120, cd 100): +4 armor vs normal hits; siege/fire bypasses.
    {
        let mut s = Sector::new(true, 7, 10).unwrap();
        s.assign_civ(0, 12).unwrap();
        let tower = s.add(0, Tower, [-30.0, 0.0], 400).unwrap();
        let attacker = s.add(1, Infantry, [-28.0, 0.0], 100).unwrap();
        assert_eq!(
            s.activate_power(0, Palisades { building: tower }),
            Err(Epoch)
        );
        s.set_epoch(3).unwrap();
        s.activate_power(0, Palisades { building: tower }).unwrap();
        assert_eq!(s.strike(attacker, tower, hit(10.0), 0, false).unwrap(), 6);
        // Countermeasure: siege/fire bypasses palisade barrier.
        assert_eq!(s.strike(attacker, tower, hit(10.0), 0, true).unwrap(), 10);
        advance(&mut s, 120);
        assert_eq!(s.strike(attacker, tower, hit(10.0), 0, false).unwrap(), 10);
    }

    // 13. Paratroopers (10..=15, dur 20, cd 160): drops 2 infantry on land; AntiAir intercepts!
    {
        let mut s = Sector::new(true, 9, 10).unwrap();
        s.assign_civ(0, 13).unwrap();
        assert_eq!(s.add(0, Airfield, [-34.0, 0.0], 800), Err(Epoch));
        s.set_epoch(10).unwrap();
        let airfield = s.add(0, Airfield, [-34.0, 0.0], 800).unwrap();
        let aa = s.add(1, AntiAir, [34.0, 0.0], 500).unwrap();
        // Reject dropping into space.
        assert_eq!(
            s.activate_power(
                0,
                Paratroopers {
                    airfield,
                    target: [0.0, 0.0]
                }
            ),
            Err(Domain)
        );
        // Countermeasure: AntiAir within 14 m shoots down drop plane.
        s.activate_power(
            0,
            Paratroopers {
                airfield,
                target: [40.0, 0.0],
            },
        )
        .unwrap();
        advance(&mut s, 20);
        assert_eq!(s.intercepted_drops(), 1);
        assert_eq!(s.units().iter().filter(|u| u.role == Infantry).count(), 0);
        // Destroy AntiAir, wait cooldown, next drop succeeds with 2 infantry on Planet Beta.
        s.hurt(aa, 500).unwrap();
        advance(&mut s, 140);
        s.activate_power(
            0,
            Paratroopers {
                airfield,
                target: [40.0, 0.0],
            },
        )
        .unwrap();
        advance(&mut s, 20);
        assert_eq!(s.units().iter().filter(|u| u.role == Infantry).count(), 2);
    }

    // 14. Cyber Ninja (13..=15, dur 70, cd 140): cloaked infiltrator disables enemy building; SpySatellite reveals.
    {
        let mut s = Sector::new(true, 12, 10).unwrap();
        s.assign_civ(0, 14).unwrap();
        assert_eq!(s.add(0, Role::CyberNinja, [36.0, 0.0], 100), Err(Epoch));
        s.set_epoch(15).unwrap();
        let ninja = s.add(0, Role::CyberNinja, [36.0, 0.0], 100).unwrap();
        let farm = s.add(1, RoboticFarm, [39.0, 0.0], 300).unwrap();
        let guard = s.add(1, Infantry, [44.0, 0.0], 100).unwrap(); // 8 m away (> 3 m close detect)
        assert!(s.is_cloaked(ninja));
        assert!(!s.visible_to(1, ninja));
        assert_eq!(s.strike(guard, ninja, hit(40.0), 0, false), Err(Target));
        // Plant logic bomb -> RoboticFarm stops generating food for 70 ticks.
        s.activate_power(
            0,
            PowerOrder::CyberNinja {
                ninja,
                target_building: farm,
            },
        )
        .unwrap();
        let food0 = s.stock(1).unwrap().food;
        advance(&mut s, 60);
        assert_eq!(s.stock(1).unwrap().food, food0);
        // Countermeasure: SpySatellite detects the cloaked ninja so guard can eliminate it.
        let _sat = s.add(1, SpySatellite, [36.0, 0.0], 100).unwrap();
        assert!(s.visible_to(1, ninja));
        s.strike(guard, ninja, hit(100.0), 0, false).unwrap();
        assert_eq!(s.get(ninja).unwrap().hp, 0);
        // Logic bomb still expires cleanly at tick 70, resuming RoboticFarm output at tick 70/80.
        advance(&mut s, 20);
        assert!(s.stock(1).unwrap().food > food0);
    }

    // 15. Emissaries (2..=15, dur 30, cd 90): cloaked priest converts while hidden; SpySatellite detects.
    {
        let mut s = Sector::new(true, 1, 10).unwrap();
        s.assign_civ(0, 15).unwrap();
        let priest = s.add(0, Priest, [-34.0, 0.0], 100).unwrap();
        let foe = s.add(1, Infantry, [-28.0, 0.0], 100).unwrap();
        assert_eq!(
            s.activate_power(
                0,
                Emissaries {
                    priest,
                    target: foe
                }
            ),
            Err(Epoch)
        );
        s.set_epoch(13).unwrap();
        s.activate_power(
            0,
            Emissaries {
                priest,
                target: foe,
            },
        )
        .unwrap();
        assert!(s.is_cloaked(priest));
        assert!(!s.visible_to(1, priest));
        // Countermeasure: SpySatellite reveals emissary so foe can kill priest mid-channel.
        let _sat = s.add(1, SpySatellite, [-30.0, 0.0], 100).unwrap();
        assert!(s.visible_to(1, priest));
        advance(&mut s, 10);
        s.strike(foe, priest, hit(100.0), 0, false).unwrap();
        advance(&mut s, 25);
        assert_eq!(s.get(foe).unwrap().owner, 1);
    }

    // 16. Metallurgy (4..=15, cd 50): swaps gold <-> iron 1:1; destroyed Town blocks swap.
    {
        let mut s = Sector::new(true, 3, 10).unwrap();
        s.assign_civ(0, 16).unwrap();
        let town = s.add(0, Town, [-36.0, 0.0], 1000).unwrap();
        assert_eq!(
            s.activate_power(
                0,
                Metallurgy {
                    town,
                    gold_to_iron: true,
                    amount: 200
                }
            ),
            Err(Epoch)
        );
        s.set_epoch(4).unwrap();
        s.activate_power(
            0,
            Metallurgy {
                town,
                gold_to_iron: true,
                amount: 200,
            },
        )
        .unwrap();
        assert_eq!(s.stock(0).unwrap().gold, 1800);
        assert_eq!(s.stock(0).unwrap().iron, 2200);
        advance(&mut s, 50);
        // Countermeasure: destroying town blocks metallurgy swap.
        s.hurt(town, 1000).unwrap();
        assert_eq!(
            s.activate_power(
                0,
                Metallurgy {
                    town,
                    gold_to_iron: false,
                    amount: 100
                }
            ),
            Err(Missing)
        );
    }
}

#[test]
fn civ_powers_17_to_23_activation_duration_and_countermeasures() {
    // 17. Fanaticism (1..=15, dur 60, cd 120): -25% HP for +50% attack; focus fire exploits low HP.
    {
        let mut s = Sector::new(true, 5, 10).unwrap();
        s.assign_civ(0, 17).unwrap();
        let zealot = s.add(0, Infantry, [-32.0, 0.0], 100).unwrap();
        let foe = s.add(1, Infantry, [-30.0, 0.0], 100).unwrap();
        s.activate_power(0, Fanaticism { unit: zealot }).unwrap();
        assert_eq!(s.get(zealot).unwrap().hp, 75);
        assert_eq!(s.strike(zealot, foe, hit(20.0), 0, false).unwrap(), 30);
        // Countermeasure: reduced HP means 75 dmg kills immediately.
        assert_eq!(s.strike(foe, zealot, hit(75.0), 0, false).unwrap(), 75);
        assert_eq!(s.get(zealot).unwrap().hp, 0);
    }

    // 18. Missile Base (12..=15, dur 30, cd 240): strikes land or space; AntiMissileBattery intercepts!
    {
        let mut s = Sector::new(true, 11, 10).unwrap();
        s.assign_civ(0, 18).unwrap();
        assert_eq!(s.add(0, Role::MissileBase, [-34.0, 0.0], 600), Err(Epoch));
        s.set_epoch(15).unwrap();
        let base = s.add(0, Role::MissileBase, [-34.0, 0.0], 600).unwrap();
        let battery = s.add(1, AntiMissileBattery, [34.0, 0.0], 500).unwrap();
        let target_town = s.add(1, Town, [40.0, 0.0], 1000).unwrap();
        let enemy_ship = s.add(1, SpaceCorvette, [0.0, 0.0], 200).unwrap();
        // Countermeasure: AntiMissileBattery within 16 m intercepts missile aimed at Planet Beta.
        s.activate_power(
            0,
            PowerOrder::MissileBase {
                base,
                target: [40.0, 0.0],
            },
        )
        .unwrap();
        advance(&mut s, 30);
        assert_eq!(s.intercepted_missiles(), 1);
        assert_eq!(s.get(target_town).unwrap().hp, 1000);
        // Target in outer space outside battery's 16 m umbrella takes 80 damage.
        advance(&mut s, 210);
        s.activate_power(
            0,
            PowerOrder::MissileBase {
                base,
                target: [0.0, 0.0],
            },
        )
        .unwrap();
        advance(&mut s, 30);
        assert_eq!(s.get(enemy_ship).unwrap().hp, 120);
        let _ = battery;
    }

    // 19. Expansionism (2..=15, dur 40, cd 180): citizen founds Town directly; killing builder cancels.
    {
        let mut s = Sector::new(true, 1, 10).unwrap();
        s.assign_civ(0, 19).unwrap();
        let cit = s.add(0, Citizen, [-32.0, 0.0], 65).unwrap();
        assert_eq!(
            s.activate_power(
                0,
                Expansionism {
                    citizen: cit,
                    site: [-30.0, 0.0]
                }
            ),
            Err(Epoch)
        );
        s.set_epoch(2).unwrap();
        s.activate_power(
            0,
            Expansionism {
                citizen: cit,
                site: [-30.0, 0.0],
            },
        )
        .unwrap();
        advance(&mut s, 20);
        // Countermeasure: killing the builder cancels direct Town foundation.
        s.hurt(cit, 65).unwrap();
        advance(&mut s, 25);
        assert_eq!(s.units().iter().filter(|u| u.role == Town).count(), 0);
        advance(&mut s, 135);
        let cit2 = s.add(0, Citizen, [-32.0, 0.0], 65).unwrap();
        s.activate_power(
            0,
            Expansionism {
                citizen: cit2,
                site: [-30.0, 0.0],
            },
        )
        .unwrap();
        advance(&mut s, 40);
        assert_eq!(s.units().iter().filter(|u| u.role == Town).count(), 1);
    }

    // 20. Town Cloak (13..=15, dur 80, cd 160): cloaks zone around Town; SpySatellite pierces cloak.
    {
        let mut s = Sector::new(true, 12, 10).unwrap();
        s.assign_civ(0, 20).unwrap();
        let town = s.add(0, Town, [-34.0, 0.0], 1000).unwrap();
        let ally = s.add(0, Infantry, [-29.0, 0.0], 100).unwrap();
        let _spotter = s.add(1, Infantry, [-24.0, 0.0], 100).unwrap();
        assert_eq!(s.activate_power(0, TownCloak { town }), Err(Epoch));
        s.set_epoch(13).unwrap();
        assert!(s.visible_to(1, ally));
        s.activate_power(0, TownCloak { town }).unwrap();
        assert!(s.is_cloaked(ally));
        assert!(!s.visible_to(1, ally));
        // Countermeasure: SpySatellite pierces Town Cloak.
        let sat = s.add(1, SpySatellite, [-30.0, 0.0], 100).unwrap();
        assert!(s.visible_to(1, ally));
        s.hurt(sat, 100).unwrap();
        assert!(!s.visible_to(1, ally));
        advance(&mut s, 80);
        assert!(!s.is_cloaked(ally));
        assert!(s.visible_to(1, ally));
    }

    // 21. Deep Mining (2..=15, dur 120, cd 80): raises max miners 6 -> 7, reverts to 6 on expiry.
    {
        let mut s = Sector::new(true, 1, 10).unwrap();
        s.assign_civ(0, 21).unwrap();
        assert_eq!(s.activate_power(0, DeepMining), Err(Epoch));
        s.set_epoch(2).unwrap();
        assert_eq!(s.assign_miners(0, 7), Err(Full));
        s.activate_power(0, DeepMining).unwrap();
        assert_eq!(s.max_miners(0), 7);
        s.assign_miners(0, 7).unwrap();
        assert_eq!(s.miners(0), 7);
        // Countermeasure: waiting expiry clamps miners back down to 6.
        advance(&mut s, 120);
        assert_eq!(s.max_miners(0), 6);
        assert_eq!(s.miners(0), 6);
    }

    // 22. Conquistadors (7..=11, dur 100, cd 120): extends cavalry sight & detects cloak; expires at 12.
    {
        let mut s = Sector::new(true, 12, 10).unwrap();
        s.assign_civ(0, 22).unwrap();
        s.assign_civ(1, 9).unwrap();
        let cav = s.add(0, Cavalry, [-34.0, 0.0], 120).unwrap();
        assert_eq!(
            s.activate_power(0, Conquistadors { cavalry: cav }),
            Err(Epoch)
        );
        s.set_epoch(8).unwrap();
        let cloaked = s.add(1, Infantry, [-26.0, 0.0], 100).unwrap();
        advance(&mut s, 20);
        s.activate_power(1, Camouflage { unit: cloaked }).unwrap();
        assert!(!s.visible_to(0, cloaked));
        s.activate_power(0, Conquistadors { cavalry: cav }).unwrap();
        assert_eq!(s.unit_sight(cav), 16.0);
        assert!(s.visible_to(0, cloaked));
        // Countermeasure: killing the scout ends detection immediately.
        s.hurt(cav, 120).unwrap();
        assert!(!s.visible_to(0, cloaked));
    }

    // 23. Free Market (8..=15, cd 40): 95% trade rate at Town; logic bomb/destruction blocks.
    {
        let mut s = Sector::new(true, 7, 10).unwrap();
        s.assign_civ(0, 23).unwrap();
        let town = s.add(0, Town, [-36.0, 0.0], 1000).unwrap();
        assert_eq!(
            s.activate_power(
                0,
                FreeMarket {
                    town,
                    sell: Food,
                    buy: Gold,
                    amount: 200
                }
            ),
            Err(Epoch)
        );
        s.set_epoch(8).unwrap();
        s.activate_power(
            0,
            FreeMarket {
                town,
                sell: Food,
                buy: Gold,
                amount: 200,
            },
        )
        .unwrap();
        assert_eq!(s.stock(0).unwrap().food, 1800);
        assert_eq!(s.stock(0).unwrap().gold, 2190);
        advance(&mut s, 40);
        s.hurt(town, 1000).unwrap();
        assert_eq!(
            s.activate_power(
                0,
                FreeMarket {
                    town,
                    sell: Food,
                    buy: Wood,
                    amount: 100
                }
            ),
            Err(Missing)
        );
    }
}

#[test]
fn space_dock_only_on_land_space_borders_and_hospital_space_dock_repair() {
    // Reject Space Dock in EE and before Epoch 15.
    let mut ee = Sector::new(false, 14, 10).unwrap();
    assert_eq!(ee.add(0, SpaceDock, [-16.0, 0.0], 1200), Err(Profile));
    assert_eq!(ee.research_space_dock_repair(0), Err(Profile));

    let mut early = Sector::new(true, 14, 10).unwrap();
    assert_eq!(early.add(0, SpaceDock, [-16.0, 0.0], 1200), Err(Epoch));
    assert_eq!(early.research_space_dock_repair(0), Err(Epoch));

    let mut s = Sector::new(true, 15, 20).unwrap();
    // Deep inland on Planet Alpha -> rejected.
    assert_eq!(s.add(0, SpaceDock, [-40.0, 0.0], 1200), Err(Border));
    // Inland Land-Water shoreline (Alpha lake at [-48, 0] radius 6 -> shore at [-42, 0]) -> rejected!
    assert_eq!(Board::domain([-48.0, 0.0]), Some(Domain::Water));
    assert_eq!(s.add(0, SpaceDock, [-42.0, 0.0], 1200), Err(Border));
    // Deep space between planets -> rejected.
    assert_eq!(s.add(0, SpaceDock, [0.0, 0.0], 1200), Err(Border));
    // Too far out into space past border tolerance -> rejected.
    assert_eq!(s.add(0, SpaceDock, [-14.0, 0.0], 1200), Err(Border));

    // Exact continuous Land-Space border on Planet Alpha (both cardinal and arbitrary irrational angle) -> accepted!
    let dock_a = s.add(0, SpaceDock, [-16.0, 0.0], 1200).unwrap();
    // Overlapping dock -> rejected.
    assert_eq!(s.add(0, SpaceDock, [-16.2, 1.0], 1200), Err(Blocked));
    let angle: f64 = 0.73125;
    let free_border = [
        PLANETS[0][0] + PLANET_RADIUS * angle.cos(),
        PLANETS[0][1] + PLANET_RADIUS * angle.sin(),
    ];
    let _dock_free = s.add(0, SpaceDock, free_border, 1200).unwrap();
    // Planet Beta western border -> accepted!
    let _dock_b = s.add(1, SpaceDock, [16.0, 0.0], 1200).unwrap();

    // Build corvette & hurt it + hurt a nearby ground soldier and enemy corvette.
    let ship = s.build_ship(dock_a, SpaceCorvette).unwrap();
    let soldier = s.add(0, Infantry, [-20.0, 0.0], 100).unwrap();
    let enemy_ship = s.add(1, SpaceCorvette, [-10.0, 0.0], 220).unwrap();
    s.hurt(ship, 100).unwrap();
    s.hurt(soldier, 40).unwrap();
    s.hurt(enemy_ship, 100).unwrap();

    // Base repair: 4 HP / 10 ticks inside 8.0 m (ship is at [-11.5, 0], dist 4.5 m from dock [-16, 0]).
    advance(&mut s, 10);
    assert_eq!(s.get(ship).unwrap().hp, 124);
    assert_eq!(s.get(soldier).unwrap().hp, 60); // Land units NOT repaired by Space Dock.
    assert_eq!(s.get(enemy_ship).unwrap().hp, 120); // Enemy ships NOT repaired.

    // Move ship to 9.5 m from dock: outside base 8.0 m radius -> no repair yet.
    s.relocate(ship, [-6.5, 0.0]).unwrap();
    advance(&mut s, 10);
    assert_eq!(s.get(ship).unwrap().hp, 124);

    // Hospital Space Dock Repair research requires a Hospital.
    assert_eq!(s.research_space_dock_repair(0), Err(Missing));
    let _hospital = s.add(0, Hospital, [-34.0, 0.0], 900).unwrap();
    let before = s.stock(0).unwrap();
    s.research_space_dock_repair(0).unwrap();
    let after = s.stock(0).unwrap();
    assert_eq!(after.food, before.food);
    assert_eq!(after.gold, before.gold - 250);
    assert_eq!(after.iron, before.iron - 250);
    assert_eq!(s.research_space_dock_repair(0), Err(Busy));
    advance(&mut s, SPACE_DOCK_REPAIR_TICKS);
    assert!(s.space_dock_repair_unlocked(0));
    assert!(!s.space_dock_repair_unlocked(1));
    // Research completes on a 10-tick pulse boundary, immediately repairing +8 HP up to 11.0 m!
    assert_eq!(s.get(ship).unwrap().hp, 132);
    // Next 1-second pulse adds another +8 HP (land unit still untouched).
    advance(&mut s, 10);
    assert_eq!(s.get(ship).unwrap().hp, 140);
    assert_eq!(s.get(soldier).unwrap().hp, 60);
}

#[test]
fn carrier_fighters_space_transport_ground_transitions_and_space_turret() {
    let mut s = Sector::new(true, 15, 25).unwrap();
    let dock_a = s.add(0, SpaceDock, [-16.0, 0.0], 1200).unwrap();
    let transport = s.build_ship(dock_a, SpaceTransport).unwrap();
    let carrier = s.build_ship(dock_a, SpaceCarrier).unwrap();
    s.relocate(carrier, [-5.0, 8.0]).unwrap();

    // Carrier trains 6 fighters (capacity limit), rejects 7th.
    let mut fighters = Vec::new();
    for _ in 0..6 {
        fighters.push(s.carrier_build_fighter(carrier).unwrap());
    }
    assert_eq!(s.carrier_build_fighter(carrier), Err(Full));
    assert_eq!(s.carrier_fighters(carrier), 6);
    // Docked fighters are private (hidden from enemy).
    let _beta_scout = s.add(1, SpaceCorvette, [-4.0, 8.0], 220).unwrap();
    assert!(!s.visible_to(1, fighters[0]));

    // Launch fighter 0, hurt it, dock it back -> carrier hangar repairs it; destroying carrier destroys remaining docked fighters.
    s.carrier_launch(carrier, fighters[0]).unwrap();
    assert!(s.visible_to(1, fighters[0]));
    s.hurt(fighters[0], 30).unwrap();
    s.carrier_dock(carrier, fighters[0]).unwrap();
    advance(&mut s, 10);
    assert_eq!(s.get(fighters[0]).unwrap().hp, 63);
    s.carrier_launch(carrier, fighters[0]).unwrap();
    s.relocate(fighters[0], [0.0, 15.0]).unwrap();
    // Destroy carrier: docked fighters (1..6) perish, launched fighter 0 survives.
    s.hurt(carrier, 360).unwrap();
    assert_eq!(s.get(fighters[0]).unwrap().hp, 63);
    for &fid in &fighters[1..] {
        assert_eq!(s.get(fid).unwrap().hp, 0);
    }

    // Space Transport: Ground (Planet Alpha) -> Space -> Ground (Planet Beta) -> Space -> Planet Alpha!
    let soldier = s.add(0, Infantry, [-17.0, 0.0], 100).unwrap();
    assert_eq!(Board::planet([-17.0, 0.0]), Some(0));
    // Transport is at launch point [-11.5, 0.0] (distance 5.5 m <= 6.0 m).
    s.board_transport(transport, soldier).unwrap();
    assert_eq!(s.transport_cargo(transport), vec![soldier]);
    // Cargo inside transport is private to enemy!
    let _space_watcher = s.add(1, SpaceCorvette, [-10.0, 0.0], 220).unwrap();
    assert!(!s.visible_to(1, soldier));
    // Transport cannot enter land or water, and cannot disembark in open space.
    assert_eq!(s.relocate(transport, [-20.0, 0.0]), Err(Domain));
    s.relocate(transport, [0.0, 0.0]).unwrap();
    assert_eq!(s.disembark_transport(transport, [0.0, 0.0]), Err(Border));
    assert_eq!(s.disembark_transport(transport, [18.0, 0.0]), Err(Border));

    // Fly to Planet Beta border and disembark onto Planet Beta land!
    s.relocate(transport, [12.0, 0.0]).unwrap();
    let landed = s.disembark_transport(transport, [17.0, 0.0]).unwrap();
    assert_eq!(landed, vec![soldier]);
    assert_eq!(Board::planet(s.get(soldier).unwrap().point), Some(1));

    // Round-trip back from Planet Beta to Planet Alpha!
    s.board_transport(transport, soldier).unwrap();
    s.relocate(transport, [-12.0, 2.0]).unwrap();
    // Landing directly on top of the Space Dock footprint is rejected atomically (cargo stays aboard).
    assert_eq!(s.disembark_transport(transport, [-17.0, 0.0]), Err(Blocked));
    assert_eq!(s.transport_cargo(transport), vec![soldier]);
    // Clear shoreline beside the dock succeeds.
    s.disembark_transport(transport, [-17.0, 4.0]).unwrap();
    assert_eq!(Board::planet(s.get(soldier).unwrap().point), Some(0));

    // Space Turret engages enemy spacecraft within 14.0 m, ignores ground troops and > 14.0 m.
    let turret = s.add(1, SpaceTurret, [20.0, 0.0], 500).unwrap();
    let near_ship = s
        .add(0, SpaceCorvette, [20.0 - SPACE_TURRET_RANGE, 0.0], 220)
        .unwrap();
    let far_ship = s
        .add(
            0,
            SpaceCorvette,
            [20.0 - SPACE_TURRET_RANGE - 0.1, 0.0],
            220,
        )
        .unwrap();
    let ground_foe = s.add(0, Infantry, [24.0, 0.0], 100).unwrap();
    advance(&mut s, 10);
    assert_eq!(s.get(near_ship).unwrap().hp, 220 - SPACE_TURRET_DAMAGE);
    assert_eq!(s.get(far_ship).unwrap().hp, 220);
    assert_eq!(s.get(ground_foe).unwrap().hp, 100);
    let _ = turret;
}

#[test]
fn spy_satellite_in_digital_age_robotic_farm_orbital_station_and_meteor_storm() {
    // 1. Spy Satellite available ALREADY in Digital Age (Epoch 13) in AoC, never in EE or Epoch 12.
    let mut ee13 = Sector::new(false, 13, 10).unwrap();
    assert_eq!(ee13.add(0, SpySatellite, [0.0, 0.0], 100), Err(Profile));
    let mut aoc12 = Sector::new(true, 12, 10).unwrap();
    assert_eq!(aoc12.add(0, SpySatellite, [0.0, 0.0], 100), Err(Epoch));

    let mut aoc13 = Sector::new(true, 13, 10).unwrap();
    aoc13.assign_civ(1, 9).unwrap(); // Camouflage
    let sat = aoc13.add(0, SpySatellite, [0.0, 0.0], 100).unwrap(); // Space
    // Traverses Space, Water, and Land freely!
    aoc13.relocate(sat, [-48.0, 0.0]).unwrap(); // Inland Water lake
    aoc13.relocate(sat, [-30.0, 0.0]).unwrap(); // Planet Alpha Land
    let hidden = aoc13.add(1, Infantry, [-22.0, 0.0], 100).unwrap();
    advance(&mut aoc13, 20);
    aoc13
        .activate_power(1, Camouflage { unit: hidden })
        .unwrap();
    assert!(aoc13.visible_to(0, hidden));

    // 2. Robotic Farm, Orbital Station, and Meteor Storm require AoC Epoch 15.
    assert_eq!(aoc13.add(0, RoboticFarm, [-34.0, 0.0], 300), Err(Epoch));
    assert_eq!(aoc13.add(0, OrbitalStation, [0.0, 0.0], 1500), Err(Epoch));
    let prophet13 = aoc13.add(0, Prophet, [-20.0, 0.0], 150).unwrap();
    assert_eq!(aoc13.cast_meteor_storm(prophet13, [-8.0, 0.0]), Err(Epoch));

    let mut s = Sector::new(true, 15, 20).unwrap();
    // Robotic Farm: Land only, upgrades from Farm, produces food automatically with 0 workers.
    assert_eq!(s.add(0, RoboticFarm, [0.0, 0.0], 300), Err(Domain));
    let manual = s.add(0, Farm, [-34.0, 0.0], 250).unwrap();
    let food0 = s.stock(0).unwrap().food;
    advance(&mut s, 20);
    assert_eq!(s.stock(0).unwrap().food, food0); // 0 workers -> 0 food.
    s.upgrade_to_robotic_farm(manual).unwrap();
    assert_eq!(s.get(manual).unwrap().role, RoboticFarm);
    advance(&mut s, 20);
    assert_eq!(s.stock(0).unwrap().food, food0 + 30); // 2 pulses * 15 food with 0 workers!

    // Orbital Station: Space only, +3 morale aura in exact 24.0 m radius, non-stacking, spacecraft only.
    assert_eq!(s.add(0, OrbitalStation, [-34.0, 8.0], 1500), Err(Domain));
    let station = s.add(0, OrbitalStation, [0.0, 0.0], 1500).unwrap();
    let _station2 = s.add(0, OrbitalStation, [0.0, 8.0], 1500).unwrap();
    let in_ship = s
        .add(0, SpaceCorvette, [0.0, -ORBITAL_STATION_RADIUS], 220)
        .unwrap();
    let out_ship = s
        .add(0, SpaceCorvette, [0.0, -ORBITAL_STATION_RADIUS - 0.01], 220)
        .unwrap();
    let ground = s.add(0, Infantry, [-20.0, 0.0], 100).unwrap(); // 20 m from station, but on land!
    let enemy_attacker = s.add(1, SpaceCorvette, [0.0, -20.0], 220).unwrap();
    assert_eq!(s.morale(in_ship, 1).unwrap(), 4); // 1 + 3 (non-stacking!)
    assert_eq!(s.morale(out_ship, 1).unwrap(), 1);
    assert_eq!(s.morale(ground, 1).unwrap(), 1);
    assert_eq!(s.morale(enemy_attacker, 1).unwrap(), 1);
    // Real damage::Hit comparison: higher morale reduces incoming damage.
    let dmg_in = s
        .strike(enemy_attacker, in_ship, hit(40.0), 1, false)
        .unwrap();
    let dmg_out = s
        .strike(enemy_attacker, out_ship, hit(40.0), 1, false)
        .unwrap();
    assert!(dmg_in < dmg_out);
    // Destroying both stations removes the aura immediately.
    s.hurt(station, 1500).unwrap();
    s.hurt(_station2, 1500).unwrap();
    assert_eq!(s.morale(in_ship, 1).unwrap(), 1);

    // Meteor Storm: Space only, exact 9.0 m AoE radius, persists after Prophet dies.
    let prophet = s.add(0, Prophet, [-18.0, 0.0], 150).unwrap();
    assert_eq!(s.cast_meteor_storm(prophet, [-24.0, 0.0]), Err(Domain)); // Land rejected!
    let center = [0.0, 20.0];
    let hit_ship = s.add(1, SpaceCorvette, [METEOR_RADIUS, 20.0], 220).unwrap();
    let safe_ship = s
        .add(1, SpaceCorvette, [METEOR_RADIUS + 0.01, 20.0], 220)
        .unwrap();
    let safe_land = s.add(1, Infantry, [24.0, 12.0], 100).unwrap();
    // Distance from prophet [-18, 0] to [0, 20] is hypot(18, 20) = 26.9 > 24.0 -> Range error!
    assert_eq!(s.cast_meteor_storm(prophet, center), Err(Range));
    s.relocate(prophet, [-17.0, 5.0]).unwrap(); // dist = hypot(17, 15) = 22.67 <= 24.0
    s.cast_meteor_storm(prophet, center).unwrap();
    assert_eq!(s.get(prophet).unwrap().power, 100 - METEOR_COST);
    // Kill Prophet before first pulse: storm persists!
    s.hurt(prophet, 150).unwrap();
    // Clone mid-storm to verify deterministic snapshot/resume parity!
    let mut clone = s.clone();
    advance(&mut s, 45);
    advance(&mut clone, 45);
    assert_eq!(s, clone);
    assert_eq!(
        s.get(hit_ship).unwrap().hp,
        220 - METEOR_PULSES * METEOR_DAMAGE
    );
    assert_eq!(s.get(safe_ship).unwrap().hp, 220);
    assert_eq!(s.get(safe_land).unwrap().hp, 100);
}

#[test]
fn profile_change_rejects_live_expansion_units_atomically() {
    let mut s = Sector::new(true, 15, 10).unwrap();
    let carrier = s.add(0, SpaceCarrier, [-5.0, 8.0], 360).unwrap();
    let fighter = s.carrier_build_fighter(carrier).unwrap();
    s.assign_civ(0, DeepMining.power().id()).unwrap();
    s.activate_power(0, DeepMining).unwrap();
    s.assign_miners(0, 7).unwrap();
    let before = s.clone();
    assert_eq!(s.switch_profile(false), Err(Profile));
    assert_eq!(s, before);
    assert!(s.expansion());
    assert_eq!(s.epoch(), 15);
    s.hurt(carrier, 360).unwrap();
    s.switch_profile(false).unwrap();
    assert!(s.carrier_launch(carrier, fighter).is_err());
}

#[test]
fn boarding_breaks_conversion_and_prevents_retargeting_cargo() {
    let mut s = Sector::new(true, 15, 10).unwrap();
    s.assign_civ(1, 15).unwrap();
    let ship = s.add(0, SpaceTransport, [-11.5, 0.0], 200).unwrap();
    let target = s.add(0, Infantry, [-17.0, 0.0], 100).unwrap();
    let priest = s.add(1, Priest, [-18.0, 0.0], 100).unwrap();
    s.activate_power(1, Emissaries { priest, target }).unwrap();
    s.board_transport(ship, target).unwrap();
    advance(&mut s, 100);
    assert_eq!(s.get(target).unwrap().owner, 0);
    assert_eq!(
        s.activate_power(1, Emissaries { priest, target }),
        Err(Target)
    );
}

#[test]
fn profile_switch_cancels_both_players_pending_orders_one_tick_before_completion() {
    let mut s = Sector::new(true, 15, 10).unwrap();
    let citizen = s.add(0, Citizen, [-32.0, 0.0], 65).unwrap();
    let airfield = s.add(1, Airfield, [35.0, 0.0], 800).unwrap();
    let build = Expansionism {
        citizen,
        site: [-30.0, 0.0],
    };
    let drop = Paratroopers {
        airfield,
        target: [-40.0, 0.0],
    };
    s.assign_civ(0, build.power().id()).unwrap();
    s.assign_civ(1, drop.power().id()).unwrap();
    let mut idle = s.clone();
    s.activate_power(0, build).unwrap();
    advance(&mut s, 20);
    s.activate_power(1, drop).unwrap();
    advance(&mut s, 19);
    advance(&mut idle, 39);

    let mut uninterrupted = s.clone();
    uninterrupted.step();
    assert_eq!(
        uninterrupted
            .units()
            .iter()
            .filter(|u| u.role == Town)
            .count(),
        1
    );
    assert_eq!(
        uninterrupted
            .units()
            .iter()
            .filter(|u| u.role == Infantry)
            .count(),
        2
    );

    s.switch_profile(false).unwrap();
    idle.switch_profile(false).unwrap();
    assert_eq!(s, idle);
    assert_eq!(s.activate_power(0, build), Err(Profile));
    assert_eq!(s.activate_power(1, drop), Err(Profile));
    s.step();
    assert_eq!(s.units().len(), 2);
    s.switch_profile(true).unwrap();
    for (owner, order) in [build, drop].into_iter().enumerate() {
        assert_eq!(s.activate_power(owner, order), Err(Power));
        s.assign_civ(owner, order.power().id()).unwrap();
        s.activate_power(owner, order).unwrap();
    }
}

#[test]
fn switching_profiles_clears_mining_bonus_and_interrupts_hidden_conversion() {
    let mut s = Sector::new(true, 15, 10).unwrap();
    let target = s.add(0, Infantry, [-17.0, 0.0], 100).unwrap();
    let priest = s.add(1, Priest, [-18.0, 0.0], 100).unwrap();
    let convert = Emissaries { priest, target };
    s.assign_civ(0, DeepMining.power().id()).unwrap();
    s.assign_civ(1, convert.power().id()).unwrap();
    s.activate_power(0, DeepMining).unwrap();
    s.assign_miners(0, 7).unwrap();
    s.activate_power(1, convert).unwrap();
    advance(&mut s, 29);
    assert!(s.is_cloaked(priest));
    assert_eq!(s.miners(0), 7);
    let mut uninterrupted = s.clone();
    uninterrupted.step();
    assert_eq!(uninterrupted.get(target).unwrap().owner, 1);

    s.switch_profile(false).unwrap();
    s.switch_profile(true).unwrap();
    assert_eq!(s.miners(0), 6);
    assert_eq!(s.assign_miners(0, 7), Err(Full));
    assert!(!s.is_cloaked(priest));
    advance(&mut s, 120);
    assert_eq!(s.get(target).unwrap().owner, 0);
}

#[test]
fn embarked_units_cannot_spend_power_or_issue_orders_until_landing() {
    let mut s = Sector::new(true, 15, 12).unwrap();
    let ship = s.add(0, SpaceTransport, [-11.5, 0.0], 200).unwrap();
    let land = [-17.0, 0.0];
    let prophet = s.add(0, Prophet, land, 100).unwrap();
    let citizen = s.add(0, Citizen, land, 100).unwrap();
    let unit = s.add(0, Infantry, land, 100).unwrap();
    let priest = s.add(0, Priest, land, 100).unwrap();
    let target = s.add(1, Infantry, [-20.0, 0.0], 100).unwrap();
    for passenger in [prophet, citizen, unit, priest] {
        s.board_transport(ship, passenger).unwrap();
    }
    advance(&mut s, 20);
    let before = s.clone();
    assert_eq!(s.cast_meteor_storm(prophet, [0.0, 0.0]), Err(Target));
    assert_eq!(s, before);
    for order in [
        Pathfinding { unit },
        Camouflage { unit },
        Fanaticism { unit },
        Emissaries { priest, target },
        MilitiaCall { citizen },
        Expansionism {
            citizen,
            site: [-21.0, 0.0],
        },
    ] {
        let mut trial = s.clone();
        trial.assign_civ(0, order.power().id()).unwrap();
        let before = trial.clone();
        assert_eq!(trial.activate_power(0, order), Err(Target), "{order:?}");
        assert_eq!(trial, before);
        trial.disembark_transport(ship, land).unwrap();
        trial.activate_power(0, order).unwrap();
    }
    s.disembark_transport(ship, land).unwrap();
    s.cast_meteor_storm(prophet, [0.0, 0.0]).unwrap();
}

#[test]
fn boarding_cancels_town_even_if_citizen_lands_before_the_next_tick() {
    let mut s = Sector::new(true, 15, 10).unwrap();
    let ship = s.add(0, SpaceTransport, [-11.5, 0.0], 200).unwrap();
    let citizen = s.add(0, Citizen, [-17.0, 0.0], 100).unwrap();
    let order = Expansionism {
        citizen,
        site: [-21.0, 0.0],
    };
    s.assign_civ(0, order.power().id()).unwrap();
    s.activate_power(0, order).unwrap();
    advance(&mut s, 39);
    let mut control = s.clone();
    assert_eq!(control.board_transport(ship, citizen + 99), Err(Missing));
    control.step();
    assert_eq!(control.units().last().unwrap().role, Town);
    s.board_transport(ship, citizen).unwrap();
    s.disembark_transport(ship, [-17.0, 0.0]).unwrap();
    s.step();
    assert_eq!(s.units().len(), 2);
    assert_eq!(s.activate_power(0, order), Err(Busy));
}

#[test]
fn priest_stays_in_tower_until_garrison_expires() {
    let mut s = Sector::new(true, 15, 10).unwrap();
    s.assign_civ(0, 4).unwrap();
    let priest = s.add(0, Priest, [-32.0, 0.0], 100).unwrap();
    let tower = s.add(0, Tower, [-34.0, 0.0], 400).unwrap();
    let target = s.add(1, Infantry, [-28.0, 0.0], 100).unwrap();
    s.activate_power(
        0,
        PriestTower {
            priest,
            tower,
            target,
        },
    )
    .unwrap();
    let before = s.clone();
    assert_eq!(s.relocate(priest, [-40.0, 0.0]), Err(Target));
    assert_eq!(s.strike(priest, target, hit(10.0), 0, false), Err(Target));
    assert_eq!(s, before);
    advance(&mut s, 79);
    assert_eq!(s.get(target).unwrap().owner, 0);
    assert_eq!(s.relocate(priest, [-40.0, 0.0]), Err(Target));
    s.step();
    s.relocate(priest, [-40.0, 0.0]).unwrap();
}

#[test]
fn docked_fighter_cannot_activate_a_power_before_launch() {
    let mut s = Sector::new(true, 15, 10).unwrap();
    let carrier = s.add(0, SpaceCarrier, [0.0, 0.0], 360).unwrap();
    let unit = s.carrier_build_fighter(carrier).unwrap();
    let order = Pathfinding { unit };
    s.assign_civ(0, order.power().id()).unwrap();
    let before = s.clone();
    assert_eq!(s.activate_power(0, order), Err(Target));
    assert_eq!(s, before);
    s.carrier_launch(carrier, unit).unwrap();
    s.activate_power(0, order).unwrap();
}

#[test]
fn sabotaging_the_research_hospital_pauses_only_its_own_project() {
    let mut s = Sector::new(true, 15, 20).unwrap();
    s.assign_civ(1, 14).unwrap();
    let hospital = s.add(0, Hospital, [-34., 0.], 900).unwrap();
    s.add(0, Hospital, [-34., 10.], 900).unwrap();
    s.add(1, Hospital, [34., 0.], 900).unwrap();
    let ninja = s.add(1, Role::CyberNinja, [-33., 0.], 100).unwrap();
    s.research_space_dock_repair(0).unwrap();
    s.research_space_dock_repair(1).unwrap();
    let paid = s.stock(0);
    advance(&mut s, SPACE_DOCK_REPAIR_TICKS - 1);
    s.activate_power(
        1,
        PowerOrder::CyberNinja {
            ninja,
            target_building: hospital,
        },
    )
    .unwrap();
    s.step();
    assert!(s.space_dock_repair_unlocked(1));
    assert!(!s.space_dock_repair_unlocked(0));
    assert_eq!(s.research_space_dock_repair(0), Err(Busy));
    advance(&mut s, 68);
    assert!(!s.space_dock_repair_unlocked(0));
    s.step();
    assert!(s.space_dock_repair_unlocked(0));
    assert_eq!(s.stock(0), paid);
}

#[test]
fn destroyed_hospital_cannot_pass_research_to_a_replacement() {
    let mut s = Sector::new(true, 15, 20).unwrap();
    let hospital = s.add(0, Hospital, [-34., 0.], 900).unwrap();
    let other = s.add(0, Hospital, [-34., 10.], 900).unwrap();
    s.research_space_dock_repair(0).unwrap();
    s.hurt(other, 900).unwrap();
    advance(&mut s, SPACE_DOCK_REPAIR_TICKS - 1);
    assert_eq!(s.research_space_dock_repair(0), Err(Busy));
    s.hurt(hospital, 900).unwrap();
    s.add(0, Hospital, [-34., 0.], 900).unwrap();
    let stock = s.stock(0).unwrap();
    s.research_space_dock_repair(0).unwrap();
    assert_eq!(s.stock(0).unwrap().gold, stock.gold - 250);
    assert_eq!(s.stock(0).unwrap().iron, stock.iron - 250);
    advance(&mut s, SPACE_DOCK_REPAIR_TICKS - 1);
    assert!(!s.space_dock_repair_unlocked(0));
    s.step();
    assert!(s.space_dock_repair_unlocked(0));
}

#[test]
fn profile_change_discards_the_bound_hospital_project_before_completion() {
    let mut s = Sector::new(true, 15, 20).unwrap();
    s.add(0, Hospital, [-34., 0.], 900).unwrap();
    s.research_space_dock_repair(0).unwrap();
    advance(&mut s, SPACE_DOCK_REPAIR_TICKS - 1);
    s.switch_profile(false).unwrap();
    assert_eq!(s.research_space_dock_repair(0), Err(Profile));
    s.switch_profile(true).unwrap();
    s.set_epoch(15).unwrap();
    s.step();
    assert!(!s.space_dock_repair_unlocked(0));
    s.research_space_dock_repair(0).unwrap();
    advance(&mut s, SPACE_DOCK_REPAIR_TICKS);
    assert!(s.space_dock_repair_unlocked(0));
}
