//! Positions near the poles, face boundaries, and a full great-circle walk.
use earth_sim::globe::{Body, surface::Surface};
fn main() {
    for (id, radius) in [(0, 2048.), (1, 384.), (2, 12000.)] {
        let body = Body::new(id, radius).unwrap();
        for seed in [0, 7, 42, u32::MAX] {
            let surface = Surface::new(body, seed);
            for up in [
                [-1., 0., 0.],
                [0., 1., 0.],
                [0., -1., 0.],
                [1., 1., 0.],
                [1., -1., 0.5],
                [-1., 0., 1e-8],
            ] {
                let start = body.pose(up, [0., 0., 1.]).unwrap();
                for budget in [2., radius * std::f64::consts::TAU] {
                    let step = surface
                        .walk(start, budget)
                        .map(|t| (t.pose.up(), t.pose.forward(), t.metres, t.progress as u32));
                    println!(
                        "{}",
                        serde_json::to_string(&(
                            (id, radius, seed, up, budget),
                            surface.height(up).unwrap(),
                            step
                        ))
                        .unwrap()
                    );
                }
            }
        }
    }
}
