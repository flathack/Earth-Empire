//! Rank continuous AI building sites. The host checks terrain, line of sight
//! and collision with the same placement rules used by player commands.
use super::scouting::DIRECTIONS;
use crate::placement::{site_allowed, site_overlaps};
use crate::workforce::{coastal_barracks, mining_offset, mining_score};
use serde::Deserialize;

type Point = [f64; 2];

pub(super) fn distance(a: Point, b: Point) -> f64 {
    // Match the two-argument host Math.hypot at inclusive thresholds.
    // The unscaled distance can fall one ULP below the mine boundary.
    let x = (a[0] - b[0]).abs();
    let z = (a[1] - b[1]).abs();
    let scale = x.max(z);
    if scale == 0. {
        return 0.;
    }
    let ratio = x.min(z) / scale;
    scale * (1. + ratio * ratio).sqrt()
}

fn ring(i: usize, depot: bool) -> Point {
    [mining_offset(i, 0, depot), mining_offset(i, 1, depot)]
}

#[derive(Deserialize)]
struct Obstacle {
    at: Point,
    kind: String,
    neutral: bool,
    own: bool,
}

impl Obstacle {
    fn clearance(&self) -> f64 {
        match self.kind.as_str() {
            "town" | "capital" | "settlement" => 5.25,
            "barracks" | "archery" | "stable" | "siege" | "university" => 4.25,
            _ if self.neutral => 3.05,
            _ => 2.35,
        }
    }
}

#[derive(Deserialize, Default)]
pub struct Camp {
    #[serde(default)]
    tick: u32,
    town: Point,
    generated: bool,
    river: bool,
    obstacles: Vec<Obstacle>,
    reserved: Option<Point>,
    dock: Option<Point>,
    radius: f64,
    depot_radius: f64,
}

impl Camp {
    pub fn sites(&self) -> Vec<Point> {
        const OPENING: [Point; 6] = [
            [0., -8.],
            [-6., -7.],
            [6., -7.],
            [-12., 0.],
            [12., 0.],
            [0., 13.],
        ];
        let coastal = |p| {
            self.dock
                .is_some_and(|dock| coastal_barracks(distance(p, dock), distance(p, self.town)))
        };
        let inland = self.dock.is_some()
            && self
                .obstacles
                .iter()
                .any(|e| e.own && e.kind == "barracks" && coastal(e.at));
        let side = if self.town[1] < 0. { -1. } else { 1. };
        // Large town centres need a wider inner ring for a barracks.
        // Search the extra bearings for smaller workshops too.
        let hall = super::barracks_radius();
        let large = self.generated && (self.radius == hall || self.depot_radius == hall);
        let radii: &[f64] = if !self.generated {
            &[]
        } else if self.depot_radius == hall && self.radius == hall {
            &[12.5, 14.5, 16.]
        } else if self.depot_radius == hall {
            &[9., 12., 14.5, 16.]
        } else if large {
            &[12., 14.5, 16.]
        } else {
            &[9.]
        };
        // A foundation can fit between a grove and a steep slope over
        // only a few degrees. Subdivide the old 16 bearings for large sites.
        let bearings = if large { 64 } else { DIRECTIONS.len() };
        let primary = OPENING.len() + radii.len() * bearings;
        let extra = if self.reserved.is_some() || self.dock.is_some() {
            32
        } else {
            0
        };
        let mut sites = Vec::new();
        let mut fallback = Vec::new();
        let rings = radii.iter().flat_map(|&radius| {
            (0..bearings).map(move |i| {
                let direction = if large {
                    let angle = std::f64::consts::TAU * i as f64 / bearings as f64;
                    [angle.cos(), angle.sin()]
                } else {
                    DIRECTIONS[i]
                };
                direction.map(|d| radius * d)
            })
        });
        let candidates = OPENING
            .into_iter()
            .chain(rings)
            .chain((0..extra).map(|i| ring(i, false)));
        for (i, [dx, dz]) in candidates.enumerate() {
            let p = [self.town[0] + side * dx, self.town[1] + side * dz];
            if large && site_overlaps(dx, dz, self.radius, self.depot_radius, false) {
                continue;
            }
            if i >= primary && self.reserved.is_none() && !inland && !coastal(p) {
                continue;
            }
            if !self.generated && !site_allowed(p[0], p[1], self.river) {
                continue;
            }
            if self
                .obstacles
                .iter()
                .any(|e| distance(e.at, p) < e.clearance())
            {
                continue;
            }
            // Keep every fallback until the host has checked visible land.
            if self.reserved.is_some_and(|r| {
                site_overlaps(
                    p[0] - r[0],
                    p[1] - r[1],
                    self.radius,
                    self.depot_radius,
                    false,
                )
            }) {
                fallback.push(p);
            } else {
                sites.push(p);
            }
        }
        // An unseen resource can block a visible centre. Vary the search
        // without exposing hidden contacts to the planner. Keep reserved
        // depot sites last, even across a retry.
        if large {
            for group in [&mut sites, &mut fallback] {
                if !group.is_empty() {
                    let offset = (self.tick as usize / 60 * 17) % group.len();
                    group.rotate_left(offset);
                }
            }
        }
        sites.extend(fallback);
        sites
    }
}

