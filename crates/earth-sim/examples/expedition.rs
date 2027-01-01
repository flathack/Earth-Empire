//! Reproducible CPU timings. Exclude camp generation and network latency.
use earth_sim::globe::{
    Body,
    district::{
        District,
        logging::{Logging, Phase},
    },
    settlement::camps,
};
use std::time::Instant;

fn main() {
    for (id, radius, seed, seat, length) in [
        (0, 2048., 42, 0, 550.),
        (1, 384., 2, 7, 275.),
        (2, 12000., 42, 0, 1500.),
    ] {
        let body = Body::new(id, radius).unwrap();
        let camp = camps(body, seed, 8).unwrap()[seat as usize].centre;
        let goal = camp.advance(length).unwrap();
        let mut game = Logging::new(District::new(body, seed, seat).unwrap());
        println!(
            "body={id} radius={radius} seed={seed} seat={} distance={length}",
            seat + 1
        );
        for (destination, phase) in [(Some(goal.up()), Phase::Stationed), (None, Phase::Idle)] {
            let start = Instant::now();
            let accepted = game.travel(body, destination);
            let planning = start.elapsed();
            if !accepted {
                println!("no route found in {planning:?}");
                break;
            }
            let tick = game.worker().tick;
            let start = Instant::now();
            while game.worker().phase != phase {
                game.tick();
                assert!(game.worker().tick - tick < 250000);
            }
            let elapsed = start.elapsed();
            println!(
                "{phase:?} planning={planning:?} steps={} simulation={elapsed:?}",
                game.worker().tick - tick
            );
        }
    }
}
