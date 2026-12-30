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
        let primary = OPENING.len() + if self.generated { DIRECTIONS.len() } else { 0 };
        let extra = if self.reserved.is_some() || self.dock.is_some() {
            32
        } else {
            0
        };
        let mut sites = Vec::new();
        let mut fallback = Vec::new();
        for i in 0..primary + extra {
            let [dx, dz] = if i < OPENING.len() {
                OPENING[i]
            } else if i < primary {
                DIRECTIONS[i - OPENING.len()].map(|d| 9. * d)
            } else {
                ring(i - primary, false)
            };
            let p = [self.town[0] + side * dx, self.town[1] + side * dz];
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
            if !self.islands {
                sites.extend(m.bearings.iter().map(|&p| (index, miner, p)));
                continue;
            }
            let near = self.harbour(m.at);
            let mut candidates = Vec::new();
            for i in 0..32 {
                let [dx, dz] = ring(i, true);
                let p = [m.at[0] + dx, m.at[1] + dz];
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