#[derive(Deserialize)]
struct Mine {
    id: u32,
    at: Point,
    remaining: f64,
    // Preserve the host's exact bearing arithmetic on non-island maps.
    bearings: Vec<Point>,
}

#[derive(Deserialize)]
struct Miner {
    id: u32,
    target: u32,
    available: bool,
}

#[derive(Deserialize, Default)]
pub struct Mining {
    #[serde(default)]
    tick: u32,
    town: Point,
    depots: usize,
    islands: bool,
    river: bool,
    planning: bool,
    refits: bool,
    mines: Vec<Mine>,
    workers: Vec<Miner>,
    enemies: Vec<Point>,
    docks: Vec<Point>,
    dock_radius: f64,
    depot_radius: f64,
}

impl Mining {
    fn threatened(&self, p: Point) -> bool {
        self.enemies.iter().any(|&e| distance(e, p) < 12.)
    }

    fn harbour(&self, p: Point) -> f64 {
        self.docks
            .iter()
            .map(|&d| distance(d, p))
            .fold(f64::INFINITY, f64::min)
    }

    /// Mine order dominates the score. Only rank alternatives within a mine.
    pub fn sites(&self) -> Vec<(usize, Option<u32>, Point)> {
        let mut sites = Vec::new();
        if self.depots >= 2 {
            return sites;
        }
        for (index, m) in self.mines.iter().enumerate() {
            if m.remaining < 100.
                || distance(self.town, m.at) < 8.
                || (self.river && self.town[1] * m.at[1] <= 0.)
                || self.threatened(m.at)
            {
                continue;
            }
            let miner = self
                .workers
                .iter()
                .find(|w| w.target == m.id && (self.planning || w.available))
                .map(|w| w.id);
            // During ferry construction all miners may have switched to timber.
            if miner.is_none() && !(self.planning && self.refits) {
                continue;
            }
            let large = self.depot_radius == super::barracks_radius();
            if !large && !self.islands {
                sites.extend(m.bearings.iter().map(|&p| (index, miner, p)));
                continue;
            }
            let near = self.harbour(m.at);
            let mut candidates = Vec::new();
            // Large depots keep the 1.25 m gap from their footprint to
            // the mine centre. Inland as well as on islands, try the whole
            // ring so terrain behind the mine cannot stall construction.
            let directions = if large { 64 } else { 32 };
            for i in 0..directions {
                let [dx, dz] = if large {
                    let angle = std::f64::consts::TAU * i as f64 / directions as f64;
                    let r = self.depot_radius + 1.25;
                    [r * angle.cos(), r * angle.sin()]
                } else {
                    ring(i, true)
                };
                let p = [m.at[0] + dx, m.at[1] + dz];
                if large
                    && site_overlaps(
                        p[0] - self.town[0],
                        p[1] - self.town[1],
                        self.depot_radius,
                        self.depot_radius,
                        false,
                    )
                {
                    continue;
                }
                if self.threatened(p) {
                    continue;
                }
                let gap = self.harbour(p) - self.depot_radius - self.dock_radius;
                let score = mining_score(gap, near, distance(self.town, p));
                if score >= 0. {
                    candidates.push((score, p))
                }
            }
            candidates.sort_by(|a, b| b.0.total_cmp(&a.0));
            // Only the centre must be seen. Move past possible hidden
            // footprint blockers on later attempts without querying fog.
            if large && !candidates.is_empty() {
                let offset = self.tick as usize / 60 % candidates.len();
                candidates.rotate_left(offset);
            }
            sites.extend(candidates.into_iter().map(|(_, p)| (index, miner, p)));
        }
        sites
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn diagonal_mine_on_the_eight_metre_boundary() {
        let town = [-9.863, 15.707];
        let mine = [-15.51985424949238, 21.36385424949238];
        assert_eq!(distance(town, mine), 8.);
        assert_eq!(distance(town, town), 0.);
    }

    #[test]
    fn continental_camp_rings_stay_in_sight_and_clear_the_town() {
        let mut camp = Camp {
            town: [234.75, -342.125],
            generated: true,
            radius: crate::terrain::barracks_radius(),
            depot_radius: 3.,
            ..Default::default()
        };
        let candidates = camp.sites();
        let radii: Vec<_> = candidates.iter().map(|&p| distance(p, camp.town)).collect();
        assert!(radii.iter().all(|d| (9.25..=17.).contains(d)));
        for ring in [12., 14.5, 16.] {
            assert!(radii.iter().filter(|d| (**d - ring).abs() < 1e-8).count() >= 64);
        }
        camp.radius = 2.;
        let old = camp.sites();
        assert_eq!(old[0], [234.75, -334.125]);
        assert_eq!(old.len(), 22);
    }

    #[test]
    fn large_town_leaves_room_for_barracks_and_stables() {
        let hall = super::super::barracks_radius();
        let mut camp = Camp {
            town: [-122.25, 201.125],
            generated: true,
            radius: hall,
            depot_radius: hall,
            ..Default::default()
        };
        for radius in [hall, 2.] {
            camp.radius = radius;
            let sites = camp.sites();
            assert!(sites.len() >= 3 * 64);
            for p in sites {
                let d = distance(camp.town, p);
                assert!(d >= hall + radius + 0.25 && d <= 17.);
            }
        }
        camp.radius = hall;
        camp.reserved = Some(camp.sites()[0]);
        assert!(distance(camp.reserved.unwrap(), camp.sites()[0]) >= 12.25);
    }

    #[test]
    fn large_mines_use_a_full_ring_without_losing_harbour_access() {
        let hall = super::super::barracks_radius();
        let mine = [-25.125, -13.625];
        let mut m = Mining {
            town: [-57.25, -13.625],
            depots: 1,
            mines: vec![Mine {
                id: 14,
                at: mine,
                remaining: 200.,
                bearings: vec![],
            }],
            workers: vec![Miner {
                id: 4,
                target: 14,
                available: true,
            }],
            depot_radius: hall,
            dock_radius: 2.,
            ..Default::default()
        };
        for islands in [false, true] {
            m.islands = islands;
            let sites = m.sites();
            assert_eq!(sites.len(), 64);
            for (index, worker, p) in &sites {
                assert_eq!((*index, *worker), (0, Some(4)));
                assert!((distance(mine, *p) - 7.25).abs() < 1e-10);
                assert!(!site_overlaps(
                    p[0] - mine[0],
                    p[1] - mine[1],
                    hall,
                    0.8,
                    false
                ));
            }
            assert!(
                sites
                    .iter()
                    .any(|(_, _, p)| p[0] < mine[0] && p[1] < mine[1])
            );
            m.tick = 60;
            assert_eq!(m.sites()[0], sites[1]);
            m.tick = 0;
        }
        m.docks.push([mine[0] + 7., mine[1]]);
        m.town = [mine[0] - 10., mine[1]];
        let sites = m.sites();
        assert!(!sites.is_empty() && sites.len() < 64);
        for (_, _, p) in sites {
            assert!(m.harbour(p) >= 9.4);
            assert!(distance(m.town, p) >= 12.25);
        }
    }

    #[test]
    fn reservation_defers_but_does_not_remove_free_sites() {
        let mut camp = Camp {
            town: [1.25, 18.75],
            radius: 2.,
            depot_radius: 3.,
            ..Default::default()
        };
        let first = camp.sites()[0];
        assert_eq!(first, [1.25, 10.75]);
        camp.reserved = Some(first);
        let sites = camp.sites();
        assert_eq!(sites[0], [-4.75, 11.75]);
        assert!(sites.contains(&first));
        camp.obstacles.push(Obstacle {
            kind: "town".into(),
            at: first,
            own: true,
            neutral: false,
        });
        assert!(!camp.sites().contains(&first));
    }

    #[test]
    fn mine_boundaries_and_worker_priority() {
        let mut m = Mining {
            town: [0., 8.],
            river: true,
            depots: 1,
            mines: vec![Mine {
                id: 3,
                at: [8., 8.],
                remaining: 100.,
                bearings: vec![[12.25, 8.]],
            }],
            workers: vec![
                Miner {
                    id: 9,
                    target: 3,
                    available: false,
                },
                Miner {
                    id: 5,
                    target: 3,
                    available: true,
                },
            ],
            enemies: vec![[20., 8.]],
            ..Default::default()
        };
        assert_eq!(m.sites(), [(0, Some(5), [12.25, 8.])]);
        m.enemies[0][0] -= 0.01;
        assert!(m.sites().is_empty());
        m.enemies.clear();
        m.mines[0].at[1] = -8.;
        assert!(m.sites().is_empty());
        m.mines[0].at[1] = 8.;
        m.mines[0].remaining = 99.;
        assert!(m.sites().is_empty());
    }

    #[test]
    fn reserve_unstaffed_island_mine_only_during_refit_planning() {
        let mut m = Mining {
            islands: true,
            planning: true,
            depots: 1,
            mines: vec![Mine {
                id: 1,
                at: [10., 0.],
                remaining: 100.,
                bearings: vec![],
            }],
            dock_radius: 2.,
            depot_radius: 3.,
            ..Default::default()
        };
        assert!(m.sites().is_empty());
        m.refits = true;
        assert_eq!(m.sites()[0], (0, None, [14.25, 0.]));
        m.docks.push([15., 0.]);
        assert!(m.sites().iter().all(|(_, _, p)| m.harbour(*p) >= 6.4));
        m.planning = false;
        assert!(m.sites().is_empty());
    }
}
