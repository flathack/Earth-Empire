//! Native oracle for tests/globe-browser.mjs. Each vector starts at +X,
//! heads towards +Y, then turns, travels and approaches a target on +Z.
use earth_sim::globe::{Body, Pose};

fn output(p: Pose, distance: f64) -> [f64; 7] {
    let [x, y, z] = p.up();
    let [a, b, c] = p.forward();
    [x, y, z, a, b, c, distance]
}
fn main() {
    for radius in [384., 2048., 12000.] {
        let body = Body::new(1, radius).unwrap();
        let start = body.pose([1., 0., 0.], [0., 1., 0.]).unwrap();
        let target = body.pose([0., 0., 1.], [0., 1., 0.]).unwrap();
        for angle in [0., 1.234, -0.75, std::f64::consts::FRAC_PI_2] {
            for metres in [1., -7.5, radius * std::f64::consts::FRAC_PI_2, 234567.89] {
                let p = start.turn(angle).unwrap().advance(metres).unwrap();
                // Recreate the frame as it crosses the WASM boundary.
                let q = body
                    .pose(p.up(), p.forward())
                    .unwrap()
                    .approach(target, 32.)
                    .unwrap();
                let row = (
                    [radius, angle, metres],
                    output(p, 0.),
                    output(q, q.distance(target).unwrap()),
                );
                println!("{}", serde_json::to_string(&row).unwrap());
            }
        }
    }
}
