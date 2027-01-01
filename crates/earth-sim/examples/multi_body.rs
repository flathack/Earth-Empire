//! Native oracle for tests/multi-body.test.js and tests/multi-body-browser.mjs.
use earth_sim::globe::system::{globe_age_audit, run_audit, transit_ticks};

fn main() {
    for seed in [0, 2, 7, 42] {
        let words = run_audit(seed).expect("valid multi-body audit seed");
        let row = (
            seed,
            [
                transit_ticks(0, 1),
                transit_ticks(1, 2),
                transit_ticks(0, 2),
            ],
            words,
            globe_age_audit(seed).to_string(),
        );
        println!("{}", serde_json::to_string(&row).unwrap());
    }
}
