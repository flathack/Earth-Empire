//! Segment clearance and local replanning around stationary units.
//! Fixed-map waypoint generation and replay-compatible path selection.
pub mod approach;
pub mod avoid;
pub mod barriers;
pub mod march;
pub mod speed;
pub type Point = [f64; 2];
/// Centre x, z and footprint radius before adding the walker's body.
pub type Obstacle = [f64; 3];

fn distance(a: Point, b: Point) -> f64 {
    (a[0] - b[0]).hypot(a[1] - b[1])
}

pub(crate) fn clear(a: Point, b: Point, obstacles: &[Obstacle], river: bool) -> bool {
    segment_clear(a, b, obstacles, river, [usize::MAX; 2])
}

// The host resolves the actual destination and its dock by object identity.
// A different building at the same coordinates must still obstruct the route.
fn segment_clear(
    a: Point,
    b: Point,
    obstacles: &[Obstacle],
    river: bool,
    skip: [usize; 2],
) -> bool {
    let dx = b[0] - a[0];
    let dz = b[1] - a[1];
    if river && a[1].min(b[1]) < 4. && a[1].max(b[1]) > -4. && dz != 0. {
        for bank in [-4., 4.] {
            let t = (bank - a[1]) / dz;
            if (0.0..=1.0).contains(&t) && (a[0] + t * dx).abs() >= 5. {
                return false;
            }
        }
    }
    let len = dx * dx + dz * dz;
    obstacles.iter().enumerate().all(|(index, &[x, z, r])| {
        if skip.contains(&index) {
            return true;
        }
        let x = x - a[0];
        let z = z - a[1];
        let t = if len == 0. {
            0.
        } else {
            ((x * dx + z * dz) / len).clamp(0., 1.)
        };
        let x = x - t * dx;
        let z = z - t * dz;
        x * x + z * z >= (r + 0.35) * (r + 0.35)
    })
}

/// A* with insertion order breaking ties like the stored movement-5 paths.
/// Index zero denotes the start. The next waypoint is last, ready for pop().
pub fn detour(
    points: &[Point],
    goal: Point,
    obstacles: &[Obstacle],
    river: bool,
) -> Option<Vec<usize>> {
    search(points, goal, obstacles, river, [usize::MAX; 2], None)
}

// V8 cos/sin of Math.PI*i/6 in a88f4ca, including near-axis residuals.
// Snapping these to zero changes which side wins a nearly symmetric route.
const RING: [Point; 12] = [
    [1., 0.],
    [0.8660254037844387, 0.49999999999999994],
    [0.5000000000000001, 0.8660254037844386],
    [6.123233995736766e-17, 1.],
    [-0.4999999999999998, 0.8660254037844387],
    [-0.8660254037844387, 0.49999999999999994],
    [-1., 1.2246467991473532e-16],
    [-0.8660254037844388, -0.4999999999999997],
    [-0.5000000000000004, -0.8660254037844385],
    [-1.8369701987210297e-16, -1.],
    [0.5000000000000001, -0.8660254037844386],
    [0.8660254037844384, -0.5000000000000004],
];

fn waypoints(start: Point, obstacles: &[Obstacle], river: bool) -> Vec<Point> {
    local_nodes(start, obstacles, river, 50.)
}

pub(crate) fn local_nodes(
    start: Point,
    obstacles: &[Obstacle],
    river: bool,
    limit: f64,
) -> Vec<Point> {
    let mut points = vec![start];
    if river {
        for x in [-4.9, 0., 4.9] {
            points.extend([[x, -4.], [x, 4.]]);
        }
    }
    for &[x, z, radius] in obstacles {
        // Adjacent chords clear the building and the walker's body.
        let r = (radius + 0.36) / 0.9659258262890683;
        for [dx, dz] in RING {
            let u = x + r * dx;
            let v = z + r * dz;
            if u.abs() <= limit && v.abs() <= limit && (!river || v.abs() >= 4. || u.abs() < 5.) {
                points.push([u, v]);
            }
        }
    }
    points
}

/// Planner for the 100 m plain and river. Generated maps use terrain::travel.
#[derive(Default)]
pub struct Planner {
    points: Vec<Point>,
    cache: RouteCache,
}

