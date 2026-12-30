use earth_sim::{placement::site_overlaps, terrain::Terrain};
use serde_json::json;

// House for seat zero on an untouched map, using the spawn ABI. Friendly
// walkers move out of the way, but other players' units block construction.
fn house(t: &Terrain, rows: &[[f64; 3]], point: [f64; 2]) -> u8 {
    let radius = 1.65;
    if !t.site(point, radius) {
        return 0;
    }
    for (i, &[kind, x, z]) in rows.iter().enumerate() {
        let (r, unit) = match kind as u32 {
            4 => (3., false),
            5 => (2., false),
            6 | 7 if i < 24 => continue,
            6 | 7 => (0.35, true),
            _ => (0.8, false),
        };
        if site_overlaps(x - point[0], z - point[1], radius, r, unit) {
            return 1;
        }
    }
    2
}

fn main() {
    for kind in 0..7 {
        for size in 0..earth_sim::terrain::terrain_size_count() {
            for (seats, seed) in [(1, 0), (2, 42), (8, u32::MAX)] {
                let t = Terrain::new(kind, size, seats, seed).unwrap();
                let spawns = t.spawn_rows();
                let (objects, rest) = spawns.as_chunks::<3>();
                assert!(rest.is_empty());
                let mut heights = Vec::new();
                let mut sites = Vec::new();
                for i in -8..=8 {
                    for j in -8..=8 {
                        let x = f64::from(i) * t.width / 16.;
                        let z = f64::from(j) * t.width / 16.;
                        heights.push(t.height(x, z).unwrap());
                        if i < 8 && j < 8 {
                            // Interior probe in each stratum, deliberately unsnapped.
                            sites.push(house(
                                &t,
                                objects,
                                [x + t.width * 0.37 / 16., z + t.width * 0.63 / 16.],
                            ));
                        }
                    }
                }
                let ports: Vec<_> = (0..t.starts.len()).map(|i| t.harbor(i)).collect();
                println!(
                    "{}",
                    json!({
                        "kind":kind,"size":size,"seats":seats,"seed":seed,
                        "width":t.width,"climate":t.climate,"starts":t.starts,
                        "heights":heights,"sites":sites,"ports":ports,"spawns":spawns
                    })
                );
            }
        }
    }
    let climates: Vec<_> = (0..1024)
        .map(|seed| Terrain::new(0, 0, 2, seed).unwrap().climate)
        .collect();
    println!("{climates:?}");
}
