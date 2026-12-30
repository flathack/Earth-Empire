//! A tick keeps the original bucket membership even when earlier units move.
//! Query the nine cells in row order, then inspect current positions and orders.
use super::{Point, candidate, distance2};

type Cell = [i32; 2];
fn cell([x, z]: Point) -> Cell {
    [(x / 1.7).floor() as i32, (z / 1.7).floor() as i32]
}

#[derive(Default)]
pub struct Grid {
    heads: Vec<usize>,
    links: Vec<(Cell, usize)>,
}

impl Grid {
    fn bucket(&self, [x, z]: Cell) -> usize {
        // Keep both coordinates in the chain. Distant cells on 1024 m maps
        // can share a bucket but must never become neighbours.
        let key = (x as u32).wrapping_mul(73856093) ^ (z as u32).wrapping_mul(19349663);
        key as usize & (self.heads.len() - 1)
    }

    pub fn rebuild(&mut self, positions: &[Point]) {
        self.heads
            .resize((positions.len() * 4).next_power_of_two(), usize::MAX);
        self.heads.fill(usize::MAX);
        self.links.resize(positions.len(), ([0; 2], usize::MAX));
        // Insert in reverse to preserve entity order within each cell.
        for (index, &position) in positions.iter().enumerate().rev() {
            let key = cell(position);
            let bucket = self.bucket(key);
            self.links[index] = (key, self.heads[bucket]);
            self.heads[bucket] = index;
        }
    }

    pub fn visit(&self, from: Point, mut send: impl FnMut(usize)) {
        if self.links.is_empty() {
            return;
        }
        let [x, z] = cell(from);
        for dz in -1..=1 {
            for dx in -1..=1 {
                let key = [x.wrapping_add(dx), z.wrapping_add(dz)];
                let mut index = self.heads[self.bucket(key)];
                while index != usize::MAX {
                    let (at, next) = self.links[index];
                    if at == key {
                        send(index)
                    }
                    index = next;
                }
            }
        }
    }
}

#[derive(Default)]
pub struct Reservation {
    near: Vec<Point>,
    from: Point,
    desired: Point,
    yielding: bool,
    waits: u32,
    blocked: bool,
}

impl Reservation {
    /// Bodies already killed or removed from play are omitted by the host.
    pub fn begin(
        &mut self,
        from: Point,
        desired: Point,
        version: u32,
        marching: bool,
        waits: u32,
        bodies: impl Iterator<Item = (Point, bool)>,
    ) {
        self.near.clear();
        self.from = from;
        self.desired = desired;
        self.yielding = version >= 3 && marching;
        self.waits = waits;
        self.blocked = false;
        for (p, idle) in bodies {
            if distance2(from, p) < 1.34 {
                self.near.push(p);
                self.blocked |= idle && distance2(desired, p) < 0.49;
            }
        }
    }
    /// An empty neighbourhood preserves a pre-existing blocked counter.
    pub fn blocked(&self) -> Option<bool> {
        (!self.near.is_empty()).then_some(self.blocked)
    }

    pub fn next_step(&self, first: usize) -> Option<(usize, Point)> {
        candidate(
            self.from,
            self.desired,
            &self.near,
            first,
            self.yielding && self.waits >= 3,
        )
    }

    pub fn waits_on_failure(&self) -> u32 {
        if self.yielding && self.waits < 3 {
            self.waits + 1
        } else {
            0
        }
    }
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::RefCell;

    #[derive(Default)]
    struct State {
        grid: Grid,
        request: Reservation,
        // Row 0 holds the returned point, blocked flag and wait count.
        // Other rows exchange indices for current x, z and idle state.
        rows: Vec<[f64; 4]>,
    }
    thread_local! { static STATE: RefCell<State> = RefCell::new(State::default()); }

