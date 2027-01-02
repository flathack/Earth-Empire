use earth_sim::globe::{Body, settlement::rows};
fn main() {
    for (id, radius) in [(0, 2048.), (1, 384.), (2, 12000.), (0, 1024.), (1, 4096.)] {
        for (seed, seats) in [(0, 1), (7, 2), (42, 8), (u32::MAX, 8)] {
            let data = rows(Body::new(id, radius).unwrap(), seed, seats, 0).unwrap();
            println!(
                "{}",
                serde_json::to_string(&((id, radius, seed, seats), data)).unwrap()
            );
        }
    }
}
