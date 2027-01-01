//! One citizen in a starter district. Work and deposits happen only on
//! simulation ticks. Patrols leave the dry camp with a transported tangent frame.
use super::{District, Failure, PERSON, Plot, Point};
use crate::{
    globe::{Body, sector::Address},
    harvest::{gather, harvest_base},
    haul::rank_sources,
    navigation::{self, Obstacle, approach::Target, speed::land_citizen_speed},
    vision::vision_radius,
};
use std::{
    f64::consts::TAU,
    pin::Pin,
    task::{Context, Poll, Waker},
};

// This private executor only drives the cooperative route search. Its
// suspension points never depend on IO, wall-clock time or another task.
fn finish<T>(job: impl Future<Output = T>) -> T {
    let mut job = std::pin::pin!(job);
    loop {
        if let Poll::Ready(result) = job.as_mut().poll(&mut Context::from_waker(Waker::noop())) {
            return result;
        }
    }
}

type Outcome = (Logging, Result<(), Failure>);
/// Own the simulation until a complete order can be committed or rolled
/// back. No observer can see a half-placed structure or a partial route.
pub struct Planning(Pin<Box<dyn Future<Output = Outcome> + Send>>);
impl Planning {
    pub fn travel(mut game: Logging, body: Body, goal: Option<crate::globe::Vector>) -> Self {
        Self(Box::pin(async move {
            let accepted = game.travel_sliced(body, goal).await;
            (
                game,
                if accepted {
                    Ok(())
                } else {
                    Err(Failure::Access)
                },
            )
        }))
    }
    pub fn place(mut game: Logging, body: Body, plot: Plot) -> Self {
        Self(Box::pin(async move {
            let status = game.place_sliced(body, plot).await;
            (game, status)
        }))
    }
    /// Run one fixed slice. Poll again next planning tick only if pending.
    pub fn advance(&mut self) -> Poll<Outcome> {
        self.0
            .as_mut()
            .poll(&mut Context::from_waker(Waker::noop()))
    }
}

mod expedition;
mod patrol;
const FIRST: usize = 12;
const TREES: usize = 12;
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize)]
pub enum Phase {
    Idle,
    Travelling,
    Stationed,
    Recalling,
    Departing,
    Exploring,
    Homeward,
    Outbound,
    Cutting,
    Returning,
    Blocked,
}

#[derive(Clone, Debug, serde::Serialize, PartialEq)]
pub struct Worker {
    pub journey: Option<expedition::Journey>,
    pub patrol: Option<patrol::Report>,
    pub tick: u64,
    pub at: Point,
    pub location: Address,
    pub town: Address,
    pub source: Option<Address>,
    pub phase: Phase,
    pub tree: usize,
    pub load: u32,
    pub wood: u32,
    pub stock: [u32; TREES],
}
#[derive(Clone)]
pub struct Logging {
    route: Vec<crate::globe::Pose>,
    march: Option<patrol::March>,
    district: District,
    state: Worker,
    effort: f64,
    path: Vec<Point>,
}
#[cfg(test)]
fn dist(a: Point, b: Point) -> f64 {
    crate::host_length(a[0] - b[0], a[1] - b[1])
}

