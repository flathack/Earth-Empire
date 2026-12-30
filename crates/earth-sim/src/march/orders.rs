//! Atomic planning of land moves and patrols. The caller applies the plan
//! only after every member has passed validation, in world entity order.
use super::{directed, formation};
use crate::{bridge::crossing::Crossing, navigation::Point, terrain::Terrain};

#[derive(Clone, Copy, Default)]
pub struct Member {
    pub position: Point,
    pub previous: Option<Point>,
    pub guard: bool,
    pub queued: usize,
    pub shape: Option<directed::Shape>,
}

#[derive(Debug)]
pub struct Order {
    pub point: Point,
    pub facing: Option<f64>,
    pub append: bool,
    pub engage: bool,
    pub patrol_from: Option<Point>,
    pub crossing: Option<Crossing>,
}

#[derive(Debug, PartialEq)]
#[repr(i32)]
pub enum Error {
    Position = -1,
    Invalid = -2,
    Queue = -3,
}

#[derive(Default)]
pub struct Command {
    pub target: Point,
    pub movement: u32,
    pub river: bool,
    pub append: bool,
    pub engage: bool,
    pub patrol: bool,
    pub heading: Option<f64>,
}

impl Command {
    pub fn direction(&self, members: &[Member]) -> Point {
        let mut delta = [0., 0.];
        for member in members {
            let from = if self.append {
                member.previous.unwrap_or(member.position)
            } else {
                member.position
            };
            for i in 0..2 {
                delta[i] += self.target[i] - from[i];
            }
        }
        delta
    }

    pub fn plan(&self, members: &[Member], terrain: Option<&Terrain>) -> Result<Vec<Order>, Error> {
        let heading = self.heading.unwrap_or_else(|| {
            let [x, z] = self.direction(members);
            x.atan2(z)
        });
        self.plan_with(members, terrain, [heading, heading.sin(), heading.cos()])
    }

