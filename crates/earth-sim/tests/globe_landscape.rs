//! Mountains and woods of new globe matches. Older matches stay as they were.
use earth_sim::globe::{
    Body,
    settlement::{camps, camps_on},
    surface::{Progress, Surface},
    system::{EntityKind, EpochProfile, System},
};

fn game(seed: u32, landscape: u8) -> System {
    System::with_landscape(
        seed,
        2,
        2,
        7,
        2048,
        EpochProfile::Expansion,
        Vec::new(),
        landscape,
    )
    .unwrap()
}

#[test]
fn every_planet_has_mountains_and_all_camps_stay_clear() {
    for (id, radius) in [(0, 2048.), (1, 384.), (2, 4096.), (0, 12000.)] {
        let body = Body::new(id, radius).unwrap();
        for seed in [1, 7, 42] {
            let list = Surface::with_landscape(body, seed, 1).mountains();
            assert!(
                id == 1 || list.len() > 12,
                "{id} {radius} {seed}: {}",
                list.len()
            );
            assert!(Surface::new(body, seed).mountains().is_empty());
            for camp in camps_on(body, seed, 2, 1).unwrap() {
                for (peak, dry) in &list {
                    let at = body.pose(peak.up, [0.3, 0.8, 0.1]).unwrap();
                    let gap = at.distance(camp.centre).unwrap() - peak.foot;
                    assert!(!dry || gap > camp.half_width, "{seed} {gap}");
                }
            }
        }
    }
}

#[test]
fn mountains_never_make_a_seed_unplayable() {
    for (id, radius) in [(0, 2048.), (1, 384.), (2, 2048.), (0, 4096.)] {
        let body = Body::new(id, radius).unwrap();
        for seed in 0..24 {
            for seats in [2, 8] {
                let old = camps(body, seed, seats).is_some();
                let new = camps_on(body, seed, seats, 1).is_some();
                assert!(new || !old, "{id} {radius} {seed} {seats}");
            }
        }
    }
}

#[test]
fn nobody_walks_into_a_mountain_and_open_ground_keeps_its_height() {
    let body = Body::new(0, 2048.).unwrap();
    for seed in [1, 42] {
        let bare = Surface::new(body, seed);
        let surface = Surface::with_landscape(body, seed, 1);
        for (peak, dry) in surface.mountains() {
            let centre = body.pose(peak.up, [0.3, 0.8, 0.1]).unwrap();
            if !dry {
                assert!(bare.height(peak.up).unwrap() < 0.);
                continue;
            }
            assert!(surface.height(peak.up).unwrap() < 0.);
            for step in 0..12 {
                let ray = centre.turn(f64::from(step) * 0.52).unwrap();
                let outside = ray.advance(peak.foot + 6.).unwrap();
                if surface.height(outside.up()).unwrap() <= 0. {
                    continue; // the foot of a neighbour
                }
                let inward = outside.turn(std::f64::consts::PI).unwrap();
                let walk = surface.walk(inward, 60.).unwrap();
                assert_eq!(walk.progress, Progress::Coast);
                let reached = walk.pose.distance(centre).unwrap();
                assert!(
                    reached >= peak.foot - 0.1 && reached < peak.foot + 1.,
                    "{reached}"
                );
            }
        }
        let mut same = 0;
        for i in 0..4000 {
            let y = (f64::from(i) + 0.5) / 2000. - 1.;
            let (s, c) = libm::sincos(f64::from(i) * 2.4);
            let d = (1. - y * y).sqrt();
            let (a, b) = (
                bare.height([d * c, y, d * s]).unwrap(),
                surface.height([d * c, y, d * s]).unwrap(),
            );
            assert!(b <= a);
            assert!(a > 0. || a == b);
            same += usize::from(a == b);
        }
        assert!(same > 3400, "{same}");
    }
}

#[test]
fn woods_grow_around_the_towns_of_new_matches_only() {
    let count = |g: &System| {
        g.entities()
            .iter()
            .filter(|e| e.kind == EntityKind::Tree)
            .count()
    };
    for seed in [3, 42] {
        let (old, new) = (game(seed, 0), game(seed, 1));
        assert_eq!(count(&new) - count(&old), 2 * 2 * 72);
        let surface = new.surface(0).unwrap();
        for e in new.entities().iter().filter(|e| e.body_id == 0) {
            assert!(surface.height(e.up).unwrap() > 0.);
        }
        let home = camps(Body::new(0, 2048.).unwrap(), seed, 2).unwrap();
        assert_eq!(home.len(), 2);
    }
}

#[test]
fn saves_keep_their_landscape() {
    let old = game(42, 0).to_json().unwrap();
    assert!(!old.contains("landscape"));
    let mut new = game(42, 1);
    for _ in 0..20 {
        new.step();
    }
    let raw = new.to_json().unwrap();
    assert!(raw.contains("\"landscape\":1"));
    let restored = System::from_json(&raw).unwrap();
    assert_eq!(restored.sim_hash(), new.sim_hash());
    assert_eq!(restored.snapshot(), new.snapshot());
    assert!(System::from_json(&raw.replace("\"landscape\":1", "\"landscape\":2")).is_none());
}