impl Planner {
    /// Return the next waypoint last, matching the saved order stack.
    pub fn path(
        &mut self,
        start: Point,
        goal: Point,
        obstacles: &[Obstacle],
        river: bool,
        skip: [usize; 2],
    ) -> Option<Vec<Point>> {
        if self.points.is_empty() || self.cache.river != river || self.cache.obstacles != obstacles
        {
            self.points = waypoints(start, obstacles, river);
        } else {
            self.points[0] = start;
        }
        let path = self
            .cache
            .route(&self.points, goal, obstacles, river, skip)?;
        Some(path.into_iter().map(|i| self.points[i]).collect())
    }
}

/// Temporary idle units must not evict the normal building graph.
pub fn local_path(
    start: Point,
    goal: Point,
    obstacles: &[Obstacle],
    river: bool,
) -> Option<Vec<Point>> {
    let points = waypoints(start, obstacles, river);
    let path = detour(&points, goal, obstacles, river)?;
    Some(path.into_iter().map(|i| points[i]).collect())
}

/// Directed visibility between fixed nodes only. The start and destination
/// change with every order. Cache one graph and allocate its rows lazily.
#[derive(Default)]
pub struct RouteCache {
    nodes: Vec<Point>,
    obstacles: Vec<Obstacle>,
    river: bool,
    rows: Vec<Vec<u8>>,
}

impl RouteCache {
    /// Index zero is the moving start. Skip target rows only on the last leg.
    pub fn route(
        &mut self,
        points: &[Point],
        goal: Point,
        obstacles: &[Obstacle],
        river: bool,
        skip: [usize; 2],
    ) -> Option<Vec<usize>> {
        let nodes = points.get(1..)?;
        if self.river != river || self.nodes != nodes || self.obstacles != obstacles {
            self.river = river;
            self.nodes = nodes.to_vec();
            self.obstacles = obstacles.to_vec();
            self.rows = vec![Vec::new(); nodes.len()];
        }
        search(points, goal, obstacles, river, skip, Some(self))
    }

    fn visible(&mut self, from: usize, to: usize) -> bool {
        // At most 16 MiB of edge flags, even on very large maps.
        let check = || {
            clear(
                self.nodes[from],
                self.nodes[to],
                &self.obstacles,
                self.river,
            )
        };
        if self.nodes.len() > 4096 {
            return check();
        }
        let row = &mut self.rows[from];
        if row.is_empty() {
            row.resize(self.nodes.len(), 0);
        }
        if row[to] == 0 {
            row[to] = if check() { 1 } else { 2 };
        }
        row[to] == 1
    }
}

