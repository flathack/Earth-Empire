//! Free destinations. Only the search bins are quantized. Every accepted
//! edge and every simulation step follows a continuous great-circle arc.
use super::*;
use crate::globe::{
    Pose, Vector, dot,
    settlement::offset,
    surface::{Progress, Surface},
};
use std::{
    cmp::Reverse,
    collections::{BTreeMap, BinaryHeap},
    future::poll_fn,
    task::Poll,
};

#[derive(Debug, Clone, Copy, PartialEq, serde::Serialize)]
pub struct Journey {
    target: Address,
    pub up: Vector,
    pub forward: Vector,
    pub remaining: f64,
    pub travelled: f64,
    pub recall: bool,
}
// Yield between arcs, never in the middle of certifying one. A single
// arc adds at most 4097 terrain probes. Count short rejected attempts too.
#[derive(Default)]
struct Budget {
    probes: usize,
    arcs: usize,
}
impl Budget {
    async fn reserve(&mut self) {
        if self.probes >= 16000 || self.arcs >= 512 {
            *self = Self::default();
            let mut first = true;
            poll_fn(|cx| {
                if std::mem::take(&mut first) {
                    cx.waker().wake_by_ref();
                    Poll::Pending
                } else {
                    Poll::Ready(())
                }
            })
            .await;
        }
        self.arcs += 1;
    }
}

struct Field {
    surface: Surface,
    obstacles: Vec<(Vector, f64)>,
    allow_exit: bool,
}
/// Shared land search for match units. Keep the same 35 cm disc as
/// the scout. Stop at a deterministic slice limit on inaccessible islands.
pub(in crate::globe) fn land_route(
    surface: Surface,
    start: Pose,
    end: Pose,
    obstacles: Vec<(Vector, f64)>,
    reach: f64,
) -> Option<(Vector, Vec<Vector>)> {
    let field = Field {
        surface,
        obstacles,
        allow_exit: true,
    };
    let mut plan = std::pin::pin!(field.search(start, end, 24., reach));
    for _ in 0..64 {
        if let Poll::Ready(result) = plan.as_mut().poll(&mut Context::from_waker(Waker::noop())) {
            // The final destination already lives in MoveTo. Pop intermediate
            // waypoints from the back in travel order.
            let mut path = result?.into_iter().map(|p| p.up());
            return Some((path.next()?, path.collect()));
        }
    }
    None
}

fn facing(start: Pose, end: Pose) -> Pose {
    let dir = end.up();
    start.body().pose(start.up(), dir).unwrap_or(start)
}
// Units spawned within a foundation may leave along an outward arc.
pub(in crate::globe) fn building_clear(course: Pose, d: f64, n: Vector, limit: f64) -> bool {
    if dot(n, course.up()) >= limit {
        return d == 0. || dot(n, course.forward()) <= 1e-12;
    }
    arc_clear(course, d, n, limit)
}
fn arc_clear(course: Pose, d: f64, n: Vector, limit: f64) -> bool {
    let (s, c) = libm::sincos(d / course.body().radius());
    let a = dot(n, course.up());
    let b = dot(n, course.forward());
    let end = a * c + b * s;
    let peak = if b > 0. && b * c - a * s < 0. {
        (a * a + b * b).sqrt()
    } else {
        a.max(end)
    };
    peak < limit
}
impl Field {
    // Closest point on a short great-circle arc maximizes the dot
    // product with the obstacle centre, including both endpoints.
    fn open(&self, course: Pose, d: f64) -> bool {
        self.check(course, d, &mut 0)
    }
    fn check(&self, course: Pose, d: f64, probes: &mut usize) -> bool {
        let r = course.body().radius();
        if !self.obstacles.iter().all(|&(n, limit)| {
            if self.allow_exit {
                building_clear(course, d, n, limit)
            } else {
                arc_clear(course, d, n, limit)
            }
        }) {
            return false;
        }
        // A failing sample can reject an arc early. Passing these
        // samples never replaces continuous clearance verification.
        let margin = crate::globe::surface::relief_bound() * PERSON * r.min(2048.) / r;
        let mut dry = |f: f64| {
            *probes += 1;
            self.surface
                .height(course.advance(d * f).unwrap().up())
                .unwrap()
                > margin
        };
        if !dry(1.) || d > 4. && ![0.5, 0.25, 0.75].into_iter().all(dry) {
            return false;
        }
        self.surface
            .walk_counted(course, d, PERSON, probes)
            .is_some_and(|t| t.progress == Progress::Complete)
    }
    // A circle of radius d on the sphere has circumference <= TAU*d.
    // Every point lies within half a sample spacing of a probe. Only
    // reject when the relief bound proves the entire ring submerged.
    fn water_ring(&self, end: Pose, distance: f64, probes: &mut usize) -> bool {
        const N: u32 = 1024;
        let r = end.body().radius();
        let slope = crate::globe::surface::relief_bound() * r.min(2048.) / r;
        [18., 36., 72., 144., 288.].into_iter().any(|d| {
            if d >= distance {
                return false;
            }
            let margin = slope * TAU * d / (2. * f64::from(N)) + 1e-8;
            (0..N).all(|i| {
                *probes += 1;
                let ray = end.turn(TAU * f64::from(i) / f64::from(N)).unwrap();
                self.surface
                    .height(ray.advance(d).unwrap().up())
                    .is_some_and(|h| h < -margin)
            })
        })
    }