    #[unsafe(no_mangle)]
    pub extern "C" fn traffic_buffer(count: usize) -> *mut f64 {
        STATE.with_borrow_mut(|s| {
            s.grid.links.clear();
            s.rows.resize(count + 1, [0.; 4]);
            s.rows.as_mut_ptr().cast()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn traffic_index() {
        STATE.with_borrow_mut(|s| {
            if let Some((_, rows)) = s.rows.split_first() {
                // The host writes one pair per body into the beginning of
                // the buffer, then reuses full rows for the query results.
                let pairs = rows.as_flattened().as_chunks::<2>().0;
                s.grid.rebuild(&pairs[..rows.len()]);
            }
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn traffic_near(x: f64, z: f64) -> usize {
        STATE.with_borrow_mut(|s| {
            let mut count = 0;
            s.grid.visit([x, z], |i| {
                count += 1;
                s.rows[count][0] = i as f64;
            });
            count
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn traffic_begin(
        count: usize,
        x: f64,
        z: f64,
        tx: f64,
        tz: f64,
        version: u32,
        marching: bool,
        waits: u32,
    ) -> i32 {
        STATE.with_borrow_mut(|s| {
            let Some((out, rows)) = s.rows.split_first_mut() else {
                return -2;
            };
            let bodies = rows
                .iter()
                .take(count)
                .filter(|r| r[3] >= 0.)
                .map(|r| ([r[1], r[2]], r[3] > 0.));
            s.request
                .begin([x, z], [tx, tz], version, marching, waits, bodies);
            let Some(blocked) = s.request.blocked() else {
                return -2;
            };
            out[2] = f64::from(blocked);
            out[3] = f64::from(s.request.waits_on_failure());
            advance(out, &s.request, 0)
        })
    }

    fn advance(out: &mut [f64; 4], request: &Reservation, first: usize) -> i32 {
        let Some((index, [x, z])) = request.next_step(first) else {
            return -1;
        };
        out[0] = x;
        out[1] = z;
        index as i32
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn traffic_retry(first: usize) -> i32 {
        STATE.with_borrow_mut(|s| {
            let Some(out) = s.rows.first_mut() else {
                return -1;
            };
            advance(out, &s.request, first)
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn large_map_separates_cells_that_used_to_share_a_linear_key() {
        let mut grid = Grid::default();
        // 512 columns apart and one row up. Both cells are in a 1024 m map.
        grid.rebuild(&[[-435., 1.8], [435.3, 0.2], [-435.1, 1.9], [-435., 0.4]]);
        let mut found = vec![];
        grid.visit([-435., 1.8], |i| found.push(i));
        assert_eq!(found, [3, 0, 2]);
        grid.rebuild(&[]);
        grid.visit([-435., 1.8], |_| panic!("stale entry"));
    }

    #[test]
    fn nine_cells_match_brute_force_for_dense_and_negative_positions() {
        let points: Vec<_> = (0..2048)
            .map(|i| {
                [
                    f64::from(i * 113 % 103) * 0.63 - 35.,
                    f64::from(i * 137 % 107) * 0.56 - 32.,
                ]
            })
            .collect();
        let mut grid = Grid::default();
        grid.rebuild(&points);
        for &origin in points.iter().step_by(19) {
            let mut found = vec![];
            grid.visit(origin, |i| found.push(i));
            let [x, z] = cell(origin);
            let mut expected: Vec<_> = points
                .iter()
                .enumerate()
                .filter_map(|(i, &point)| {
                    let [u, v] = cell(point);
                    ((u - x).abs() <= 1 && (v - z).abs() <= 1).then_some((v, u, i))
                })
                .collect();
            expected.sort_unstable();
            assert_eq!(
                found,
                expected.into_iter().map(|(_, _, i)| i).collect::<Vec<_>>()
            );
        }
    }

    #[test]
    fn only_a_stationary_blocker_counts_and_only_a_march_yields() {
        let mut request = Reservation::default();
        for (version, marching, idle) in [(2, true, true), (3, false, true), (8, true, false)] {
            request.begin(
                [0., 0.],
                [0.45, 0.],
                version,
                marching,
                2,
                std::iter::once(([0.9, 0.], idle)),
            );
            assert_eq!(request.blocked(), Some(idle));
            assert_eq!(
                request.waits_on_failure(),
                if version >= 3 && marching { 3 } else { 0 }
            );
        }
        request.begin(
            [0., 0.],
            [0.45, 0.],
            8,
            true,
            3,
            std::iter::once(([1.2, 0.], true)),
        );
        assert_eq!(request.blocked(), None);
        assert_eq!(request.waits_on_failure(), 0);
    }
}
