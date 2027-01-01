//! Leave the local navigation graph through a reachable waypoint. Beyond
//! it, transport the frame along a radial geodesic, then retrace the route.
use super::*;
use crate::globe::{Pose, surface::Progress};

const GATE: f64 = 18.;
const MAX: f64 = 100.;
#[derive(Clone, Copy, Debug, PartialEq, serde::Serialize)]
pub struct Report {
    pub target: Address,
    pub heading: [f64; 3],
    pub latitude: f64,
    pub remaining: f64,
    pub stopped: bool,
}
#[derive(Clone)]
pub(super) struct March {
    pose: Pose,
    distance: f64,
    limit: f64,
    obstacles: Vec<Obstacle>,
    gate: Point,
    goal: Point,
    scale: f64,
}

impl March {
    pub(super) fn allows(&self, scout: &Worker, path: &[Point], [x, z]: Point, scale: f64) -> bool {
        let open = |a, b, k| navigation::clear(a, b, &[[x, z, 2. * PERSON * k - PERSON]], false);
        if !open(self.gate, self.goal, self.scale) {
            return false;
        }
        let mut start = scout.at;
        for &end in path.iter().rev() {
            if !open(start, end, scale) {
                return false;
            }
            start = end;
        }
        true
    }
}

impl Logging {
    pub fn patrol(&mut self, body: Body, goal: Point) -> bool {
        self.patrol_for(body, 2, goal)
    }
    pub fn patrol_for(&mut self, body: Body, worker: u32, goal: Point) -> bool {
        if self.state.journey.is_some() || !self.select_scout(worker) {
            return false;
        }
        let accepted = self.begin_patrol(body, goal);
        self.release_scout();
        accepted
    }
    fn begin_patrol(&mut self, body: Body, goal: Point) -> bool {
        if self.state.phase != Phase::Idle
            || self.state.load != 0
            || body != self.district.centre.body()
        {
            return false;
        }
        let limit = libm::hypot(goal[0], goal[1]);
        if !(GATE + 1.0..=MAX).contains(&limit) {
            return false;
        }
        let course = self
            .district
            .centre
            .turn(libm::atan2(goal[0], goal[1]))
            .unwrap();
        let pose = course.advance(GATE).unwrap();
        let target = course.advance(limit).unwrap().into();
        let point = Address::from(pose).local(self.district.centre).unwrap();
        let Some(path) = self.plan(&Target { point, reach: 0. }) else {
            return false;
        };
        // Every obstacle touching this radial segment lies in the same
        // convex cap. Bound tangential contraction through its far edge.
        let theta = (limit + 7.) / body.radius();
        let obstacles = self.blockers(limit, theta / libm::sin(theta));
        if !navigation::clear(point, point, &obstacles, false) {
            return false;
        }
        self.march = Some(March {
            pose,
            distance: GATE,
            limit,
            obstacles,
            gate: point,
            goal,
            scale: theta / libm::sin(theta),
        });
        self.state.patrol = Some(Report {
            target,
            heading: pose.forward(),
            latitude: latitude(self.state.location),
            remaining: limit - GATE,
            stopped: false,
        });
        self.state.phase = Phase::Departing;
        self.state.source = None;
        self.path = path;
        true
    }
    pub(super) fn patrol_tick(&mut self) {
        let speed = land_citizen_speed(false, 0, 0);
        if self.state.phase == Phase::Departing {
            let step = Target {
                point: *self.path.last().unwrap(),
                reach: 0.,
            };
            let (at, pop) = step.advance(self.state.at, speed, true);
            if at.iter().any(|v| v.abs() > self.edge())
                || !navigation::clear(self.state.at, at, &self.obstacles(), false)
            {
                self.march = None;
                self.state.phase = Phase::Idle;
                self.state.patrol.as_mut().unwrap().stopped = true;
                return;
            }
            self.state.at = at;
            self.state.location = self.address(at);
            self.state.patrol.as_mut().unwrap().latitude = latitude(self.state.location);
            if pop {
                self.path.pop();
            }
            if self.path.is_empty() {
                self.state.phase = Phase::Exploring
            }
            return;
        }
        let m = self.march.as_mut().unwrap();
        let report = self.state.patrol.as_mut().unwrap();
        let back = self.state.phase == Phase::Homeward;
        let remaining = if back {
            m.distance - GATE
        } else {
            m.limit - m.distance
        };
        let step = remaining.min(speed);
        // Only scout the next visible step. No remote terrain or obstacle
        // query is returned to the owner. Construction cannot change the
        // proven dry return corridor during a patrol.
        let next = if back {
            Some(m.pose.advance(-step).unwrap())
        } else {
            self.district
                .surface
                .walk_disc(m.pose, step, PERSON)
                .filter(|t| t.progress == Progress::Complete)
                .map(|t| t.pose)
        };
        let next = next.filter(|p| {
            let address = Address::from(*p);
            let at = address.local(self.district.centre).unwrap();
            self.state.location.distance(address).unwrap()
                <= f64::from(vision_radius(false, false, 0))
                && navigation::clear(self.state.at, at, &m.obstacles, false)
        });
        if let Some(pose) = next {
            m.pose = pose;
            m.distance += if back { -step } else { step };
            self.state.location = pose.into();
            self.state.at = self.state.location.local(self.district.centre).unwrap();
            report.latitude = latitude(self.state.location);
            report.heading = pose.forward().map(|x| if back { -x } else { x });
            report.remaining = remaining - step;
        } else {
            report.stopped = true;
        }
        if next.is_none() || remaining <= speed {
            if back || m.distance <= GATE {
                self.state.phase = Phase::Idle;
                self.march = None;
            } else {
                self.state.phase = Phase::Homeward;
                report.remaining = m.distance - GATE;
            }
        }
    }
}
fn latitude(a: Address) -> f64 {
    libm::asin(a.up()[1].clamp(-1., 1.)).to_degrees()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn stop_before_a_new_building_and_return() {
        let b = Body::new(1, 384.).unwrap();
        let mut game = Logging::new(District::new(b, 2, 7).unwrap());
        let plot = super::super::Plot {
            at: [0., 26.],
            yaw: 0.,
            airfield: false,
        };
        game.place(b, plot).unwrap();
        assert!(game.patrol(b, [0., 58.]));
        assert!(game.place(b, plot).is_err());
        let mut far: f64 = 0.;
        for _ in 0..400 {
            game.tick();
            far = far.max(game.state.at[1]);
            assert!(!plot.hits(game.state.at, PERSON, true));
            if game.state.phase == Phase::Idle {
                break;
            }
        }
        assert!(far > 18. && far < 26.);
        assert!(game.state.patrol.unwrap().stopped);
        assert_eq!(game.state.phase, Phase::Idle);
    }
    #[test]
    fn leave_camp_and_return() {
        let b = Body::new(1, 384.).unwrap();
        for (seed, seat, z) in [(2, 7, 58.), (22, 2, -94.), (0, 2, -83.)] {
            let mut g = Logging::new(District::new(b, seed, seat).unwrap());
            assert!(!g.patrol(b, [0., 101.]));
            assert!(!g.patrol(b, [0., f64::NAN]));
            assert!(!g.patrol(Body::new(2, 384.).unwrap(), [0., z]));
            assert!(g.patrol(b, [0., z]));
            assert!(!g.start(b, 11));
            let target = g.state.patrol.unwrap().target;
            let mut reached = false;
            let mut polar = false;
            let mut crossed = false;
            for _ in 0..800 {
                let old = g.state.location;
                g.tick();
                let w = &g.state;
                let report = w.patrol.unwrap();
                assert!(!report.stopped, "{seed} {w:?}");
                assert_eq!(report.target, target);
                assert!(old.distance(w.location).unwrap() < 0.360001);
                reached |= w.location.distance(target).unwrap() < 1e-7;
                polar |= report.latitude.abs() > 89.96;
                crossed |= old.sector()[0] != w.location.sector()[0];
                if w.phase == Phase::Idle {
                    break;
                }
            }
            assert!(reached && if seed == 0 { crossed } else { polar });
            assert_eq!(g.state.phase, Phase::Idle);
            assert!((g.state.at[1].abs() - 18.).abs() < 1e-7);
            assert!(g.start(b, 11));
        }
    }
}
