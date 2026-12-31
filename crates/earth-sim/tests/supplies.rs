use earth_sim::terrain::Terrain;
fn radius(id: u32) -> f64 {
    match id {
        4 => 3.,
        5 => 2.,
        6 | 7 => 0.35,
        _ => 0.8,
    }
}
#[test]
fn supplies_are_balanced_separated_and_on_the_right_surface() {
    for kind in 0..7 {
        for size in 0..earth_sim::terrain::terrain_size_count() {
            for seats in 1..=8 {
                for seed in [0, 42, u32::MAX] {
                    let t = Terrain::new(kind, size, seats, seed).unwrap();
                    let data = t.spawn_rows();
                    assert_eq!(data, t.spawn_rows());
                    let (rows, tail) = data.as_chunks::<3>();
                    assert!(tail.is_empty());
                    let count = |id| rows.iter().filter(|p| p[0] == id).count();
                    assert_eq!(count(9.), seats as usize);
                    assert_eq!(
                        count(10.),
                        if matches!(kind, 2 | 3) {
                            0
                        } else {
                            seats as usize
                        },
                        "{t:?}"
                    );
                    for (seat, &[x, z]) in t.starts.iter().enumerate() {
                        let group = &rows[24 * seat..24 * seat + 24];
                        assert_eq!(group[0], [4., x, z]);
                        for (id, n) in [1, 1, 1, 12, 1, 1, 4, 2, 1].into_iter().enumerate() {
                            assert_eq!(group.iter().filter(|p| p[0] == id as f64).count(), n)
                        }
                        for &[id, a, b] in group {
                            assert!((x - a).hypot(z - b) + radius(id as u32) <= 11.5);
                        }
                    }
                    // Sweep in x. Beyond the largest possible combined radius
                    // the squared distance check is guaranteed to pass.
                    let mut sorted = rows.to_vec();
                    sorted.sort_by(|a, b| a[1].total_cmp(&b[1]));
                    let rows = &sorted;
                    for (i, &[id, x, z]) in rows.iter().enumerate() {
                        let r = radius(id as u32);
                        for (a, b) in [(0., 0.), (r, 0.), (-r, 0.), (0., r), (0., -r)] {
                            assert_eq!(
                                t.height(x + a, z + b).unwrap() > 0.,
                                id != 10.,
                                "{t:?} {:?}",
                                rows[i]
                            );
                        }
                        for &[k, a, b] in rows[..i].iter().rev() {
                            if x - a > r + 3.25 {
                                break;
                            }
                            let min = r + radius(k as u32) + 0.25;
                            assert!(
                                (x - a) * (x - a) + (z - b) * (z - b) >= min * min,
                                "{t:?} {:?} {:?}",
                                rows[i],
                                [k, a, b]
                            );
                        }
                    }
                }
            }
        }
    }
}
