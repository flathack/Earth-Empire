use earth_sim::globe::{
    Body,
    field::{
        Actor, FlightStatus, Footprint, Formation, PlacementError, Projectile, Structure,
        ai_select_target, can_see, disc_hits_structure, discs_collide, formation_slots,
        in_weapon_range, road_sectors, run_audit, structure_sectors, surface_distance,
        validate_road, validate_structure,
    },
    sector::Address,
    surface::Surface,
};

#[test]
fn roads_and_oriented_buildings_span_sector_seams_poles_and_dateline_without_snapping() {
    let body = Body::new(0, 2048.0).unwrap();

    // Road straight over the North Pole crosses multiple cube-face sectors cleanly.
    let north = body.pose([0., 1., 0.], [1., 0., 0.]).unwrap();
    let road = validate_road(
        body,
        None,
        north.advance(-32.5).unwrap(),
        north.advance(32.5).unwrap(),
        3.0,
        &[],
    )
    .unwrap();
    assert!((road.length - 65.0).abs() < 1e-9);
    assert!(road_sectors(road).len() >= 2);

    // Building overlapping the road is rejected; building just outside clearance is accepted.
    let on_road = north.advance(1.234).unwrap().turn(0.61).unwrap();
    let footprint = Footprint::OrientedBox {
        half_width: 4.0,
        half_length: 9.5,
    };
    assert_eq!(
        validate_structure(body, None, on_road, footprint, &[], &[road], 0.25),
        Err(PlacementError::Occupied)
    );

    // Oriented building straddling the +X / +Z cube edge at arbitrary unrounded angle.
    let seam = body
        .pose([1., 0., 1.], [0., 1., 0.])
        .unwrap()
        .turn(0.4321)
        .unwrap();
    validate_structure(body, None, seam, footprint, &[], &[road], 0.25).unwrap();
    let building = Structure {
        id: 1,
        pose: seam,
        footprint,
    };
    assert!(structure_sectors(building).len() >= 2);
    // Exact rotated box collision agrees inside and outside along the rotated axes.
    let inside = seam.advance(8.5).unwrap();
    let outside_side = seam
        .turn(std::f64::consts::FRAC_PI_2)
        .unwrap()
        .advance(5.0)
        .unwrap();
    assert!(disc_hits_structure(inside, 0.35, building));
    assert!(!disc_hits_structure(outside_side, 0.35, building));

    // A road trying to pass through the building is rejected.
    let blocked_start = seam.advance(-15.0).unwrap();
    let blocked_end = seam.advance(15.0).unwrap();
    assert_eq!(
        validate_road(body, None, blocked_start, blocked_end, 2.0, &[building]),
        Err(PlacementError::Occupied)
    );
}

#[test]
fn road_and_building_reject_water_on_real_planetary_surface() {
    let body = Body::new(0, 2048.0).unwrap();
    let surface = Surface::new(body, 42);
    // Find a wet point on the generated planet and verify placement rejects it as Water.
    let wet = (0..1024)
        .map(|i| {
            let y = (f64::from(i) + 0.5) / 512. - 1.;
            let d = (1. - y * y).sqrt();
            let (s, c) = libm::sincos(f64::from(i) * 2.399963229728653);
            body.pose([d * c, y, d * s], [0., 1., 0.]).unwrap()
        })
        .find(|p| surface.height(p.up()).unwrap() < -5.0)
        .unwrap();
    assert_eq!(
        validate_structure(
            body,
            Some(surface),
            wet,
            Footprint::Circle { radius: 4.0 },
            &[],
            &[],
            0.25,
        ),
        Err(PlacementError::Water)
    );
    assert_eq!(
        validate_road(
            body,
            Some(surface),
            wet,
            wet.advance(10.0).unwrap(),
            2.0,
            &[],
        ),
        Err(PlacementError::Water)
    );
}

#[test]
fn formations_preserve_spacing_across_north_and_south_poles() {
    let body = Body::new(1, 384.0).unwrap();
    for pole_up in [[0., 1., 0.], [0., -1., 0.]] {
        let leader = body.pose(pole_up, [1., 0., 0.]).unwrap();
        for formation in [Formation::Line, Formation::Wedge, Formation::Box] {
            let slots = formation_slots(leader, formation, 9, 2.0).unwrap();
            assert_eq!(slots.len(), 9);
            // Adjacent slots maintain non-zero spacing even right on top of the pole.
            for i in 0..slots.len() {
                for j in (i + 1)..slots.len() {
                    let d = surface_distance(slots[i], slots[j]).unwrap();
                    assert!(d >= 1.9, "slots {i} and {j} collapsed at pole: {d}");
                }
            }
            // Confirm slots span multiple sectors at the pole.
            let sectors: Vec<[u32; 3]> = slots.iter().map(|&p| Address::from(p).sector()).collect();
            assert!(sectors.iter().any(|&s| s != sectors[0]));
        }
    }
}

