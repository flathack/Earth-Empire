//! Starter supplies use the existing 24-row seat convention. Extra deposits
//! use a separate stream so changing vegetation never moves a shoreline.
use super::{Kind as Landscape, RING, Terrain, mix};
use crate::Kind;

pub const RESOURCE_VERSION: u32 = 2;
struct Stream(u32);
impl Stream {
    fn draw(&mut self) -> f64 {
        self.0 = self.0.wrapping_add(0x9e3779b9);
        f64::from(mix(self.0)) / 4294967296.
    }
}

pub(crate) fn large_camp(seed: u32, mut add: impl FnMut(Kind, f64, f64)) {
    use Kind::*;
    add(Town, -6.5, 0.);
    add(Barracks, 6.5, 0.);
    for i in 0..4 {
        add(Villager, 1.3 * f64::from(i) - 6., -7.)
    }
    for i in 0..2 {
        add(Soldier, 2. + 1.4 * f64::from(i), -7.)
    }
    add(Berries, -8., -7.);
    add(Stone, 0., -3.75);
    add(Iron, -3., -10.);
    add(Gold, 7., -8.);
    let mut grove = Stream(seed ^ 0x574f4f44);
    for i in 0..12 {
        let dx = -5. + 2. * f64::from(i % 6);
        let dz = 7. + 2. * f64::from(i / 6);
        add(
            Tree,
            dx + 0.2 * (grove.draw() - 0.5),
            dz + 0.2 * (grove.draw() - 0.5),
        )
    }
}

impl Terrain {
    /// Triples [entity ID, x, z], in spawn order. No map header.
    pub fn spawn_rows(&self) -> Vec<f64> {
        self.camp_rows(false)
    }

