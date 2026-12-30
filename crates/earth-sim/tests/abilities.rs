use earth_sim::abilities::{Disaster::*, Encounter, Error::*, Order::*, Role::*, WARD_EPOCHS};
use earth_sim::damage::{Hit, Rounding};
fn advance(b: &mut Encounter, n: u32) {
    for _ in 0..n {
        b.step()
    }
}

fn hit() -> Hit {
    Hit {
        attack: 20.,
        armor: 0.,
        weapon: 0,
        target_weapon: 0,
        family_percent: 100,
        morale: 0.,
        morale_limit: 10.,
        rounding: Rounding::Nearest,
        height_probe: None,
        status_probe: false,
        computer_percent: 100,
    }
}

#[test]
fn hero_effects_modify_real_hits_and_end_on_the_exact_tick() {
    for expansion in [false, true] {
        let mut b = Encounter::new(expansion, 3, 6).unwrap();
        let warrior = b.add(0, Warrior, [0., 0.], 100).unwrap();
        b.add(0, Warrior, [0., 0.], 100).unwrap();
        let soldier = b.add(0, Infantry, [8., 0.], 100).unwrap();
        let healer = b.add(0, Strategist, [2., 0.], 100).unwrap();
        let enemy = b.add(1, Strategist, [16., 0.], 100).unwrap();
        assert_eq!(b.order(warrior, Cry), Err(Role));
        assert_eq!(b.order(healer, Heal(soldier)), Err(Target));
        assert_eq!(b.strike(soldier, hit(), 1), Ok(16));
        assert_eq!(b.order(enemy, Heal(soldier)), Err(Target));
        assert_eq!(b.morale(soldier, 4), Ok(4));
        b.order(healer, Heal(soldier)).unwrap();
        b.order(enemy, Cry).unwrap();
        advance(&mut b, 4);
        assert_eq!(b.morale(soldier, 1), Ok(2));
        b.step();
        assert_eq!(b.strike(soldier, hit(), 1), Ok(20));
        assert_eq!(b.order(enemy, Cry), Err(Busy));
        advance(&mut b, 5);
        assert_eq!(b.get(soldier).unwrap().hp, 89);
        advance(&mut b, 20);
        b.order(healer, Heal(soldier)).unwrap();
        advance(&mut b, 24);
        assert_eq!(b.get(soldier).unwrap().hp, 100);
        assert_eq!(b.morale(soldier, 1), Ok(0));
        b.step();
        assert_eq!(b.morale(soldier, 1), Ok(2));
        b.relocate(soldier, [8.001, 0.]).unwrap();
        assert_eq!(b.morale(soldier, 1), Ok(1));
    }
}

#[test]
fn simultaneous_conversions_recheck_population_and_reservations_in_id_order() {
    for expansion in [false, true] {
        let mut b = Encounter::new(expansion, 3, 4).unwrap();
        let a = b.add(0, Priest, [0., 0.], 90).unwrap();
        let c = b.add(0, Priest, [1., 0.], 90).unwrap();
        let x = b.add(1, Infantry, [8., 0.], 75).unwrap();
        let y = b.add(1, Infantry, [7., 0.], 60).unwrap();
        let immune = b.add(1, Warrior, [4., 0.], 90).unwrap();
        assert_eq!(b.order(a, Convert(immune)), Err(Immune));
        assert_eq!(b.order(a, Convert(c)), Err(Target));
        b.reserve(0, 2).unwrap();
        assert_eq!(b.order(a, Convert(x)), Err(Full));
        b.reserve(0, 0).unwrap();
        b.order(c, Convert(y)).unwrap();
        b.order(a, Convert(x)).unwrap();
        advance(&mut b, 29);
        assert_eq!(b.get(x).unwrap().owner, 1);
        b.reserve(0, 1).unwrap();
        let mut saved = b.clone();
        b.step();
        saved.step();
        assert_eq!(b, saved);
        assert_eq!(b.get(x).unwrap().owner, 0);
        assert_eq!(b.get(x).unwrap().hp, 75);
        assert_eq!(b.get(y).unwrap().owner, 1);
        assert_eq!(b.add(0, Infantry, [0., 0.], 1), Err(Full));
        b.reserve(0, 0).unwrap();
        advance(&mut b, 60);
        b.order(c, Convert(y)).unwrap();
        advance(&mut b, 30);
        assert_eq!(b.get(y).unwrap().owner, 0);
    }
}

#[test]
fn a_new_ward_during_conversion_interrupts_even_if_it_is_destroyed() {
    let mut b = Encounter::new(false, 4, 4).unwrap();
    let priest = b.add(0, Priest, [0., 0.], 80).unwrap();
    let target = b.add(1, Infantry, [8., 0.], 80).unwrap();
    let university = b.add(1, University, [17., 0.], 1000).unwrap();
    b.order(priest, Convert(target)).unwrap();
    advance(&mut b, 29);
    b.extend_ward(1).unwrap();
    assert_eq!(b.extend_ward(1), Err(Epoch));
    b.step();
    assert_eq!(b.get(target).unwrap().owner, 1);
    advance(&mut b, 60);
    assert_eq!(b.order(priest, Convert(target)), Err(Protected));
    b.hurt(university, 1000).unwrap();
    b.order(priest, Convert(target)).unwrap();
    advance(&mut b, 30);
    assert_eq!(b.get(target).unwrap().owner, 0);
}