#[test]
fn vision_range_projectiles_and_ai_share_great_circle_distance_and_isolate_bodies() {
    let planet = Body::new(0, 2048.0).unwrap();
    let moon = Body::new(1, 384.0).unwrap();
    // Place shooter just west of the 180-degree dateline and target just east of it.
    let dateline = planet.pose([-1., 0., 0.], [0., 0., 1.]).unwrap();
    let shooter = Actor {
        id: 1,
        owner: 0,
        team: 0,
        pose: dateline.advance(-6.0).unwrap(),
        radius: 0.35,
        sight: 25.0,
        min_range: 1.0,
        max_range: 16.0,
    };
    let east_target = Actor {
        id: 2,
        owner: 1,
        team: 1,
        pose: dateline.advance(6.0).unwrap(), // 12 m across dateline
        radius: 0.35,
        sight: 15.0,
        min_range: 0.0,
        max_range: 4.0,
    };
    let west_farther = Actor {
        id: 3,
        owner: 1,
        team: 1,
        pose: dateline.advance(-22.0).unwrap(), // 16 m on same side
        radius: 0.35,
        sight: 15.0,
        min_range: 0.0,
        max_range: 4.0,
    };
    let moon_twin = Actor {
        id: 4,
        owner: 1,
        team: 1,
        pose: moon
            .pose(shooter.pose.up(), shooter.pose.forward())
            .unwrap(),
        radius: 0.35,
        sight: 200.0,
        min_range: 0.0,
        max_range: 200.0,
    };

    assert!(can_see(shooter, east_target));
    assert!(in_weapon_range(shooter, east_target));
    assert!(!can_see(shooter, moon_twin));
    assert!(!in_weapon_range(shooter, moon_twin));
    assert!(!discs_collide(shooter.pose, 50.0, moon_twin.pose, 50.0));
    assert_eq!(
        ai_select_target(shooter, &[west_farther, moon_twin, east_target], 25.0),
        Some(2)
    );

    let mut shot = Projectile::launch(1, shooter, east_target, 3.0, 0.4, 30).unwrap();
    let mut result = FlightStatus::InFlight;
    for _ in 0..10 {
        result = shot.step(Some(east_target));
        if result != FlightStatus::InFlight {
            break;
        }
    }
    assert_eq!(
        result,
        FlightStatus::Hit {
            target_id: 2,
            damage: 30
        }
    );
    assert!(Projectile::launch(2, shooter, moon_twin, 3.0, 0.4, 30).is_none());
}

#[test]
fn deterministic_audit_passes_across_moon_planet_and_large_planet_radii() {
    for radius in [384.0, 2048.0, 12000.0] {
        let a = run_audit(radius, 42).unwrap();
        let b = run_audit(radius, 42).unwrap();
        assert_eq!(a, b);
        assert!(
            a[0] >= 2,
            "road must span multiple sectors at radius {radius}"
        );
        assert!(
            a[1] >= 2,
            "building must span multiple sectors at radius {radius}"
        );
        assert_eq!(a[2], 9);
        assert_eq!(a[3], 201);
        assert_eq!(a[4], 4);
        assert_eq!(a[5], 15);
    }
}

#[test]
fn road_and_building_order_agree_between_samples() {
    let b = Body::new(0, 2048.).unwrap();
    let pole = b.pose([0., 1., 0.], [1., 0., 0.]).unwrap();
    let a = pole.advance(-10.25).unwrap();
    let z = pole.advance(10.25).unwrap();
    let road = validate_road(b, None, a, z, 0.5, &[]).unwrap();
    let centre = pole
        .turn(std::f64::consts::FRAC_PI_2)
        .unwrap()
        .advance(5.3)
        .unwrap()
        .turn(std::f64::consts::FRAC_PI_8)
        .unwrap();
    let disk = Footprint::Circle { radius: 5. };
    let building = Structure {
        id: 1,
        pose: centre,
        footprint: disk,
    };
    assert_eq!(
        validate_road(b, None, a, z, 0.5, &[building]),
        Err(PlacementError::Occupied)
    );
    assert_eq!(
        validate_structure(b, None, centre, disk, &[], &[road], 0.25),
        Err(PlacementError::Occupied)
    );
    assert!((earth_sim::globe::field::distance_to_road(centre, road).unwrap() - 5.3).abs() < 1e-8);
}

