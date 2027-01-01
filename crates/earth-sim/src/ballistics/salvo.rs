//! Per-tick flight order and a reusable broad phase for simultaneous impacts.
use super::{Flight, SPLASH, blast_candidates, in_square, shell_phase};

#[derive(Default)]
pub struct Schedule {
    pub impacts: Vec<u32>,
    pub pending: Vec<u32>,
}

impl Schedule {
    /// Positions in launch order, even when later shells arrive first.
    pub fn advance(&mut self, now: f64, flights: impl IntoIterator<Item = (f64, bool)>) {
        self.impacts.clear();
        self.pending.clear();
        for (i, (due, resigned)) in flights.into_iter().enumerate() {
            match shell_phase(now, due, resigned) {
                Flight::Discard => (),
                Flight::Pending => self.pending.push(i as u32),
                Flight::Impact => self.impacts.push(i as u32),
            }
        }
    }
}

// One large runway should not widen the search for every nearby soldier.
const BAND: f64 = 4.;
#[derive(Default)]
pub struct BlastIndex {
    by_x: Vec<(f64, u32)>,
    large: Vec<u32>,
    indexed: bool,
}

impl BlastIndex {
    /// Prepare once after movement of the previous tick, before applying damage.
    pub fn prepare(&mut self, rows: &[[f64; 3]], impacts: usize) {
        self.by_x.clear();
        self.large.clear();
        self.indexed = rows.len() >= 128 && impacts >= 64;
        if !self.indexed {
            return;
        }
        for (i, &[x, _, r]) in rows.iter().enumerate() {
            if r < 0. || !x.is_finite() {
                continue;
            }
            if r + SPLASH > BAND {
                self.large.push(i as u32);
            } else {
                self.by_x.push((x, i as u32));
            }
        }
        self.by_x.sort_unstable_by(|a, b| a.0.total_cmp(&b.0));
    }

    /// The caller holds the same immutable footprints through all impacts.
    pub fn query(&self, rows: &[[f64; 3]], x: f64, z: f64, output: &mut Vec<u32>) {
        output.clear();
        if !self.indexed {
            output.extend(blast_candidates(rows, x, z).map(|i| i as u32));
            return;
        }
        // Subtract in the same direction as the exact square check. Computing
        // x +/- BAND first can drop tangent contacts after rounding.
        let start = self.by_x.partition_point(|&(tx, _)| tx - x < -BAND);
        let nearby = self.by_x[start..]
            .iter()
            .take_while(|&&(tx, _)| tx - x <= BAND)
            .map(|&(_, i)| i);
        output.extend(
            nearby
                .chain(self.large.iter().copied())
                .filter(|&i| in_square(rows[i as usize], x, z)),
        );
        // Retaliation and replay depend on entity order, not spatial order.
        output.sort_unstable();
    }
}

#[cfg(target_arch = "wasm32")]
mod adapter {
    use super::*;
    use std::cell::RefCell;

    #[derive(Default)]
    struct State {
        flights: Vec<[f64; 2]>,
        schedule: Schedule,
        order: Vec<u32>,
        rows: Vec<[f64; 3]>,
        index: BlastIndex,
        candidates: Vec<u32>,
        result: Vec<u32>,
    }

    thread_local! {
        static DATA: RefCell<State> = RefCell::default();
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn flight_buffer(count: usize) -> *mut f64 {
        DATA.with_borrow_mut(|s| {
            s.flights.resize(count, [0.; 2]);
            s.flights.as_mut_ptr().cast()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn flight_advance(now: f64) -> *const u32 {
        DATA.with_borrow_mut(|s| {
            s.schedule.advance(
                now,
                s.flights
                    .iter()
                    .map(|&[due, resigned]| (due, resigned != 0.)),
            );
            let order = &mut s.order;
            order.clear();
            order.push(s.schedule.impacts.len() as u32);
            order.push(s.schedule.pending.len() as u32);
            order.extend_from_slice(&s.schedule.impacts);
            order.extend_from_slice(&s.schedule.pending);
            order.as_ptr()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn blast_buffer(count: usize) -> *mut f64 {
        DATA.with_borrow_mut(|s| {
            s.rows.resize(count, [0.; 3]);
            s.index.indexed = false;
            s.candidates.clear();
            s.candidates.reserve(count);
            s.result.resize(count + 1, 0);
            s.rows.as_mut_ptr().cast()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn blast_prepare(impacts: usize) {
        DATA.with_borrow_mut(|s| s.index.prepare(&s.rows, impacts))
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn blast_query(x: f64, z: f64) -> *const u32 {
        DATA.with_borrow_mut(|s| {
            if s.result.is_empty() {
                return std::ptr::null();
            }
            s.index.query(&s.rows, x, z, &mut s.candidates);
            let n = s.candidates.len();
            s.result[0] = n as u32;
            s.result[1..][..n].copy_from_slice(&s.candidates);
            s.result.as_ptr()
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn stable_partition_survives_large_ticks_and_reuse() {
        let mut schedule = Schedule::default();
        let now = f64::from(u32::MAX) + 100.;
        schedule.advance(
            now,
            [
                (now + 3., false),
                (now, true),
                (now - 1., false),
                (now + 1., false),
                (now, false),
                (now + 1., true),
            ],
        );
        assert_eq!(schedule.impacts, [2, 4]);
        assert_eq!(schedule.pending, [0, 3]);
        schedule.advance(now + 1., [(now + 3., false), (now + 1., false)]);
        assert_eq!(schedule.impacts, [1]);
        assert_eq!(schedule.pending, [0]);
    }

    #[test]
    fn indexed_and_linear_candidates_match_at_edges_and_after_shrinking() {
        let mut rows = vec![
            [4., 0., 2.5],
            [-4., 0., 2.5],
            [30., 0., 29.],
            [1., 0., -1.],
            [0., 0., 0.35],
        ];
        rows.extend((0..2048).map(|i| [f64::from(i % 73) - 36., f64::from(i % 31) - 15., 0.35]));
        let mut index = BlastIndex::default();
        let mut result = Vec::new();
        for (size, shots) in [(rows.len(), 1024), (200, 1), (200, 64), (1, 256), (0, 0)] {
            let slice = &rows[..size];
            index.prepare(slice, shots);
            for x in [0., 1e-16, -1e-16, -31.25, 44., -0.25] {
                index.query(slice, x, 0., &mut result);
                assert_eq!(
                    result,
                    blast_candidates(slice, x, 0.)
                        .map(|i| i as u32)
                        .collect::<Vec<_>>()
                );
            }
        }
    }
}