    async fn route(&self, start: Pose, end: Pose) -> Option<Vec<Pose>> {
        self.search(start, end, 64., 0.).await
    }

    async fn search(
        &self,
        start: Pose,
        end: Pose,
        divisions: f64,
        reach: f64,
    ) -> Option<Vec<Pose>> {
        let mut budget = Budget::default();
        let r = start.body().radius();
        if reach == 0. && !self.open(end, 0.) || !self.open(start, 0.) {
            return None;
        }
        let mut nodes = vec![(start, 0., 0usize)];
        let mut frontier = BinaryHeap::from([Reverse((0u64, 0usize))]);
        let mut seen = BTreeMap::new();
        // Bound server work even on disconnected islands. The heuristic
        // favours progress over finding the mathematically shortest path.
        for _ in 0..4096 {
            let Reverse((_, i)) = frontier.pop()?;
            let (at, cost, _) = nodes[i];
            let course = facing(at, end);
            let d = at.distance(end)?;
            budget.reserve().await;
            let travel = (d - reach).max(0.);
            if self.check(course, travel, &mut budget.probes) {
                let mut out = vec![if reach > 0. {
                    course.advance(travel)?
                } else {
                    end
                }];
                let mut j = i;
                while j != 0 {
                    out.push(nodes[j].0);
                    j = nodes[j].2;
                }
                return Some(out);
            }
            if i == 0 && self.water_ring(end, d, &mut budget.probes) {
                return None;
            }
            let mut stride = (r / divisions).clamp(4., 128.).min(d.max(1.));
            // Resolve narrow gaps around structures at walking scale.
            if self
                .obstacles
                .iter()
                .any(|&(n, _)| dot(n, at.up()) > libm::cos(10. / r))
            {
                stride = 0.8;
            }
            for k in 0..12 {
                let ray = course.turn(TAU * f64::from(k) / 12.)?;
                let mut step = stride;
                while step >= 0.65 {
                    let next = ray.advance(step)?;
                    let key = next.up().map(|x| (x * r / (step * 0.49)).round() as i32);
                    let bin = (key, (step * 100.) as u32);
                    let g = cost + step;
                    if seen.get(&bin).is_some_and(|&old| old <= g + 0.1) {
                        break;
                    }
                    budget.reserve().await;
                    if self.check(ray, step, &mut budget.probes) {
                        seen.insert(bin, g);
                        let score = g + next.distance(end)? * 1.35;
                        frontier.push(Reverse(((score * 1000.) as u64, nodes.len())));
                        nodes.push((next, g, i));
                        break;
                    }
                    step *= 0.5;
                }
            }
        }
        None
    }
}
impl Logging {
    pub(super) fn route_clear(&self, slot: usize, n: Vector) -> bool {
        let Some(j) = self.actor(slot).journey else {
            return true;
        };
        let body = self.district.centre.body();
        let limit = libm::cos(2. * PERSON / body.radius());
        if dot(n, j.up) >= limit {
            return false;
        }
        let mut start = body.pose(j.up, j.forward).unwrap();
        for &end in self.routes[slot - 2].iter().rev() {
            if !arc_clear(facing(start, end), start.distance(end).unwrap(), n, limit) {
                return false;
            }
            start = end;
        }
        true
    }