#[test]
fn narrow_road_near_a_long_hangar_checks_the_full_arc_and_endpoints() {
    use earth_sim::globe::field::distance_to_road;
    let b = Body::new(0, 2048.).unwrap();
    let centre = b.pose([1., 0., 1.], [0., 1., 0.]).unwrap();
    let footprint = Footprint::OrientedBox {
        half_width: 1.,
        half_length: 50.,
    };
    let hangar = Structure {
        id: 2,
        pose: centre,
        footprint,
    };
    // Cross between two of the old perimeter samples.
    let axis = centre
        .advance(3.125)
        .unwrap()
        .turn(std::f64::consts::FRAC_PI_2)
        .unwrap();
    let a = axis.advance(-5.).unwrap();
    for (end, blocked) in [(5., true), (-1.48, true), (-1.52, false)] {
        let z = axis.advance(end).unwrap();
        let road = validate_road(b, None, a, z, 0.5, &[]).unwrap();
        let expected = if blocked {
            Err(PlacementError::Occupied)
        } else {
            Ok(())
        };
        assert_eq!(
            validate_road(b, None, a, z, 0.5, &[hangar]).map(|_| ()),
            expected
        );
        assert_eq!(
            validate_structure(b, None, centre, footprint, &[], &[road], 0.25),
            expected
        );
        let beyond = z.advance(2.).unwrap();
        assert!((distance_to_road(beyond, road).unwrap() - 2.).abs() < 1e-8);
        let behind = a.advance(-2.).unwrap();
        assert!((distance_to_road(behind, road).unwrap() - 2.).abs() < 1e-8);
    }
    let moon = Surface::new(Body::new(1, 384.).unwrap(), 42);
    assert_eq!(
        validate_structure(b, Some(moon), centre, footprint, &[], &[], 0.25),
        Err(PlacementError::WrongBody)
    );
    assert_eq!(
        validate_road(b, Some(moon), a, axis, 0.5, &[]),
        Err(PlacementError::WrongBody)
    );
}

#[test]
fn circular_foundations_keep_clearance_at_arbitrary_headings() {
    for radius in [384., 2048., 12000.] {
        let b = Body::new(0, radius).unwrap();
        let p = b.pose([1., 0., 0.], [0., 1., 0.]).unwrap();
        let heading = std::f64::consts::FRAC_PI_8;
        let footprint = Footprint::Circle { radius: 10. };
        for (distance, blocked) in [(19.9, true), (20.249, true), (20.251, false)] {
            let q = p
                .turn(heading)
                .unwrap()
                .advance(distance)
                .unwrap()
                .turn(-heading)
                .unwrap();
            for (first, second) in [(p, q), (q, p)] {
                let existing = Structure {
                    id: 1,
                    pose: first,
                    footprint,
                };
                let result = validate_structure(b, None, second, footprint, &[existing], &[], 0.25);
                assert_eq!(
                    result,
                    if blocked {
                        Err(PlacementError::Occupied)
                    } else {
                        Ok(())
                    }
                );
            }
        }
    }
}

#[test]
fn narrow_buildings_cross_between_samples_in_either_order() {
    use std::f64::consts::FRAC_PI_2;
    let hall = Footprint::OrientedBox {
        half_width: 1.,
        half_length: 50.,
    };
    for radius in [384., 2048., 12000.] {
        let body = Body::new(0, radius).unwrap();
        for up in [[0., 1., 0.], [0., -1., 0.], [1., 1., 0.], [-1., 0., 0.]] {
            let origin = body.pose(up, [0., 0., 1.]).unwrap().turn(0.137).unwrap();
            let a = origin.advance(-1.5625).unwrap();
            let b = origin.turn(FRAC_PI_2).unwrap().advance(-1.5625).unwrap();
            for (first, second) in [(a, b), (b, a)] {
                let existing = Structure {
                    id: 1,
                    pose: first,
                    footprint: hall,
                };
                assert_eq!(
                    validate_structure(body, None, second, hall, &[existing], &[], 0.25),
                    Err(PlacementError::Occupied)
                );
            }
        }
    }
}

#[test]
fn parallel_foundations_respect_the_gap_and_containment_on_a_sphere() {
    let square = Footprint::OrientedBox {
        half_width: 1.,
        half_length: 1.,
    };
    let small = Footprint::OrientedBox {
        half_width: 0.1,
        half_length: 0.1,
    };
    for radius in [384., 2048., 12000.] {
        let body = Body::new(0, radius).unwrap();
        let a = body
            .pose([1., 1., 0.], [0., 0., 1.])
            .unwrap()
            .turn(0.13)
            .unwrap();
        for (shift, shape, blocked) in [
            (0.33, small, true),
            (2.249, square, true),
            (2.251, square, false),
            (2.4, square, false),
        ] {
            let b = a.advance(shift).unwrap();
            let first = Structure {
                id: 1,
                pose: a,
                footprint: square,
            };
            let second = Structure {
                id: 2,
                pose: b,
                footprint: shape,
            };
            for (p, q) in [(first, second), (second, first)] {
                assert_eq!(
                    validate_structure(body, None, p.pose, p.footprint, &[q], &[], 0.25),
                    if blocked {
                        Err(PlacementError::Occupied)
                    } else {
                        Ok(())
                    }
                );
            }
        }
    }
}
