//! A permit funds a new search only. Following an existing path and walking
//! directly are free, even when other players exhausted the tick budget.
use super::{Obstacle, Point, segment_clear};
use crate::terrain::Terrain;

#[derive(Clone, Copy, PartialEq, Debug)]
#[repr(u32)]
pub enum Choice {
    Direct,
    Follow,
    Wait,
    Search,
}

pub enum Phase {
    /// A stuck unit needs a local detour even with a clear static route.
    Budget {
        stuck: bool,
    },
    Walk {
        permitted: bool,
    },
}

#[derive(Clone, Copy)]
pub struct Leg {
    pub end: Point,
    pub skip: [usize; 2],
}

pub struct View<'a> {
    pub obstacles: &'a [Obstacle],
    pub river: bool,
    pub terrain: Option<&'a Terrain>,
}

impl View<'_> {
    fn open(&self, start: Point, leg: &Leg) -> bool {
        self.terrain
            .is_none_or(|t| t.segment(start, leg.end, false))
            && segment_clear(start, leg.end, self.obstacles, self.river, leg.skip)
    }

    pub fn choose(&self, start: Point, target: Leg, next: Option<Leg>, phase: Phase) -> Choice {
        let follow = || next.is_some_and(|leg| self.open(start, &leg));
        match phase {
            Phase::Budget { stuck: true } => Choice::Search,
            // Probe the cheap nearby waypoint first while scheduling. Walking
            // instead prefers a clear shortcut to the actual destination.
            Phase::Budget { .. } if follow() => Choice::Follow,
            _ if self.open(start, &target) => Choice::Direct,
            Phase::Walk { .. } if follow() => Choice::Follow,
            Phase::Walk { permitted: false } => Choice::Wait,
            _ => Choice::Search,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn permit_gates_only_new_searches() {
        let view = View {
            obstacles: &[[2., 8., 1.]],
            river: false,
            terrain: None,
        };
        let leg = |x, z| Leg {
            end: [x, z],
            skip: [usize::MAX; 2],
        };
        let choose =
            |next, permitted| view.choose([0., 8.], leg(5., 8.), next, Phase::Walk { permitted });
        assert_eq!(choose(None, false), Choice::Wait);
        assert_eq!(choose(Some(leg(4., 8.)), true), Choice::Search);
        assert_eq!(choose(Some(leg(0., 11.)), false), Choice::Follow);
        let shortcut = |phase| {
            view.choose(
                [0., 8.],
                Leg {
                    end: [2., 8.],
                    skip: [0, usize::MAX],
                },
                Some(leg(0., 11.)),
                phase,
            )
        };
        assert_eq!(shortcut(Phase::Budget { stuck: true }), Choice::Search);
        assert_eq!(shortcut(Phase::Budget { stuck: false }), Choice::Follow);
        assert_eq!(shortcut(Phase::Walk { permitted: false }), Choice::Direct);
    }
}
