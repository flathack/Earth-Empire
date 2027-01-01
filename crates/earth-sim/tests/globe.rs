use earth_sim::globe::{Body, Pose, Vector};
use std::f64::consts::{FRAC_PI_2, PI, TAU};
const X: Vector = [1., 0., 0.];
const Y: Vector = [0., 1., 0.];
const Z: Vector = [0., 0., 1.];
fn start() -> Pose {
    Body::new(1, 2048.).unwrap().pose(X, Y).unwrap()
}
fn near(a: Vector, b: Vector) {
    for (x, y) in a.into_iter().zip(b) {
        assert!((x - y).abs() < 1e-10, "{a:?} vs {b:?}");
    }
}

#[test]
fn march_crosses_both_poles_and_keeps_heading() {
    let mut p = start();
    let quarter = p.body().radius() * FRAC_PI_2;
    for (up, forward) in [
        (Y, [-1., 0., 0.]),
        ([-1., 0., 0.], [0., -1., 0.]),
        ([0., -1., 0.], X),
        (X, Y),
    ] {
        p = p.advance(quarter).unwrap();
        near(p.up(), up);
        near(p.forward(), forward);
    }
    near(start().turn(FRAC_PI_2).unwrap().forward(), [0., 0., -1.]);
}

#[test]
fn arbitrary_headings_circle_planets_and_moons_in_short_steps() {
    for radius in [384., 2048., 12000.] {
        let body = Body::new(42, radius).unwrap();
        for angle in [0., PI, 0.043, 2.127, -5.7] {
            let initial = body.pose([1., 2., -3.], Z).unwrap().turn(angle).unwrap();
            let mut p = initial;
            for _ in 0..8192 {
                p = p.advance(TAU * radius / 8192.).unwrap()
            }
            near(p.up(), initial.up());
            near(p.forward(), initial.forward());
            near(
                initial.advance(-7.).unwrap().advance(7.).unwrap().up(),
                initial.up(),
            );
        }
    }
}

#[test]
fn short_route_crosses_longitude_seam_and_stops_at_target() {
    let body = start().body();
    let seam = body.pose([-1., 0., 0.], Z).unwrap();
    let a = seam.advance(-1.25).unwrap();
    let b = seam.advance(1.75).unwrap();
    assert!((a.distance(b).unwrap() - 3.).abs() < 1e-10);
    near(
        a.turn(PI).unwrap().approach(b, 1.25).unwrap().up(),
        seam.up(),
    );
    assert_eq!(a.approach(b, 100.).unwrap().distance(b), Some(0.));
}

#[test]
fn antipodes_continue_current_course_and_reject_cross_body_targets() {
    let p = start();
    let opposite = p.body().pose([-1., 0., 0.], Z).unwrap();
    assert_eq!(p.distance(opposite), Some(PI * p.body().radius()));
    near(
        p.approach(opposite, FRAC_PI_2 * p.body().radius())
            .unwrap()
            .up(),
        Y,
    );
    let moon = Body::new(2, p.body().radius()).unwrap().pose(X, Y).unwrap();
    assert!(p.distance(moon).is_none());
    assert!(p.approach(moon, 100.).is_none());
    assert_eq!(p.approach(p, 10.), Some(p));
}

#[test]
fn invalid_axes_and_distances_are_rejected() {
    let p = start();
    for invalid in [0., -1., f64::NAN, f64::INFINITY, f64::MAX] {
        assert!(Body::new(0, invalid).is_none());
    }
    for axis in [[0.; 3], X, [f64::NAN, 1., 2.]] {
        assert!(p.body().pose(X, axis).is_none());
    }
    assert!(p.advance(f64::INFINITY).is_none());
    assert!(p.turn(f64::NAN).is_none());
    assert!(p.approach(p, -1.).is_none());
}
