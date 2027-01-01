use earth_sim::globe::{
    Body, Vector,
    surface::{Progress, Surface},
};
use std::f64::consts::TAU;

const EAST: Vector = [0., 0., 1.];
const NORTH: Vector = [0., 1., 0.];
const SEAM: Vector = [-1., 0., 0.];

#[test]
fn same_direction_on_adjacent_faces_has_identical_relief() {
    for seed in [0, 42, u32::MAX] {
        let body = Body::new(1, 2048.).unwrap();
        let surface = Surface::new(body, seed);
        for axis in 0..3 {
            for sign in [-1., 1.] {
                for i in -32..=32 {
                    let mut edge = [1., sign, i as f64 / 32.];
                    edge.rotate_left(axis);
                    let h = surface.height(edge).unwrap();
                    assert_eq!(surface.height(edge.map(|x| x * 2.)), Some(h));
                    for side in [-1., 1.] {
                        let mut near = edge;
                        near[axis] += side * 1e-10;
                        assert!((surface.height(near).unwrap() - h).abs() < 1e-6);
                    }
                }
            }
        }
        assert!(surface.height([0.; 3]).is_none());
        assert!(surface.height([0., f64::NAN, 0.]).is_none());
    }
}

#[test]
fn pole_seam_and_sector_walks_retain_the_heading() {
    for radius in [384., 2048., 12000.] {
        let body = Body::new(4, radius).unwrap();
        for up in [SEAM, NORTH, [0., -1., 0.], [1., 1., 0.]] {
            let center = body.pose(up, EAST).unwrap();
            let start = center.advance(-2.).unwrap();
            let surface = (0..100)
                .map(|s| Surface::new(body, s))
                .find(|s| s.height(up).unwrap() > 0.02 * radius.min(2048.))
                .unwrap();
            let travel = surface.walk(start, 4.).unwrap();
            assert_eq!(travel.progress, Progress::Complete);
            assert_eq!(travel.pose, start.advance(4.).unwrap());
            assert_eq!(travel.metres, 4.);
        }
    }
}

#[test]
fn long_steps_stop_before_water_even_if_the_destination_is_dry() {
    for radius in [384., 2048., 12000.] {
        let body = Body::new(0, radius).unwrap();
        let start = body.pose(SEAM, EAST).unwrap();
        let surface = (0..100)
            .map(|s| Surface::new(body, s))
            .find(|s| s.height(SEAM).unwrap() > 0. && s.height(EAST).unwrap() < 0.)
            .unwrap();
        let circumference = TAU * radius;
        let travel = surface.walk(start, circumference).unwrap();
        assert_eq!(travel.progress, Progress::Coast);
        assert!(travel.metres > 0. && travel.metres < circumference / 4.);
        let last = surface.height(travel.pose.up()).unwrap();
        assert!(last > 0. && last < 0.001);
        for i in 0..=1024 {
            let p = start.advance(travel.metres * i as f64 / 1024.).unwrap();
            assert!(surface.height(p.up()).unwrap() > 0.);
        }
        assert!(surface.walk(body.pose(EAST, NORTH).unwrap(), 1.).is_none());
        assert!(surface.walk(start, -1.).is_none());
        assert!(surface.walk(start, f64::INFINITY).is_none());
        let satellite = Body::new(1, radius).unwrap();
        assert!(
            surface
                .walk(satellite.pose(SEAM, EAST).unwrap(), 1.)
                .is_none()
        );
        assert_ne!(
            surface.height(SEAM),
            Surface::new(satellite, 0).height(SEAM)
        );
    }
}