    pub fn camp_rows(&self, large: bool) -> Vec<f64> {
        use Kind::*;
        let large = large && self.width >= 2048.;
        let mut rows = Vec::new();
        let rotation = mix(self.seed ^ 0x524f5441) % 4;
        for (seat, &[x, z]) in self.starts.iter().enumerate() {
            let mut add = |kind: Kind, a: f64, b: f64| {
                let (dx, dz) = match (rotation + seat as u32) % 4 {
                    0 => (a, b),
                    1 => (-b, a),
                    2 => (-a, -b),
                    _ => (b, -a),
                };
                rows.extend([kind as u32 as f64, x + dx, z + dz]);
            };
            // Leave a metre between the two six-metre foundations.
            // Rotate the resources with the buildings, keeping entity IDs stable.
            if large {
                large_camp(self.seed, add);
                continue;
            }
            add(Town, 0., 0.);
            add(Barracks, 6.5, 0.);
            for i in 0..4 {
                add(Villager, 1.3 * f64::from(i) - 1.95, -5.)
            }
            for i in 0..2 {
                add(Soldier, 5. + 1.4 * f64::from(i), -3.5)
            }
            add(Berries, -5., -4.);
            add(Stone, -7., -1.);
            add(Iron, 1., -8.);
            add(Gold, 7., 4.);
            // A common seed gives every town the same gathering distances.
            let mut grove = Stream(self.seed ^ 0x574f4f44);
            for (dx, dz) in [
                (-6.9, 4.1),
                (-4.5, 4.6),
                (-2.2, 5.1),
                (0., 4.7),
                (2.3, 4.2),
                (4.5, 4.4),
                (-6.2, 6.4),
                (-4., 7.1),
                (-1.5, 7.6),
                (0.9, 7.1),
                (3., 6.6),
                (4.3, 8.5),
            ] {
                add(
                    Tree,
                    dx + 0.2 * (grove.draw() - 0.5),
                    dz + 0.2 * (grove.draw() - 0.5),
                )
            }
        }
        let mut rng = Stream(self.seed ^ 0x4d494e45);
        let mut trees = Stream(self.seed ^ 0x54524545);
        // A clearing can only conflict with its own or eight adjacent 10 m cells.
        // Cell order never affects the RNG or placement order.
        let spacing = if self.valleys { 18. } else { 10. };
        let stride = (self.width / spacing).ceil() as usize + 2;
        let mut cells = vec![Vec::<([f64; 2], bool)>::new(); stride * stride];
        // A tree can sit up to sqrt(2) * 3.8 m from a random grove centre.
        // Leave the entire new plateau free of extra deposits and groves.
        let clearing = if self.valleys {
            36.
        } else if large && self.plateau_radius == 26. {
            32.
        } else {
            17.
        };
        let mut count = 0;
        let area = if self.valleys { 4600. } else { 1000. };
        let target = (self.width * self.width / area) as usize;
        // Woods grow together in revision 7, so more candidates are refused.
        let mut wood = 0;
        for _ in 0..target * if self.vivid { 40 } else { 10 } {
            if count == target {
                break;
            }
            let [x, z] = [rng.draw(), rng.draw()].map(|u| (u - 0.5) * (self.width - 10.));
            let [i, j] = [x, z].map(|v| ((v + self.width / 2.) / spacing) as usize + 1);
            let cell = j * stride + i;
            let woodland = self.vivid && self.woodland(x, z);
            if self
                .starts
                .iter()
                .any(|[a, b]| (x - a).hypot(z - b) < clearing)
                || [cell - stride, cell, cell + stride].into_iter().any(|c| {
                    cells[c - 1..=c + 1].iter().flatten().any(|([a, b], tree)| {
                        let spacing = if woodland && *tree { 11.5 } else { spacing };
                        (x - a).abs() < spacing
                            && (z - b).abs() < spacing
                            && (x - a).hypot(z - b) < spacing
                    })
                })
            {
                continue;
            }
            let Some(h) = self.height(x, z) else { continue };
            if h < 0.6
                || (self.vivid && (self.quarter(x, z, 0.) || !self.surface([x, z], 4.5, false)))
                || RING.iter().any(|[a, b]| {
                    !self
                        .height(x + 2.6 * a, z + 2.6 * b)
                        .is_some_and(|v| v > 0.3 && (h - v).abs() < 2.)
                })
            {
                continue;
            }
            let kind = if self.vivid {
                // Two thirds of the sites form connected woods with clearings.
                if wood * 3 < (count + 1) * 2 {
                    if !woodland {
                        continue;
                    }
                    wood += 1;
                    Tree
                } else {
                    if woodland {
                        continue;
                    }
                    [Stone, Iron, Gold][(count - wood) % 3]
                }
            } else if self.valleys {
                // A broad forest belt follows the seed. Ore is biased towards
                // rock outcrops, with scattered deposits on lowland maps.
                let band = super::noise(self.seed ^ 0x464f5245, x / 94., z / 94.);
                if count % 2 == 0 {
                    if band < 0.12 {
                        continue;
                    }
                    Tree
                } else {
                    if band > 0.1 || (h < 6. && rng.draw() < 0.45) {
                        continue;
                    }
                    [Stone, Iron, Gold][(count / 2) % 3]
                }
            } else {
                [Stone, Iron, Gold, Tree][count % 4]
            };
            cells[cell].push(([x, z], matches!(kind, Tree)));
            count += 1;
            rows.extend([kind as u32 as f64, x, z]);
            if matches!(kind, Tree) {
                let mut grove = vec![[x, z]];
                let (limit, radius, attempts) = if self.valleys {
                    (26, 7., 126)
                } else {
                    (9, 3.8, 64)
                };
                for _ in 0..attempts {
                    if grove.len() == limit {
                        break;
                    }
                    let dx = 2. * radius * (trees.draw() - 0.5);
                    let dz = 2. * radius * (trees.draw() - 0.5);
                    if dx * dx + dz * dz > radius * radius {
                        continue;
                    }
                    let (px, pz) = (x + dx, z + dz);
                    if grove.iter().all(|[a, b]| (px - a).hypot(pz - b) > 1.9)
                        && RING
                            .iter()
                            .all(|[a, b]| self.height(px + a, pz + b).is_some_and(|h| h > 0.3))
                        && !self.cliff(px, pz)
                    {
                        grove.push([px, pz]);
                        rows.extend([Tree as u32 as f64, px, pz]);
                    }
                }
            }
        }
        for (seat, &[x, z]) in self.starts.iter().enumerate() {
            let (dx, dz) = if large {
                match (rotation + seat as u32) % 4 {
                    0 => (0., 4.),
                    1 => (-4., 0.),
                    2 => (0., -4.),
                    _ => (4., 0.),
                }
            } else {
                (-10.3, 0.)
            };
            rows.extend([Deer as u32 as f64, x + dx, z + dz])
        }
        if self.vivid {
            self.herds(&mut rows);
        }
        if !matches!(self.kind, Landscape::Highlands | Landscape::Plains) {
            let mut shoals: Vec<[f64; 2]> = vec![];
            for &origin in &self.starts {
                if let Some([x, z]) = self.shoal(origin, &shoals) {
                    rows.extend([Fish as u32 as f64, x, z]);
                    shoals.push([x, z]);
                }
            }
        }
        rows
    }

