//! Stable production shared by both profiles. Epoch bounds are inclusive.
//! Training and promotion use the same 500 ms scale as the archery range.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn stable_available(revision: u32, epoch: u32) -> bool {
    matches!(revision, 1..=3) && (3..=9).contains(&epoch)
}

/// Gold object 13, field 144. The reference stores the radius squared
/// as a float, but compares it against the unrounded centre distance.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn trample_radius(revision: u32) -> f64 {
    if revision == 3 { 1.1 } else { 0. }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn trample_reaches(revision: u32, x: f64, z: f64, tx: f64, tz: f64) -> bool {
    let radius = trample_radius(revision) as f32;
    let dx = f64::from(tx as f32) - f64::from(x as f32);
    let dz = f64::from(tz as f32) - f64::from(z as f32);
    radius > 0. && dx * dx + dz * dz <= f64::from(radius * radius)
}

/// from, to, food, gold, duration, health, attack, reach, interval, speed,
/// predecessor, upgrade price per resource, population, attack class, family, weapon, upgrade ticks.
/// For the stable itself field 3 is wood.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn stable_field(object: u32, field: u32) -> f64 {
    if object == 64 {
        return match field {
            0 => 3.,
            1 => 9.,
            3 => 225.,
            4 => 90.,
            5 => 1250.,
            _ => 0.,
        };
    }
    if object == 2 && field == 16 {
        return 120.;
    }
    if field == 16 && matches!(object, 138 | 139 | 236 | 312) {
        return 100.;
    }
    let row: [f64; 16] = match object {
        513 => [
            5., 5., 55., 55., 80., 225., 18., 5., 2., 0.8, 0., 0., 2., 42., 14., 2.,
        ],
        311 => [
            7., 9., 70., 65., 86., 425., 55., 4., 5., 0.8, 0., 0., 2., 16., 19., 3.,
        ],
        2 => [
            9., 9., 70., 65., 86., 480., 65., 5., 3., 0.8, 311., 120., 2., 16., 19., 3.,
        ],
        136 => [
            3., 9., 60., 60., 86., 240., 17., 0.6, 2., 0.8, 0., 0., 2., 49., 15., 0.,
        ],
        137 => [
            4., 6., 60., 60., 86., 290., 23., 0.6, 2., 0.8, 0., 0., 2., 13., 41., 2.,
        ],
        13 => [
            4., 4., 120., 80., 96., 600., 23., 0.6, 2., 0.5, 0., 0., 2., 6., 48., 5.,
        ],
        138 => [
            5., 9., 60., 60., 86., 440., 24., 0.6, 2., 0.8, 136., 65., 2., 49., 15., 0.,
        ],
        139 => [
            6., 6., 60., 60., 86., 400., 38., 0.8, 2., 0.8, 137., 80., 2., 13., 41., 2.,
        ],
        236 => [
            7., 9., 60., 60., 86., 605., 40., 0.6, 2., 0.8, 138., 95., 2., 49., 15., 0.,
        ],
        312 => [
            9., 9., 60., 60., 86., 655., 60., 0.6, 2., 0.8, 236., 120., 2., 49., 15., 0.,
        ],
        _ => return 0.,
    };
    row.get(field as usize).copied().unwrap_or(0.)
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn stable_armour(object: u32, weapon: u32) -> u32 {
    match (object, weapon) {
        (513, 0) => 7,
        (311, 0) => 20,
        (2, 0) => 25,
        (136 | 138, 1) => 6,
        (137, 0) => 5,
        (137, 2) | (138, 0) => 2,
        (139, 0) => 10,
        (139, 2) | (236, 1) => 8,
        (138 | 236, 3) => 20,
        (236, 0) => 1,
        (312, 1) => 9,
        (312, 3) => 31,
        _ => 0,
    }
}
/// Non-neutral mounted target matchups. The standard ram and anti-air
/// exclusions still take precedence in the combat dispatcher.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn stable_percent(class: u32, family: u32) -> u32 {
    match (class, family) {
        (7 | 9 | 11 | 12 | 18 | 19 | 36 | 37, 14 | 19) => 0,
        (2, 14) => 350,
        (3 | 16 | 23 | 28 | 29, 14) => 200,
        (4 | 13 | 14 | 33 | 35 | 55, 14) => 150,
        (10, 14) => 75,
        (17, 14) => 225,
        (22 | 26 | 46, 14) => 300,
        (48 | 49, 14) => 125,
        (54, 14) => 110,
        (2, 19) => 400,
        (3 | 23 | 29, 19) => 200,
        (5 | 14 | 35, 19) => 150,
        (17 | 32, 19) => 175,
        (25, 19) => 70,
        (26, 19) => 300,
        (54, 19) => 65,
        (55, 19) => 75,
        (16, 3 | 44) => 12,
        (16, 4) => 50,
        (16, 9 | 47) => 44,
        (16, 12) => 65,
        (16, 13 | 15) => 250,
        (16, 30) => 20,
        (16, 36) => 75,
        (16, 39 | 40) => 150,
        (16, 49) => 200,
        (42, 3) => 30,
        (42, 6 | 36) => 200,
        (42, 8 | 45) => 50,
        (42, 10) => 90,
        (42, 11) => 10,
        (42, 13 | 15) => 175,
        (42, 40) => 130,
        (42, 44) => 40,
        (13, 3) => 33,
        (13, 10) => 170,
        (13, 13 | 45) => 200,
        (13, 36) => 125,
        (2, 41 | 48) => 350,
        (3 | 28 | 29, 41 | 48) => 200,
        (7 | 9 | 11 | 12 | 18 | 19 | 36 | 37, 41 | 48) => 0,
        (4 | 13 | 14 | 33 | 35 | 38 | 55, 41) => 150,
        (10, 41) => 75,
        (16 | 23 | 26, 41) => 200,
        (17, 41) => 225,
        (22, 41) => 300,
        (4 | 33, 48) => 170,
        (5 | 55, 48) => 200,
        (13 | 49, 48) => 80,
        (16 | 42, 48) => 250,
        (17, 48) => 125,
        (21 | 26 | 54, 48) => 300,
        (35, 48) => 150,
        _ => 100,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn trample_checks_the_same_float_boundary_as_gold() {
        for revision in [0, 1, 2, 4] {
            assert!(!trample_reaches(revision, 0., 0., 0., 0.));
        }
        for (x, z, inside) in [
            (0., 0., true),
            (1.099, 0., true),
            (1.1, 0., false),
            (1.101, 0., false),
            (-0.77, 0.77, true),
            (-0.78, 0.78, false),
            (f64::NAN, 0., false),
        ] {
            assert_eq!(trample_reaches(3, 0., 0., x, z), inside);
        }
    }
    #[test]
    fn epochs_and_upgrade_lines() {
        for epoch in 0..=15 {
            assert_eq!(stable_available(1, epoch), (3..=9).contains(&epoch));
        }
        assert!(!stable_available(0, 4));
        for id in [136, 137, 13, 138, 139, 236, 312, 513, 311, 2] {
            assert_eq!(stable_field(id, 12), 2.);
            let prev = stable_field(id, 10) as u32;
            if prev != 0 {
                assert!(stable_field(prev, 0) < stable_field(id, 0));
                assert!(stable_field(id, 11) > 0.);
            }
        }
        assert_eq!(stable_field(675, 1), 0.);
        assert_eq!(stable_field(136, 16), 0.);
    }
}