    // Existing replays require the exact host sine and cosine.
    fn plan_with(
        &self,
        members: &[Member],
        terrain: Option<&Terrain>,
        angles: [f64; 3],
    ) -> Result<Vec<Order>, Error> {
        let count = members.len();
        if !(1..=formation::MAX_GROUP).contains(&count) || (self.patrol && self.movement < 7) {
            return Err(Error::Invalid);
        }
        let legal = |[x, z]: Point| {
            x.is_finite()
                && z.is_finite()
                && match terrain {
                    Some(t) => t.surface([x, z], 0.35, false),
                    None => {
                        x.abs().max(z.abs()) <= 50.
                            && (!self.river || z.abs() >= 4. || x.abs() < 5.)
                    }
                }
        };
        if !legal(self.target) {
            return Err(Error::Position);
        }
        if self
            .heading
            .is_some_and(|h| !h.is_finite() || h.abs() > std::f64::consts::PI)
        {
            return Err(Error::Invalid);
        }
        if self.append
            && members
                .iter()
                .any(|m| m.previous.is_some() && m.queued >= 32)
        {
            return Err(Error::Queue);
        }
        let width = terrain.map_or(100., |t| t.width);
        let mut points = [[0.; 2]; formation::MAX_GROUP];
        let mut slots = [[0.; 3]; formation::MAX_GROUP];
        let arranged = self.heading.is_some() || members.iter().any(|m| m.shape.is_some());
        if arranged {
            let shape = members[0]
                .shape
                .filter(|&s| members.iter().all(|m| m.shape == Some(s)))
                .unwrap_or(directed::Shape::Short);
            if !directed::layout(
                &mut slots[..count],
                self.target,
                shape,
                angles,
                self.river,
                width,
            ) {
                return Err(Error::Invalid);
            }
        } else if count > 1 {
            formation::layout(
                &mut points[..count],
                self.target,
                self.movement != 0,
                self.river,
                width,
            );
        }
        let mut orders = Vec::with_capacity(count);
        for (i, member) in members.iter().enumerate() {
            let append = self.append && member.previous.is_some() && !member.guard;
            let from = if append {
                member.previous.unwrap_or(member.position)
            } else {
                member.position
            };
            let mut point = self.target;
            let mut facing = None;
            if arranged {
                let [x, z, h] = slots[i];
                if legal([x, z]) {
                    point = [x, z];
                    facing = Some(h);
                }
            } else if count > 1 && legal(points[i]) {
                point = points[i];
            }
            let crossing = if self.river {
                Crossing::plan(self.movement, i as u32, count as u32, from[1], point)
            } else {
                None
            };
            orders.push(Order {
                point,
                facing,
                append,
                engage: self.engage || self.patrol,
                patrol_from: self.patrol.then_some(from),
                crossing,
            });
        }
        Ok(orders)
    }
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::RefCell;
    // The host fills the first eight columns. Overwrite only after validation.
    type Row = [f64; 10];
    thread_local! {
        static ROWS:RefCell<Vec<Row>>=const{RefCell::new(Vec::new())};
        static DELTA:RefCell<Point>=const{RefCell::new([0.;2])};
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn march_members(count: usize) -> *mut f64 {
        ROWS.with_borrow_mut(|rows| {
            rows.clear();
            if !(1..=formation::MAX_GROUP).contains(&count) {
                return std::ptr::null_mut();
            }
            rows.resize(count, [0.; 10]);
            rows.as_mut_ptr().cast()
        })
    }

    fn members(rows: &[Row]) -> Vec<Member> {
        rows.iter()
            .map(|&[x, z, moving, u, v, guard, queued, shape, ..]| Member {
                position: [x, z],
                previous: (moving != 0.).then_some([u, v]),
                guard: guard != 0.,
                queued: queued as usize,
                shape: directed::SHAPES.get(shape as i32 as usize).copied(),
            })
            .collect()
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn march_delta(x: f64, z: f64, append: bool) -> *const f64 {
        let command = Command {
            target: [x, z],
            append,
            ..Command::default()
        };
        DELTA.with_borrow_mut(|out| {
            *out = ROWS.with_borrow(|rows| command.direction(&members(rows)));
            out.as_ptr()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn march_orders(
        x: f64,
        z: f64,
        movement: u32,
        river: bool,
        generated: bool,
        append: bool,
        engage: bool,
        patrol: bool,
        explicit: bool,
        heading: f64,
        sine: f64,
        cosine: f64,
    ) -> i32 {
        let cmd = Command {
            target: [x, z],
            movement,
            river,
            append,
            engage,
            patrol,
            heading: explicit.then_some(heading),
        };
        ROWS.with_borrow_mut(|rows| {
            let group = members(rows);
            let plan = |t: Option<&Terrain>| cmd.plan_with(&group, t, [heading, sine, cosine]);
            let result = if generated {
                crate::terrain::wasm::with_land(|t| plan(Some(t))).unwrap_or(Err(Error::Position))
            } else {
                plan(None)
            };
            let orders = match result {
                Ok(v) => v,
                Err(e) => return e as i32,
            };
            for (row, o) in rows.iter_mut().zip(orders) {
                let [u, v] = o.patrol_from.unwrap_or([f64::NAN; 2]);
                let c = o.crossing;
                *row = [
                    o.point[0],
                    o.point[1],
                    o.facing.unwrap_or(f64::NAN),
                    f64::from(o.append),
                    f64::from(o.engage),
                    u,
                    v,
                    c.map_or(f64::NAN, |l| l.lane),
                    c.and_then(|l| l.wide).unwrap_or(f64::NAN),
                    c.and_then(|l| l.exit).unwrap_or(f64::NAN),
                ];
            }
            i32::from(
                movement >= 2
                    && (group.len() > 1 || explicit || group.iter().any(|m| m.shape.is_some())),
            )
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn reject_before_assigning_any_slots() {
        let mut group = [Member::default(); 200];
        group[199].previous = Some([0., -8.]);
        group[199].queued = 32;
        let mut cmd = Command {
            target: [51., 0.],
            append: true,
            heading: Some(4.),
            ..Command::default()
        };
        assert_eq!(cmd.plan(&group, None).unwrap_err(), Error::Position);
        cmd.target = [8., 8.];
        assert_eq!(cmd.plan(&group, None).unwrap_err(), Error::Invalid);
        cmd.heading = None;
        assert_eq!(cmd.plan(&group, None).unwrap_err(), Error::Queue);
        cmd.append = false;
        assert_eq!(cmd.plan(&group, None).unwrap().len(), 200);
    }

    #[test]
    fn guards_restart_but_appended_patrols_depart_from_the_last_waypoint() {
        let mut group = [Member {
            position: [1., 10.],
            previous: Some([2., -12.]),
            ..Member::default()
        }; 2];
        group[1].guard = true;
        let cmd = Command {
            target: [0., 15.],
            append: true,
            patrol: true,
            river: true,
            movement: 8,
            ..Command::default()
        };
        let orders = cmd.plan(&group, None).unwrap();
        assert_eq!(orders[0].patrol_from, group[0].previous);
        assert!(orders[0].append && orders[0].crossing.is_some());
        assert_eq!(orders[1].patrol_from, Some(group[1].position));
        assert!(!orders[1].append && orders[1].crossing.is_none());
        assert!(orders.iter().all(|o| o.engage));
    }
}
