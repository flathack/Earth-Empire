//! Replan after repeated blocked steps. Only idle units in the immediate
//! neighbourhood become temporary obstacles, in their original entity order.
use super::{Obstacle, Planner, Point, clear, local_path};
use crate::{host_length, terrain::Terrain};

#[derive(Debug, PartialEq)]
pub enum Action {
    Keep,
    Stop,
    // Preserve the ordinary route unless we found a bypass to the final goal.
    Search {
        path: Option<Vec<Point>>,
        bypass: bool,
    },
}

pub struct Blockage {
    pub start: Point,
    pub target: Point,
    pub waypoint: Option<Point>,
    pub movement: u32,
}

impl Blockage {
    pub fn resolve(
        &self,
        buildings: &[Obstacle],
        idle: &[Obstacle],
        river: bool,
        terrain: Option<&Terrain>,
        planner: &mut Planner,
    ) -> Action {
        let goal = self.waypoint.unwrap_or(self.target);
        let mut occupied = false;
        let mut local = Vec::new();
        for &[x, z, r] in idle {
            let distance = |p: Point| host_length(x - p[0], z - p[1]);
            let from = distance(self.start);
            if from >= 4. {
                continue;
            }
            if from < 1.16 && distance(self.target) < 0.7 {
                return Action::Stop;
            }
            occupied |= distance(goal) < 0.7;
            if local.is_empty() {
                local.extend_from_slice(buildings);
            }
            local.push([x, z, r]);
        }
        if local.is_empty() {
            return Action::Keep;
        }
        let bypass = occupied && self.waypoint.is_some() && self.movement >= 5;
        if !bypass
            && (occupied
                || (terrain.is_none_or(|t| t.segment(self.start, goal, false))
                    && clear(self.start, goal, &local, river)))
        {
            return Action::Keep;
        }
        let end = if bypass { self.target } else { goal };
        let path = if let Some(t) = terrain {
            t.path(self.start, end, false, &local)
        } else if bypass {
            local_path(self.start, end, &local, river)
        } else {
            planner.path(self.start, end, &local, river, [usize::MAX; 2])
        };
        Action::Search { path, bypass }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn run(b: &Blockage, x: f64) -> Action {
        b.resolve(&[], &[[x, 0., 0.35]], false, None, &mut Planner::default())
    }
    #[test]
    fn exact_boundaries_stay_outside() {
        let mut b = Blockage {
            start: [0., 0.],
            target: [8., 0.],
            waypoint: None,
            movement: 5,
        };
        assert_eq!(run(&b, 4.), Action::Keep);
        assert!(matches!(
            run(&b, 3.999),
            Action::Search {
                path: Some(_),
                bypass: false
            }
        ));
        b.target = [1.16, 0.];
        assert_eq!(run(&b, 1.16), Action::Keep);
        assert_eq!(run(&b, 1.159), Action::Stop);
        b.target = [0., 0.];
        assert_eq!(run(&b, 0.7), Action::Keep);
        assert_eq!(run(&b, 0.699), Action::Stop);
    }
    #[test]
    fn bypass_only_after_revision_four() {
        let mut b = Blockage {
            start: [0., 0.],
            target: [8., 0.],
            waypoint: Some([2., 0.]),
            movement: 4,
        };
        assert_eq!(run(&b, 2.), Action::Keep);
        b.movement = 5;
        assert!(matches!(
            run(&b, 2.),
            Action::Search {
                path: Some(_),
                bypass: true
            }
        ));
        b.target = [2., 0.];
        assert_eq!(
            run(&b, 2.),
            Action::Search {
                path: None,
                bypass: true
            }
        );
    }
}