fn search(
    points: &[Point],
    goal: Point,
    obstacles: &[Obstacle],
    river: bool,
    skip: [usize; 2],
    mut cache: Option<&mut RouteCache>,
) -> Option<Vec<usize>> {
    // Existing local detours used Rust hypot. Ordinary paths used V8's
    // scaled distance. Keep both roundings for saved games.
    let length = if cache.is_some() {
        |a: Point, b: Point| crate::host_length(a[0] - b[0], a[1] - b[1])
    } else {
        distance
    };
    points.first()?;
    if points.iter().flatten().chain(&goal).any(|n| !n.is_finite()) {
        return None;
    }
    let mut cost = vec![f64::INFINITY; points.len()];
    let mut previous = vec![0; points.len()];
    let mut open = vec![0];
    let mut queued = vec![false; points.len()];
    cost[0] = 0.;
    while !open.is_empty() {
        let mut best = 0;
        let mut score = f64::INFINITY;
        for (i, &node) in open.iter().enumerate() {
            let estimate = cost[node] + length(points[node], goal);
            if estimate < score {
                best = i;
                score = estimate;
            }
        }
        let current = open.remove(best);
        queued[current] = false;
        let from = points[current];
        if segment_clear(from, goal, obstacles, river, skip) {
            let mut path = Vec::new();
            let mut i = current;
            while i != 0 {
                path.push(i);
                i = previous[i];
            }
            return Some(path);
        }
        for (i, &to) in points.iter().enumerate().skip(1) {
            let next = cost[current] + length(from, to);
            if next >= cost[i] {
                continue;
            }
            let visible = match cache.as_deref_mut() {
                Some(graph) if current != 0 => graph.visible(current - 1, i - 1),
                _ => clear(from, to, obstacles, river),
            };
            if !visible {
                continue;
            }
            cost[i] = next;
            previous[i] = current;
            if !queued[i] {
                queued[i] = true;
                open.push(i);
            }
        }
    }
    None
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::RefCell;
    thread_local! {
        static MOTION: RefCell<[f64;3]> = const {RefCell::new([0.;3])};
        static GRAPH: RefCell<Planner> = RefCell::new(Planner::default());
        static BLOCKS: RefCell<Vec<Obstacle>> = const {RefCell::new(Vec::new())};
        static LOCAL: RefCell<Vec<Obstacle>> = const {RefCell::new(Vec::new())};
        static DATA: RefCell<Vec<Point>> = const {RefCell::new(Vec::new())};
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn navigation_buffer(count: usize) -> *mut f64 {
        BLOCKS.with_borrow_mut(|rows| {
            rows.resize(count, [0.; 3]);
            rows.as_mut_ptr().cast()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn navigation_slot(x: f64, z: f64) -> i32 {
        BLOCKS.with_borrow(|rows| approach::occupied([x, z], rows).map_or(-1, |i| i as i32))
    }

    // Results are consumed synchronously, before the next motion call.
    fn motion(result: [f64; 3]) -> *const f64 {
        MOTION.with_borrow_mut(|out| {
            *out = result;
            out.as_ptr()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn navigation_target(
        x: f64,
        z: f64,
        u: f64,
        v: f64,
        reach: f64,
        site: usize,
        river_dock: bool,
    ) -> *const f64 {
        let obstacle = BLOCKS.with_borrow(|rows| rows.get(site).copied());
        let target = approach::Target::resolve([u, v], reach, obstacle, river_dock);
        if target.reached([x, z]) {
            return std::ptr::null();
        }
        motion([target.point[0], target.point[1], target.reach])
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn navigation_step(
        x: f64,
        z: f64,
        u: f64,
        v: f64,
        reach: f64,
        speed: f64,
        waypoint: bool,
    ) -> *const f64 {
        let target = approach::Target {
            point: [u, v],
            reach,
        };
        let ([x, z], pop) = target.advance([x, z], speed, waypoint);
        motion([x, z, f64::from(pop)])
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn march_guidance(
        x: f64,
        z: f64,
        goal_z: f64,
        lane: f64,
        wide: f64,
        exit: f64,
        extended: bool,
        via: bool,
        u: f64,
        v: f64,
        river: bool,
        generated: bool,
    ) -> *const f64 {
        use crate::{bridge::crossing::Crossing, march::steering::Guidance};
        let crossing = (lane.is_finite() && lane != 0.).then_some(Crossing {
            lane,
            wide: wide.is_finite().then_some(wide),
            exit: exit.is_finite().then_some(exit),
            extended,
        });
        BLOCKS.with_borrow(|rows| {
            let guide =
                Guidance::select([x, z], goal_z, crossing, via.then_some([u, v]), |a, b| {
                    (!generated
                        || crate::terrain::wasm::terrain_segment(a[0], a[1], b[0], b[1], false))
                        && clear(a, b, rows, river)
                });
            motion(guide.output())
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn navigation_choice(
        x: f64,
        z: f64,
        u: f64,
        v: f64,
        goal: usize,
        dock: usize,
        has_next: bool,
        nx: f64,
        nz: f64,
        next_goal: usize,
        next_dock: usize,
        river: bool,
        generated: bool,
        budget: bool,
        blocked: u32,
        permitted: bool,
    ) -> u32 {
        use march::{Choice, Leg, Phase, View};
        BLOCKS.with_borrow(|obstacles| {
            let choose = |terrain: Option<&crate::terrain::Terrain>| {
                View {
                    obstacles,
                    river,
                    terrain,
                }
                .choose(
                    [x, z],
                    Leg {
                        end: [u, v],
                        skip: [goal, dock],
                    },
                    has_next.then_some(Leg {
                        end: [nx, nz],
                        skip: [next_goal, next_dock],
                    }),
                    if budget {
                        Phase::Budget {
                            stuck: crate::march::steering::stuck(blocked),
                        }
                    } else {
                        Phase::Walk { permitted }
                    },
                )
            };
            if generated {
                crate::terrain::wasm::with_land(|t| choose(Some(t))).unwrap_or(Choice::Wait)
            } else {
                choose(None)
            }
        }) as u32
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn navigation_land_path(
        x: f64,
        z: f64,
        u: f64,
        v: f64,
        goal: usize,
        dock: usize,
        completed: i32,
    ) -> i32 {
        use crate::terrain::wasm as terrain;
        BLOCKS.with_borrow(|rows| terrain::land_blocks(rows, [goal, dock]));
        if completed < 0 {
            terrain::terrain_path(x, z, u, v, false)
        } else {
            terrain::terrain_march(x, z, u, v, completed as u32)
        }
    }

    // Separate from BLOCKS so temporary detours never replace a player's
    // normal navigation buffer. Buildings precede live idle units.
    #[unsafe(no_mangle)]
    pub extern "C" fn avoidance_buffer(count: usize) -> *mut f64 {
        LOCAL.with_borrow_mut(|rows| {
            rows.resize(count, [0.; 3]);
            rows.as_mut_ptr().cast()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn avoidance_path(
        x: f64,
        z: f64,
        u: f64,
        v: f64,
        has_next: bool,
        nx: f64,
        nz: f64,
        movement: u32,
        river: bool,
        generated: bool,
        buildings: usize,
        count: usize,
    ) -> i32 {
        use avoid::{Action, Blockage};
        let blocked = Blockage {
            start: [x, z],
            target: [u, v],
            waypoint: has_next.then_some([nx, nz]),
            movement,
        };
        let action = LOCAL.with_borrow(|rows| {
            let Some((sites, idle)) = rows
                .get(..count)
                .and_then(|r| r.split_at_checked(buildings))
            else {
                return Action::Keep;
            };
            let resolve = |t: Option<&crate::terrain::Terrain>| {
                GRAPH.with_borrow_mut(|planner| blocked.resolve(sites, idle, river, t, planner))
            };
            if generated {
                crate::terrain::wasm::with_land(|t| resolve(Some(t))).unwrap_or(Action::Keep)
            } else {
                resolve(None)
            }
        });
        // Positive values contain the path length and the bypass bit. A
        // failed search still consumes a permit but keeps the original path.
        match action {
            Action::Keep => -1,
            Action::Stop => -2,
            Action::Search { path: None, .. } => -3,
            Action::Search {
                path: Some(path),
                bypass,
            } => {
                let code = 2 * path.len() as i32 + i32::from(bypass);
                DATA.set(path);
                code
            }
        }
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn navigation_clear(
        x: f64,
        z: f64,
        u: f64,
        v: f64,
        river: bool,
        goal: usize,
        dock: usize,
    ) -> bool {
        BLOCKS.with_borrow(|rows| segment_clear([x, z], [u, v], rows, river, [goal, dock]))
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn route_points() -> *const f64 {
        DATA.with_borrow(|points| points.as_ptr().cast())
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn route_path(
        x: f64,
        z: f64,
        u: f64,
        v: f64,
        river: bool,
        goal: usize,
        dock: usize,
        local: bool,
    ) -> i32 {
        let path = BLOCKS.with_borrow(|blocks| {
            if local {
                local_path([x, z], [u, v], blocks, river)
            } else {
                GRAPH.with_borrow_mut(|graph| {
                    graph.path([x, z], [u, v], blocks, river, [goal, dock])
                })
            }
        });
        let Some(path) = path else {
            return -1;
        };
        let len = path.len();
        DATA.set(path);
        len as i32
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fixed_nodes_clip_banks_and_borders_in_order() {
        let start = [8., 6.];
        let nodes = waypoints(start, &[[49.75, 4., 1.65]], true);
        assert_eq!(
            &nodes[..7],
            &[
                start,
                [-4.9, -4.],
                [-4.9, 4.],
                [0., -4.],
                [0., 4.],
                [4.9, -4.],
                [4.9, 4.]
            ]
        );
        assert_eq!(nodes.len(), 11);
        assert!(nodes[7..].iter().all(|&[x, z]| x <= 50. && z >= 4.));
        assert_eq!(waypoints(start, &[[0., 0., 1.65]], false).len(), 13);
    }

    #[test]
    fn near_ties_keep_both_legacy_roundings() {
        let points = [[-6., 0.], [1., 3.000000000000001], [-1., -3.]];
        let goal = [6., 0.];
        let house = [[0., 0., 1.65]];
        assert_eq!(
            RouteCache::default().route(&points, goal, &house, false, [usize::MAX; 2]),
            Some(vec![2])
        );
        assert_eq!(detour(&points, goal, &house, false), Some(vec![1]));
    }

    #[test]
    fn equal_routes_keep_insertion_order_and_refresh_visibility() {
        let mut graph = RouteCache::default();
        let mut nodes = [[-6., 0.], [-3., 3.], [-3., -3.], [3., 3.], [3., -3.]];
        let goal = [6., 0.];
        let house = [0., 0., 1.65];
        let skip = [usize::MAX; 2];
        for _ in 0..2 {
            assert_eq!(
                graph.route(&nodes, goal, &[house], false, skip),
                Some(vec![3, 1])
            );
        }
        let blocked = [house, [0., 3., 1.]];
        assert_eq!(
            graph.route(&nodes, goal, &blocked, false, skip),
            Some(vec![4, 2])
        );
        nodes[4] = [0., 0.];
        assert_eq!(graph.route(&nodes, goal, &blocked, false, skip), None);
        nodes[0] = [5., 0.];
        assert_eq!(
            graph.route(&nodes, goal, &blocked, false, skip),
            Some(vec![])
        );
    }

    #[test]
    fn destination_exceptions_are_local_to_obstacle_rows() {
        let buildings = [[7.25, 4., 1.], [7.25, 4., 2.]];
        let end = [7.25, 4.];
        assert!(!segment_clear(end, end, &buildings, false, [0, usize::MAX]));
        assert!(segment_clear(end, end, &buildings, false, [0, 1]));
        assert!(!segment_clear([7.25, -5.], end, &buildings, true, [0, 1]));
    }

    #[test]
    fn idle_builder_on_the_first_house_waypoint() {
        let house = [27., 0., 1.65];
        let builder = [29.25, 0., 0.35];
        let mut points = vec![[31., -11.]];
        let goal = [25., 11.];
        for [x, z, r] in [house, builder] {
            let ring = (r + 0.36) / (std::f64::consts::PI / 12.).cos();
            for i in 0..12 {
                let angle = std::f64::consts::PI * f64::from(i) / 6.;
                points.push([x + ring * angle.cos(), z + ring * angle.sin()]);
            }
        }
        let original = detour(&points[..13], goal, &[house], false).unwrap();
        let waypoint = points[*original.last().unwrap()];
        let both = [house, builder];
        assert!(!clear(waypoint, waypoint, &both, false));
        // Position after three blocked steps, measured from the movement-5 save.
        points[0] = [29.540608970231933, -0.6431525442359414];
        assert_eq!(detour(&points, waypoint, &both, false), None);
        for start in [[31., -11.], points[0]] {
            points[0] = start;
            let path = detour(&points, goal, &both, false).unwrap();
            assert!(!path.is_empty());
            let mut from = start;
            for to in path.iter().rev().map(|&i| points[i]).chain([goal]) {
                assert!(clear(from, to, &both, false));
                from = to;
            }
        }
    }

    #[test]
    fn banks_and_tangent_clearance() {
        assert!(!clear([5., -6.], [5., 7.], &[], true));
        assert!(clear([4.9, -6.], [4.9, 7.], &[], true));
        let house = [[27., 0., 1.65]];
        assert!(clear([29., -4.], [29., 4.], &house, false));
        assert!(!clear([28.999, -4.], [28.999, 4.], &house, false));
    }
}
