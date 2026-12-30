//! #333: compare the initial 24 objects of each camp, independently of
//! later orders, path tie breaks, biome-specific expansion sites and combat.
use earth_sim::{
    map_rows,
    navigation::Point,
    terrain::Terrain,
    vision::{vision_covers, vision_radius},
};

const SEEDS: [u32; 6] = [0, 17, 42, 73, 211, u32::MAX];
type Row = [f64; 3];

fn point([_, x, z]: Row) -> Point {
    [x, z]
}

fn distance(a: Row, b: Row) -> f64 {
    (a[1] - b[1]).hypot(a[2] - b[2])
}

fn radius(row: Row) -> f64 {
    match row[0] as u32 {
        4 => 3.,
        5 => 2.,
        6 | 7 => 0.35,
        _ => 0.8,
    }
}

fn audit(rows: &[Row], seats: usize, terrain: Option<&Terrain>, river: bool) {
    let camps = &rows[..24 * seats];
    let width = terrain.map_or(100., |t| t.width);
    for (i, &object) in camps.iter().enumerate() {
        let [x, z] = point(object);
        let r = radius(object);
        assert!(x.abs().max(z.abs()) + r <= width / 2., "{object:?}");
        if river {
            assert!(z.abs() - r >= 4.);
        }
        if let Some(t) = terrain {
            assert!(t.surface([x, z], r, false), "{object:?}");
        }
        for &other in &rows[i + 1..] {
            assert!(
                distance(object, other) >= r + radius(other),
                "overlap {object:?} {other:?}"
            );
        }
    }

    for (i, camp) in camps.as_chunks::<24>().0.iter().enumerate() {
        // Every worker starts at an equivalent distance from each deposit,
        // even after rotation. Plains coordinates are rounded to millimetres.
        for (src, &a) in camp[..8].iter().enumerate() {
            for (dst, &b) in camp.iter().enumerate() {
                let delta = distance(a, b) - distance(camps[src], camps[dst]);
                assert!(delta.abs() < 0.003, "camp {i}, {src}->{dst}: {delta}");
            }
            for (j, other) in camps.as_chunks::<24>().0.iter().enumerate() {
                if i == j {
                    continue;
                }
                let sight = vision_radius(src < 2, src == 0, 0);
                for &[_, x, z] in &other[..8] {
                    assert!(
                        !vision_covers(a[1], a[2], x, z, sight, width as u32),
                        "camp {i} sees camp {j}: {a:?} -> {x},{z}"
                    );
                }
            }
        }
    }
}

#[test]
fn starting_footprints_supply_distances_and_visibility() {
    for seats in 2..=8 {
        for seed in SEEDS.into_iter().map(Some).chain([None]) {
            let rows = map_rows(seats, seed).unwrap();
            audit(
                rows[4..].as_chunks::<3>().0,
                seats as usize,
                None,
                seed.is_none(),
            );
        }
        for kind in 0..7 {
            for seed in SEEDS {
                let map = Terrain::new(kind, 0, seats, seed).unwrap();
                let rows = map.spawn_rows();
                audit(rows.as_chunks::<3>().0, seats as usize, Some(&map), false);
            }
        }
    }
}

#[test]
fn generated_camps_can_reach_every_starter_supply() {
    for seats in 2..=8 {
        for kind in 0..7 {
            for seed in SEEDS {
                let map = Terrain::new(kind, 0, seats, seed).unwrap();
                let data = map.spawn_rows();
                let rows = &data.as_chunks::<3>().0[..24 * seats as usize];
                let blocks = rows
                    .as_chunks::<24>()
                    .0
                    .iter()
                    .flat_map(|camp| camp[..2].iter().map(|&r| [r[1], r[2], radius(r)]))
                    .collect::<Vec<_>>();
                for (i, camp) in rows.as_chunks::<24>().0.iter().enumerate() {
                    for &target in &camp[8..] {
                        let worker = *camp[2..6]
                            .iter()
                            .min_by(|&&a, &&b| distance(a, target).total_cmp(&distance(b, target)))
                            .unwrap();
                        assert!(
                            map.path(point(worker), point(target), false, &blocks)
                                .is_some(),
                            "terrain {kind}, {seats} seats, seed {seed}, camp {i}: {worker:?} -> {target:?}"
                        );
                    }
                }
            }
        }
    }
}

// Compare opposite camps independently of the size of the map. Positive
// advance means that the midpoint of the two guards is ahead of its town
// along the line of centres. This is a geometric measure, not a path length.
fn advance(camp: &[Row], enemy: Row) -> f64 {
    let [x, z] = point(camp[0]);
    let dx = (camp[6][1] + camp[7][1]) * 0.5 - x;
    let dz = (camp[6][2] + camp[7][2]) * 0.5 - z;
    (dx * (enemy[1] - x) + dz * (enemy[2] - z)) / distance(camp[0], enemy)
}

fn guard_gap(rows: &[Row], a: usize, b: usize) -> f64 {
    let (a, b) = (&rows[24 * a..], &rows[24 * b..]);
    (advance(a, b[0]) - advance(b, a[0])).abs()
}

#[test]
fn compare_opposing_guard_positions() {
    let river = map_rows(4, None).unwrap();
    let rows = river[4..].as_chunks::<3>().0;
    assert!(guard_gap(rows, 0, 1) < 1e-10);
    println!("river, seats 1/3: {:.3} m", guard_gap(rows, 1, 3));
    for n in [2, 4, 6, 8] {
        let mut max_gap: f64 = 0.;
        let mut min_gap = f64::INFINITY;
        for seed in SEEDS {
            let plains = map_rows(n, Some(seed)).unwrap();
            let b = n as usize / 2;
            let p = plains[4..].as_chunks::<3>().0;
            let data = Terrain::new(1, 0, n, seed).unwrap().spawn_rows();
            let t = data.as_chunks::<3>().0;
            for a in 0..b {
                assert!(guard_gap(p, a, a + b) < 0.003);
                let gap = guard_gap(t, a, a + b);
                max_gap = max_gap.max(gap);
                min_gap = min_gap.min(gap);
                if n == 4 {
                    assert!(gap < 1e-10);
                }
            }
        }
        println!("Mediterranean, {n} seats: {min_gap:.3}..{max_gap:.3} m");
    }
}
