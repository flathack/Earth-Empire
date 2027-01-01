//! Native oracle for tests/globe-field.test.js and tests/globe-field-browser.mjs.
use earth_sim::globe::field::run_audit;

fn main() {
    for radius in [384.0, 2048.0, 12000.0] {
        for seed in [0, 42] {
            let words = run_audit(radius, seed).expect("valid spherical field audit");
            let row = ([radius, f64::from(seed)], words);
            println!("{}", serde_json::to_string(&row).unwrap());
        }
    }
}