#[test]
fn every_ward_tier_stops_at_its_circular_boundary() {
    for (i, &epoch) in WARD_EPOCHS.iter().enumerate() {
        let mut b = Encounter::new(true, epoch, 2).unwrap();
        let priest = b.add(0, Priest, [0., 0.], 1).unwrap();
        let foe = b.add(1, Infantry, [0., 0.], 1).unwrap();
        b.add(1, University, [9. + i as f64, 0.], 1).unwrap();
        for _ in 0..=i {
            b.extend_ward(1).unwrap()
        }
        assert_eq!(b.order(priest, Convert(foe)), Err(Protected));
        b.relocate(foe, [0., 0.01]).unwrap();
        b.order(priest, Convert(foe)).unwrap();
    }
}

#[test]
fn interruption_and_target_loss_cannot_resume_a_stale_cast() {
    for cause in 0..5 {
        let mut b = Encounter::new(false, 3, 2).unwrap();
        let p = b.add(0, Priest, [0., 0.], 80).unwrap();
        let t = b.add(1, Infantry, [8., 0.], 80).unwrap();
        b.order(p, Convert(t)).unwrap();
        advance(&mut b, 18);
        match cause {
            0 => b.stop(p).unwrap(),
            1 => b.relocate(p, [1., 0.]).unwrap(),
            2 => b.relocate(t, [8.001, 0.]).unwrap(),
            3 => {
                b.hurt(p, 80).unwrap();
            }
            _ => {
                b.hurt(t, 80).unwrap();
            }
        }
        b.step();
        if cause == 2 {
            b.relocate(t, [8., 0.]).unwrap()
        }
        advance(&mut b, 95);
        assert_eq!(b.get(t).unwrap().owner, 1);
    }
}

#[test]
fn disasters_charge_once_regenerate_and_respect_temple_and_range_each_pulse() {
    for expansion in [false, true] {
        for (d, cost, radius, pulses, damage) in [(Storm, 40, 5., 4, 6), (Quake, 70, 7., 3, 12)] {
            let mut b = Encounter::new(expansion, 1, 6).unwrap();
            let p = b.add(0, Prophet, [0., 0.], 100).unwrap();
            let inside = b.add(1, Infantry, [16. + radius, 0.], 100).unwrap();
            let outside = b.add(1, Infantry, [16. + radius, 0.001], 100).unwrap();
            let ally = b.add(0, Infantry, [16., 0.], 100).unwrap();
            let temple = b.add(1, Temple, [24. + radius, 0.], 100).unwrap();
            assert_eq!(b.order(p, Invoke(d, [16.01, 0.])), Err(Range));
            assert_eq!(b.order(p, Invoke(d, [f64::NAN, 0.])), Err(Range));
            assert_eq!(b.get(p).unwrap().power, 100);
            b.order(p, Invoke(d, [16., 0.])).unwrap();
            assert_eq!(b.get(p).unwrap().power, 100 - cost);
            advance(&mut b, 10);
            assert_eq!(b.get(p).unwrap().power, 102 - cost);
            assert_eq!(b.get(inside).unwrap().hp, 100);
            b.hurt(temple, 100).unwrap();
            advance(&mut b, 9);
            assert_eq!(b.get(inside).unwrap().hp, 100);
            b.step();
            assert_eq!(b.get(inside).unwrap().hp, 100 - damage);
            advance(&mut b, 20);
            if d == Quake {
                assert_eq!(b.order(p, Invoke(d, [16., 0.])), Err(Power))
            }
            advance(&mut b, 400);
            assert_eq!(b.get(p).unwrap().power, 100);
            assert_eq!(b.get(inside).unwrap().hp, 100 - (pulses - 1) * damage);
            assert_eq!(b.get(outside).unwrap().hp, 100);
            assert_eq!(b.get(ally).unwrap().hp, 100);
        }
    }
}

#[test]
fn profiles_and_bad_inputs_fail_before_allocating_an_actor() {
    assert_eq!(Encounter::new(false, 15, 2), Err(Epoch));
    assert!(Encounter::new(true, 15, 2).is_ok());
    let mut b = Encounter::new(false, 2, 2).unwrap();
    assert_eq!(b.add(0, Strategist, [1., 1.], 1), Err(Epoch));
    assert_eq!(b.add(1, Infantry, [f64::NAN, 0.], 1), Err(Target));
    assert_eq!(b.add(2, Priest, [0., 0.], 1), Err(Target));
    assert_eq!(b.add(0, Priest, [0., 0.], 1), Ok(0));
    assert_eq!(b.order(0, Convert(90)), Err(Missing));
}