    fn field(&self) -> Field {
        let centre = self.district.centre;
        let r = centre.body().radius();
        let mut obstacles: Vec<_> = self
            .blockers(self.district.half, 1.)
            .into_iter()
            .map(|[x, z, size]| (offset(centre, x, z).up(), libm::cos((size + PERSON) / r)))
            .collect();
        // Remote positions lie outside the local obstacle window. Reserve
        // their exact spherical positions and the ends of earlier routes.
        let limit = libm::cos(2. * PERSON / r);
        for &id in &self.priority {
            if id == self.slot {
                continue;
            }
            let j = self.actor(id).journey.unwrap();
            obstacles.push((j.up, limit));
            obstacles.push((j.target.up(), limit));
        }
        Field {
            surface: self.district.surface,
            obstacles,
            allow_exit: false,
        }
    }
    fn here(&self) -> Pose {
        let b = self.district.centre.body();
        if let Some(j) = self.state.journey {
            b.pose(j.up, j.forward).unwrap()
        } else {
            self.district.position(self.state.at).unwrap()
        }
    }
    pub fn travel(&mut self, body: Body, goal: Option<Vector>) -> bool {
        super::finish(self.travel_sliced(body, 2, goal))
    }
    pub(super) async fn travel_sliced(
        &mut self,
        body: Body,
        worker: u32,
        goal: Option<Vector>,
    ) -> bool {
        let mut candidate = self.clone();
        if !candidate.select_scout(worker) {
            return false;
        }
        let changed = candidate.state.journey.is_some();
        let id = worker as usize;
        if !candidate.plan_trip(body, goal).await {
            return false;
        }
        candidate.release_scout();
        candidate.priority.retain(|&s| s != id);
        candidate.priority.push(id);
        // Changing priority can put the new last traveller inside a
        // previously lower-priority path. Re-certify before publishing.
        if changed && candidate.priority.len() > 1 && !candidate.replan_all().await {
            return false;
        }
        *self = candidate;
        true
    }
    pub(super) async fn replan_all(&mut self) -> bool {
        for i in 0..self.priority.len() {
            let slot = self.priority[i];
            if slot != 2 {
                self.swap_hand(slot)
            }
            let ok = self.replan().await;
            if slot != 2 {
                self.swap_hand(slot)
            }
            if !ok {
                return false;
            }
        }
        true
    }
    async fn plan_trip(&mut self, body: Body, goal: Option<Vector>) -> bool {
        if self.district.centre.body() != body
            || self.march.is_some()
            || self.state.load != 0
            || (self.state.phase != Phase::Idle && self.state.journey.is_none())
        {
            return false;
        }
        let start = self.here();
        let field = self.field();
        let end = if let Some(n) = goal {
            if !n.iter().all(|x| x.is_finite()) || (dot(n, n) - 1.).abs() > 1e-6 {
                return false;
            }
            let Some(p) = body
                .pose(n, [0., 1., 0.])
                .or_else(|| body.pose(n, [1., 0., 0.]))
            else {
                return false;
            };
            p
        } else {
            if self.state.journey.is_none() {
                return false;
            }
            // A colleague can now be standing on the original spawn.
            // Try the other camp positions in deterministic order.
            let Some(home) = self.district.fixed[self.slot..6]
                .iter()
                .chain(&self.district.fixed[2..self.slot])
                .map(|&(p, _, _)| self.district.position(p).unwrap())
                .find(|&p| field.open(p, 0.))
            else {
                return false;
            };
            home
        };
        let Some(route) = field.route(start, end).await else {
            return false;
        };
        let travelled = self.state.journey.map_or(0., |j| j.travelled);
        self.state.journey = Some(Journey {
            target: end.into(),
            up: start.up(),
            forward: start.forward(),
            remaining: length(start, &route),
            travelled,
            recall: goal.is_none(),
        });
        self.state.phase = if goal.is_none() {
            Phase::Recalling
        } else {
            Phase::Travelling
        };
        self.state.patrol = None;
        self.state.source = None;
        self.routes[self.slot - 2] = route;
        true
    }
    pub(super) async fn replan(&mut self) -> bool {
        let start = self.here();
        let field = self.field();
        if self.state.phase == Phase::Stationed {
            return field.open(start, 0.);
        }
        let Some(route) = field
            .route(start, *self.routes[self.slot - 2].first().unwrap())
            .await
        else {
            return false;
        };
        self.state.journey.as_mut().unwrap().remaining = length(start, &route);
        self.routes[self.slot - 2] = route;
        true
    }
    pub(super) fn travel_tick(&mut self) {
        let start = self.here();
        let end = *self.routes[self.slot - 2].last().unwrap();
        let speed = land_citizen_speed(false, 0, 0).min(f64::from(vision_radius(false, false, 0)));
        let next = start.approach(end, speed).unwrap();
        for &id in &self.priority {
            if id == self.slot {
                break;
            }
            if !self.route_clear(id, next.up()) {
                return;
            }
        }
        let moved = start.distance(next).unwrap();
        let j = self.state.journey.as_mut().unwrap();
        j.travelled += moved;
        j.remaining = (j.remaining - moved).max(0.);
        j.up = next.up();
        j.forward = next.forward();
        self.state.location = next.into();
        self.state.at = self
            .state
            .location
            .local(self.district.centre)
            .unwrap_or([0., std::f64::consts::PI * next.body().radius()]);
        if next.up() == end.up() || next.distance(end).unwrap() < 1e-8 {
            self.routes[self.slot - 2].pop();
        }
        if self.routes[self.slot - 2].is_empty() {
            j.remaining = 0.;
            if j.recall {
                self.state.journey = None;
                self.state.phase = Phase::Idle;
            } else {
                self.state.phase = Phase::Stationed;
            }
        }
    }
}
fn length(mut p: Pose, route: &[Pose]) -> f64 {
    route
        .iter()
        .rev()
        .map(|&next| {
            let d = p.distance(next).unwrap();
            p = next;
            d
        })
        .sum()
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn separated_island_rejects_repeated_orders_without_moving() {
        let b = Body::new(1, 384.).unwrap();
        let mut game = Logging::new(District::new(b, 2, 7).unwrap());
        let target = game
            .district
            .centre
            .turn(24. * TAU / 36.)
            .unwrap()
            .advance(948.)
            .unwrap();
        let field = game.field();
        assert!(field.open(target, 0.));
        assert!(field.water_ring(target, game.here().distance(target).unwrap(), &mut 0));
        let before = game.worker().clone();
        for _ in 0..8 {
            let mut job = Planning::travel(game, b, Some(target.up()));
            let Poll::Ready((next, Err(Failure::Access))) = job.advance() else {
                panic!("expected early island rejection")
            };
            assert_eq!(next.worker(), &before);
            game = next;
        }
    }

    #[test]
    fn sliced_coast_and_recall_match_every_synchronous_step() {
        let b = Body::new(1, 384.).unwrap();
        let mut direct = Logging::new(District::new(b, 2, 7).unwrap());
        let mut sliced = direct.clone();
        let target = direct.district.centre.advance(275.).unwrap().up();
        for (destination, steps) in [(Some(target), 984), (None, 952)] {
            assert!(direct.travel(b, destination));
            let mut job = Planning::travel(sliced, b, destination);
            let mut slices = 0;
            loop {
                slices += 1;
                if let Poll::Ready((game, status)) = job.advance() {
                    assert!(status.is_ok());
                    sliced = game;
                    break;
                }
                assert!(slices < 200);
            }
            assert!(slices > 1);
            assert_eq!(sliced.worker(), direct.worker());
            for _ in 0..steps {
                direct.tick();
                sliced.tick();
                assert_eq!(sliced.worker(), direct.worker());
            }
            assert_eq!(
                sliced.worker().phase,
                if destination.is_some() {
                    Phase::Stationed
                } else {
                    Phase::Idle
                }
            );
        }
    }

    #[test]
    fn coast_detour() {
        let b = Body::new(1, 384.).unwrap();
        let g = Logging::new(District::new(b, 2, 7).unwrap());
        let field = g.field();
        let start = g.district.centre.advance(25.).unwrap();
        let end = start.advance(250.).unwrap();
        assert_eq!(
            field
                .surface
                .walk_disc(start, 250., PERSON)
                .unwrap()
                .progress,
            Progress::Coast
        );
        let route = finish(field.route(start, end)).unwrap();
        assert!(length(start, &route) > 250.);
        let mut p = start;
        for next in route.into_iter().rev() {
            assert!(field.open(facing(p, next), p.distance(next).unwrap()));
            p = next;
        }
        assert_eq!(p, end);
    }
    #[test]
    fn foundation_reroutes_a_moving_worker() {
        let b = Body::new(1, 384.).unwrap();
        let mut g = Logging::new(District::new(b, 2, 7).unwrap());
        let c = g.district.centre;
        let plot = Plot {
            at: [0., 26.],
            yaw: 0.,
            airfield: false,
        };
        assert!(g.travel(b, Some(c.advance(42.).unwrap().up())));
        for _ in 0..10 {
            g.tick()
        }
        let saved = g.routes.clone();
        let blocked = Plot {
            at: [0., 26.],
            ..plot
        };
        g.place(b, blocked).unwrap();
        assert_ne!(saved, g.routes);
        for _ in 0..400 {
            g.tick();
            assert!(!plot.hits(g.state.at, PERSON, true));
            if g.state.phase == Phase::Stationed {
                break;
            }
        }
        assert_eq!(g.state.phase, Phase::Stationed);
    }
    #[test]
    fn expedition() {
        let b = Body::new(0, 2048.).unwrap();
        let mut g = Logging::new(District::new(b, 42, 0).unwrap());
        let c = g.district.centre;
        let goal = c.advance(550.).unwrap();
        assert!(!g.travel(b, Some([0.; 3])));
        assert!(!g.travel(b, Some([f64::NAN; 3])));
        assert!(!g.travel(Body::new(1, 2048.).unwrap(), Some(goal.up())));
        assert!(g.travel(b, Some(goal.up())));
        assert!(!g.start(b, 11));
        for i in 0..4000 {
            if i == 200 {
                assert!(g.travel(b, Some(offset(c, 100., 580.).up())));
            }
            let old = g.state.location;
            g.tick();

            assert!(old.distance(g.state.location).unwrap() < 0.360001);
            if g.state.phase == Phase::Stationed {
                break;
            }
        }
        assert_eq!(g.state.phase, Phase::Stationed);
        assert!(g.state.journey.unwrap().travelled > 500.);
        let held = g.state.clone();
        g.tick();
        assert_eq!(held, g.state);
        assert!(g.travel(b, None));
        for _ in 0..4000 {
            g.tick();
            if g.state.phase == Phase::Idle {
                break;
            }
        }
        assert_eq!(g.state.phase, Phase::Idle);
        assert!(g.start(b, 11));
    }
}
