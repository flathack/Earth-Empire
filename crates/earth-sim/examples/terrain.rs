use earth_sim::terrain::Terrain;
fn main() {
    for kind in 0..7 {
        for size in 0..earth_sim::terrain::terrain_size_count() {
            for (seats, seed) in [(1, 0), (2, 42), (8, u32::MAX)] {
                let t = Terrain::new(kind, size, seats, seed).unwrap();
                let mut row = vec![t.width, f64::from(t.climate)];
                row.extend(t.starts.iter().flatten());
                for i in -8..=8 {
                    for j in -8..=8 {
                        row.push(
                            t.height(f64::from(i) * t.width / 16., f64::from(j) * t.width / 16.)
                                .unwrap(),
                        );
                    }
                }
                row.extend(t.spawn_rows());
                println!("{row:?}");
            }
        }
    }
}