impl Logging {
    pub fn new(district: District) -> Self {
        let at = district.fixed[2].0;
        let location = district.position(at).unwrap().into();
        let town = district.position(district.fixed[0].0).unwrap().into();
        Self {
            march: None,
            route: vec![],
            district,
            state: Worker {
                tick: 0,
                patrol: None,
                journey: None,
                location,
                town,
                source: None,
                at,
                phase: Phase::Idle,
                tree: 0,
                load: 0,
                wood: 0,
                stock: [500; TREES],
            },
            effort: 0.,
            path: vec![],
        }
    }
    pub fn worker(&self) -> &Worker {
        &self.state
    }
    pub fn plots(&self) -> &[Plot] {
        self.district.plots()
    }
    pub fn place(&mut self, body: Body, p: Plot) -> Result<(), Failure> {
        finish(self.place_sliced(body, p))
    }
    async fn place_sliced(&mut self, body: Body, p: Plot) -> Result<(), Failure> {
        if self.march.is_some() || p.hits(self.state.at, PERSON, true) {
            return Err(Failure::Occupied);
        }
        self.district.place(body, p)?;
        if self.state.journey.is_some() && !self.replan().await {
            self.district.plots.pop();
            return Err(Failure::Access);
        }
        self.path.clear();
        Ok(())
    }
    fn address(&self, p: Point) -> Address {
        self.district.position(p).unwrap().into()
    }
    fn visible(&self, tree: Address) -> bool {
        self.district.fixed[..8]
            .iter()
            .enumerate()
            .any(|(j, &(p, _, mobile))| {
                let observer = if j == 2 {
                    self.state.location
                } else {
                    self.address(p)
                };
                observer.distance(tree).unwrap() <= f64::from(vision_radius(!mobile, j == 0, 0))
            })
    }
    pub fn start(&mut self, body: Body, tree: usize) -> bool {
        if self.state.journey.is_some()
            || self.march.is_some()
            || body != self.district.centre.body()
            || tree >= TREES
            || self.state.stock[tree] == 0
        {
            return false;
        }
        let source = self.address(self.district.fixed[FIRST + tree].0);
        if !self.visible(source) {
            return false;
        }
        self.state.patrol = None;
        self.state.source = Some(source);
        if self.state.tree != tree {
            self.effort = 0.;
        }
        self.state.tree = tree;
        self.state.phase = if crate::harvest::harvest_return(
            1,
            self.state.load,
            self.state.phase == Phase::Returning,
            true,
        ) {
            Phase::Returning
        } else {
            Phase::Outbound
        };
        self.path.clear();
        true
    }
    fn obstacles(&self) -> Vec<Obstacle> {
        self.blockers(self.edge(), self.clearance_scale())
    }
    fn blockers(&self, edge: f64, scale: f64) -> Vec<Obstacle> {
        let mut out: Vec<_> = self
            .district
            .fixed
            .iter()
            // Only the active worker moves. Waiting citizens and guards
            // cannot yield yet, so their body radii must block shortcuts.
            .enumerate()
            .filter(|(index, _)| *index != 2)
            .map(|(_, &([x, z], r, _))| [x, z, r])
            .collect();
        for &p in self.district.plots() {
            out.push([p.at[0], p.at[1], p.radius()]);
            if p.airfield {
                // Each circle covers a 2 x 8 metre section including its corners.
                let strip = crate::placement::Runway::new(4);
                for i in 0..50 {
                    let [x, z] = p.local(-strip.half + 1. + 2. * f64::from(i), strip.center);
                    out.push([x, z, (1. + (strip.width / 2.).powi(2)).sqrt()]);
                }
            }
        }
        // The grove and town are within twelve metres of the centre. Bound
        // the local graph while retaining every obstacle that can touch it.

        for [_, _, r] in &mut out {
            *r = (*r + PERSON) * scale - PERSON;
        }
        out.retain(|[x, z, r]| x.abs().max(z.abs()) <= edge + r + PERSON);
        out
    }
    // The chart contracts transverse distances by sin(theta)/theta.
    // The 32 m graph and all touching obstacles (radius <= 6 m)
    // fit inside a convex cap of radius 56 m, even on a small moon.
    fn clearance_scale(&self) -> f64 {
        let theta = 56. / self.district.centre.body().radius();
        theta / libm::sin(theta)
    }
    fn edge(&self) -> f64 {
        (self.district.half - PERSON * self.clearance_scale()).min(32.)
    }
    fn plan(&self, target: &Target) -> Option<Vec<Point>> {
        let from = self.state.at;
        let obstacles = self.obstacles();
        let nodes = navigation::local_nodes(from, &obstacles, false, self.edge());
        let [x, z] = target.point;
        let bearing = libm::atan2(from[1] - z, from[0] - x);
        let mut cache = navigation::RouteCache::default();
        for i in 0..32 {
            let k = if i % 2 == 0 { i / 2 } else { -(i + 1) / 2 };
            let (s, c) = libm::sincos(bearing + TAU * f64::from(k) / 32.);
            let goal = [x + target.reach * c, z + target.reach * s];
            if !navigation::clear(goal, goal, &obstacles, false) {
                continue;
            }
            if let Some(path) = cache.route(&nodes, goal, &obstacles, false, [usize::MAX; 2]) {
                let mut result = vec![goal];
                result.extend(path.into_iter().map(|j| nodes[j]));
                return Some(result);
            }
        }
        None
    }
    fn next_tree(&mut self) {
        let old = self.district.fixed[FIRST + self.state.tree].0;
        let mut sites: Vec<_> = (0..TREES)
            .filter(|&i| self.state.stock[i] > 0)
            .filter_map(|i| {
                let [x, z] = self.district.fixed[FIRST + i].0;
                (self.state.location.distance(self.address([x, z])).unwrap()
                    <= f64::from(vision_radius(false, false, 0)))
                .then_some([x, z, i as f64])
            })
            .collect();
        let count = rank_sources(old, &mut sites);
        for &[_, _, id] in &sites[..count] {
            let i = id as usize;
            let (point, r, _) = self.district.fixed[FIRST + i];
            if self
                .plan(&Target {
                    point,
                    reach: r + 0.7,
                })
                .is_some()
            {
                self.state.tree = i;
                self.state.source = Some(self.address(point));
                return;
            }
        }
    }
    pub fn tick(&mut self) {
        use Phase::*;
        if matches!(self.state.phase, Idle | Stationed | Blocked) {
            return;
        }
        self.state.tick += 1;
        if self.state.journey.is_some() {
            self.travel_tick();
            return;
        }
        if self.march.is_some() {
            self.patrol_tick();
            return;
        }
        let returning = self.state.phase == Returning;
        let i = self.state.tree;
        let destination = if returning {
            self.state.town
        } else {
            self.state.source.unwrap()
        };
        let r = self.district.fixed[if returning { 0 } else { FIRST + i }].1;
        let point = destination.local(self.district.centre).unwrap();
        let target = Target {
            point,
            reach: r + if returning { 0.4 } else { 0.7 },
        };
        if self.state.location.distance(destination).unwrap() > target.reach + 1e-8 {
            if self.path.is_empty() {
                let Some(path) = self.plan(&target) else {
                    self.state.phase = Blocked;
                    return;
                };
                self.path = path;
            }
            let step = Target {
                point: *self.path.last().unwrap(),
                reach: 0.,
            };
            let (at, pop) = step.advance(self.state.at, land_citizen_speed(false, 0, 0), true);
            if at.iter().any(|v| v.abs() > self.edge())
                || !navigation::clear(self.state.at, at, &self.obstacles(), false)
            {
                self.state.phase = Blocked;
                return;
            }
            self.state.location = self.address(at);
            self.state.at = self.state.location.local(self.district.centre).unwrap();
            if pop {
                self.path.pop();
            }
            return;
        }
        self.path.clear();
        if returning {
            self.state.wood += self.state.load;
            self.state.load = 0;
            self.state.phase = if self.state.stock[i] > 0 {
                Outbound
            } else {
                Idle
            };
        } else {
            let g = gather(
                self.effort,
                self.state.load,
                f64::from(self.state.stock[i]),
                harvest_base(),
                false,
                false,
            );
            self.effort = g.effort;
            self.state.load = g.load;
            self.state.stock[i] = g.stock as u32;
            self.state.phase = if g.returning { Returning } else { Cutting };
            if g.stock == 0. {
                self.next_tree()
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn sector_delivery() {
        for (id, r, seed, seat) in [(0, 2048., 0, 0), (1, 384., 2, 7)] {
            let b = Body::new(id, r).unwrap();
            let mut g = Logging::new(District::new(b, seed, seat).unwrap());
            assert!(g.start(b, 11));
            let source = g.state.source.unwrap();
            let home = g.state.town.sector();
            assert_ne!(home, source.sector());
            let mut crossings = [false; 2];
            for _ in 0..400 {
                let old = g.state.location;
                g.tick();
                let w = &g.state;
                assert_eq!(w.source, Some(source));
                assert_eq!(w.tree, 11);
                assert_eq!(w.stock[11] + w.load + w.wood, 500);
                assert!(old.distance(w.location).unwrap() <= 0.360001);
                assert!(g.district.surface.height(w.location.up()).unwrap() > 0.);
                if id == 1 {
                    assert!(w.location.up()[1] > 0.98)
                }
                for (j, &(p, r, _)) in g.district.fixed.iter().enumerate() {
                    if j != 2 {
                        assert!(w.location.distance(g.address(p)).unwrap() >= r + PERSON - 1e-8)
                    }
                }
                if old.sector() != w.location.sector() {
                    match (w.phase, w.load) {
                        (Phase::Outbound, 0) => crossings[0] = true,
                        (Phase::Returning, 10) => crossings[1] = true,
                        _ => panic!("unexpected crossing {w:?}"),
                    }
                }
                if w.wood > 0 {
                    break;
                }
            }
            assert_eq!(crossings, [true; 2], "{:?}", g.state);
            assert_eq!(g.state.wood, 10);
            assert_eq!(g.state.location.sector(), home);
        }
    }
    #[test]
    fn round_trip_respects_body_sight_load_and_new_foundations() {
        for radius in [384., 2048., 12000.] {
            let body = Body::new(0, radius).unwrap();
            let mut game = Logging::new(District::new(body, 42, 0).unwrap());
            assert!(!game.start(Body::new(1, radius).unwrap(), 0));
            assert!(!game.start(body, 12));
            let save = game.district.fixed[FIRST].0;
            game.district.fixed[FIRST].0 = [25., 25.];
            assert!(!game.start(body, 0));
            game.district.fixed[FIRST].0 = save;
            assert!(game.start(body, 0));
            for step in 0..300 {
                let old = game.state.at;
                game.tick();
                assert!(dist(old, game.state.at) <= 0.360001);
                assert!(navigation::clear(
                    old,
                    game.state.at,
                    &game.obstacles(),
                    false
                ));
                assert_eq!(game.state.wood + game.state.load + game.state.stock[0], 500);
                if step == 5 && radius == 12000. {
                    assert!(!game.path.is_empty());
                    game.place(
                        body,
                        Plot {
                            at: [-17., 0.],
                            yaw: 0.,
                            airfield: false,
                        },
                    )
                    .unwrap();
                    assert!(game.path.is_empty());
                }
                if game.state.wood > 0 {
                    break;
                }
            }
            assert_eq!(game.state.wood, 10);
            assert_eq!(game.state.load, 0);
            assert!(dist(game.state.at, [-6.5, 0.]) <= 6.40001);
        }
    }
    #[test]
    fn far_tree_trip_keeps_waiting_people_clear() {
        let b = Body::new(0, 2048.).unwrap();
        for seat in 0..8 {
            let mut game = Logging::new(District::new(b, 42, seat).unwrap());
            assert!(game.start(b, 11));
            let waiting = game.district.fixed[3..8]
                .iter()
                .map(|&([x, z], r, _)| [x, z, r])
                .collect::<Vec<_>>();
            for _ in 0..400 {
                let old = game.state.at;
                game.tick();
                assert!(navigation::clear(old, game.state.at, &waiting, false));
                if game.state.wood == 10 {
                    break;
                }
            }
            assert_eq!(game.state.wood, 10);
        }
    }
    #[test]
    fn repeat_orders_do_not_unload_early_and_blockage_preserves_goods() {
        let body = Body::new(0, 2048.).unwrap();
        let mut game = Logging::new(District::new(body, 42, 0).unwrap());
        assert!(game.start(body, 11));
        for _ in 0..200 {
            game.tick();
            if game.state.load == 4 {
                break;
            }
        }
        assert_eq!(game.state.load, 4);
        assert!(game.start(body, 11));
        game.tick();
        assert_eq!(game.state.phase, Phase::Cutting);
        for _ in 0..30 {
            game.tick();
            if game.state.phase == Phase::Returning {
                break;
            }
        }
        assert_eq!(game.state.load, 10);
        let town = game.district.fixed[0].0;
        assert!(dist(game.state.at, town) > 6.4);
        game.district.fixed.push((town, 6.1, false));
        game.tick();
        assert_eq!(game.state.phase, Phase::Blocked);
        assert_eq!((game.state.wood, game.state.load), (0, 10));
        game.district.fixed.pop();
        assert!(game.start(body, 11));
        for _ in 0..80 {
            game.tick();
            if game.state.wood > 0 {
                break;
            }
        }
        assert_eq!((game.state.wood, game.state.load), (10, 0));
    }
    #[test]
    fn exhausted_tree_changes_and_keeps_partial_delivery() {
        let b = Body::new(0, 2048.).unwrap();
        let mut g = Logging::new(District::new(b, 42, 0).unwrap());
        g.state.stock[0] = 3;
        assert!(g.start(b, 0));
        for _ in 0..500 {
            g.tick();
            if g.state.wood >= 13 {
                break;
            }
        }
        assert_ne!(g.state.tree, 0);
        assert_eq!(g.state.wood, 13);
        assert!(!g.start(b, 0));
    }
}