    /// Open ground for a second neighbourhood, from every town towards the
    /// centre of the map.
    pub(super) fn quarter(&self, x: f64, z: f64, reach: f64) -> bool {
        self.quarter_distance(x, z) < 30. + reach
    }

    /// Distance to the nearest axis from a town towards the map centre.
    pub(super) fn quarter_distance(&self, x: f64, z: f64) -> f64 {
        self.starts.iter().fold(f64::INFINITY, |nearest, [a, b]| {
            let length = a.hypot(*b).max(1.);
            let (u, v) = (-a / length, -b / length);
            let (dx, dz) = (x - a, z - b);
            let along = dx * u + dz * v;
            let beyond = along - along.clamp(0., 134.);
            nearest.min(beyond.hypot(dz * u - dx * v))
        })
    }

    /// Large connected woods, denser in the jungle and sparse in the desert.
    fn woodland(&self, x: f64, z: f64) -> bool {
        let wide = super::noise(self.seed ^ 0x464f5245, x / 132., z / 132.);
        let gaps = super::noise(self.seed ^ 0x474c4144, x / 37., z / 37.);
        let level = match self.climate {
            3 => -0.12,
            2 => 0.34,
            _ => 0.1,
        };
        wide + 0.34 * gaps > level
    }

    /// Herds graze in open country, away from the towns. Each animal is an
    /// ordinary huntable deer.
    fn herds(&self, rows: &mut Vec<f64>) {
        let mut rng = Stream(self.seed ^ 0x48455244);
        let area = self.width * self.width / (2048. * 2048.);
        let target = (area * if self.climate == 2 { 13. } else { 20. }) as usize;
        let mut herds: Vec<[f64; 2]> = Vec::new();
        for _ in 0..target * 30 {
            if herds.len() == target {
                break;
            }
            let p = [rng.draw(), rng.draw()].map(|u| (u - 0.5) * (self.width - 60.));
            if self.woodland(p[0], p[1])
                || self
                    .starts
                    .iter()
                    .any(|s| (s[0] - p[0]).hypot(s[1] - p[1]) < 70.)
                || herds
                    .iter()
                    .any(|h| (h[0] - p[0]).hypot(h[1] - p[1]) < 130.)
                || !self.surface(p, 10., false)
                || !self.site(p, 8.)
            {
                continue;
            }
            herds.push(p);
            let mut herd: Vec<[f64; 2]> = Vec::new();
            for _ in 0..40 {
                if herd.len() == 5 {
                    break;
                }
                let at = p.map(|v| v + 15. * (rng.draw() - 0.5));
                // Grazing steps reach 1.2 m to either side.
                if herd
                    .iter()
                    .all(|h| (h[0] - at[0]).abs() > 3.2 || (h[1] - at[1]).abs() > 1.8)
                    && self.surface(at, 2., false)
                {
                    herd.push(at);
                    rows.extend([Kind::Deer as u32 as f64, at[0], at[1]]);
                }
            }
        }
    }

    fn shoal(&self, [x, z]: [f64; 2], others: &[[f64; 2]]) -> Option<[f64; 2]> {
        for step in 1..=self.width as usize {
            for [a, b] in RING {
                let r = step as f64 / a.hypot(b);
                let (px, pz) = (x + r * a, z + r * b);
                let Some(h) = self.height(px, pz) else {
                    continue;
                };
                if h >= 0. {
                    continue;
                }
                if h < -0.5
                    && others.iter().all(|[u, v]| (px - u).hypot(pz - v) > 4.)
                    && RING
                        .iter()
                        .all(|[dx, dz]| self.height(px + dx, pz + dz).is_some_and(|d| d < 0.))
                {
                    return Some([px, pz]);
                }
            }
        }
        None
    }
}
