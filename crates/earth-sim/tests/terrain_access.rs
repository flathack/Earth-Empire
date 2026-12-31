//! Sample connectivity for QA only. Construction never snaps to these samples.
use earth_sim::terrain::Terrain;
use std::collections::BTreeSet;

const N: usize = 101;

fn check(map: &Terrain, kind: u32) {
    let coordinate = |i: usize| (i as f64 - 50.) * map.width / 100.;
    let dry: Vec<_> = (0..N * N)
        .map(|p| map.height(coordinate(p % N), coordinate(p / N)).unwrap() > 0.)
        .collect();
    let mut labels = vec![None; dry.len()];
    let mut shores = BTreeSet::new();
    let mut starts = BTreeSet::new();
    let index = |x: f64| (x / map.width * 100. + 50.).round() as usize;
    for &[x, z] in &map.starts {
        let start = index(x) + N * index(z);
        assert!(dry[start]);
        if let Some(label) = labels[start] {
            starts.insert(label);
            continue;
        }
        starts.insert(start);
        labels[start] = Some(start);
        let mut stack = vec![start];
        while let Some(p) = stack.pop() {
            let (i, j) = (p % N, p / N);
            for (dx, dz) in [(-1, 0), (1, 0), (0, -1), (0, 1)] {
                let (Some(a), Some(b)) = (i.checked_add_signed(dx), j.checked_add_signed(dz))
                else {
                    continue;
                };
                if a >= N || b >= N {
                    continue;
                }
                let q = a + N * b;
                if !dry[q] {
                    shores.insert(start);
                } else if labels[q].is_none() {
                    labels[q] = Some(start);
                    stack.push(q);
                }
            }
        }
    }
    let islands = kind >= 4;
    assert_eq!(
        starts.len(),
        if islands { map.starts.len() } else { 1 },
        "{map:?}"
    );
    if matches!(kind, 2 | 3) {
        assert!(shores.is_empty())
    } else {
        assert_eq!(shores, starts, "{map:?}")
    }
}

#[test]
fn land_routes_island_separation_and_access_to_shore() {
    for kind in 0..7 {
        for size in 0..earth_sim::terrain::terrain_size_count() {
            for (players, seed) in [(2, 0), (5, 42), (8, u32::MAX)] {
                check(&Terrain::new(kind, size, players, seed).unwrap(), kind);
            }
        }
    }
}

#[test]
fn harbor_approach_and_boat_route_for_each_start() {
    let mut tested = 0;
    for kind in 0..7 {
        for size in 0..earth_sim::terrain::terrain_size_count() {
            for (players, seed) in [(2, 0), (5, 42), (8, u32::MAX)] {
                let map = Terrain::new(kind, size, players, seed).unwrap();
                assert_eq!(map.harbor(players as usize), None);
                for seat in 0..players as usize {
                    let result = map.harbor(seat);
                    if matches!(kind, 2 | 3) {
                        assert_eq!(result, None);
                        continue;
                    }
                    let [dock, exit, fish] = result.unwrap_or_else(|| {
                        panic!("no harbor for {kind}/{size}/{players}/{seed}/{seat}")
                    });
                    assert_eq!(map.landing(dock), Some(exit));
                    assert!(map.path(exit, fish, true, &[]).is_some());
                    tested += 1;
                }
            }
        }
    }
    assert_eq!(
        tested,
        5 * (2 + 5 + 8) * earth_sim::terrain::terrain_size_count()
    );
}
