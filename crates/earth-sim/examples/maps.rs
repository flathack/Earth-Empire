// Native oracle for the browser test. Every line is one tick-zero map.
fn main() {
    for seats in 1..=8 {
        for seed in [None, Some(0), Some(42), Some(u32::MAX)] {
            let rows = earth_sim::map_rows(seats, seed).unwrap();
            println!("{rows:?}");
        }
    }
}
