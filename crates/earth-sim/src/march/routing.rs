//! Per-tick arbitration of obstructed land marches. Indices refer to the current
//! entity list. Never carry a queue or a reservation into the next tick.
use super::{march_follower, march_group_size, march_route_seat, march_slice_seat};

#[derive(Clone, Copy)]
struct Entry {
    entity: usize,
    share: bool,
    claimed: bool,
}

#[derive(Default)]
struct Seat {
    orders: Vec<Entry>,
    cursor: usize,
}

#[derive(Default)]
pub struct Scheduler {
    seats: [Seat; 8],
    revision: u32,
    tick: u32,
    mask: u32,
    marches: u32,
    issued: u32,
    previous: u32,
    current: usize,
    awaiting_grant: bool,
    awaiting_distance: bool,
    scan: usize,
    remaining: u32,
}

impl Scheduler {
    pub fn reset(&mut self, revision: u32, tick: u32) {
        for seat in &mut self.seats {
            seat.orders.clear();
            seat.cursor = 0;
        }
        self.revision = revision;
        self.tick = tick;
        self.mask = 0;
        self.marches = 0;
        self.issued = 0;
        self.previous = 8;
        self.remaining = 0;
        self.awaiting_grant = false;
        self.awaiting_distance = false;
    }

    pub fn enqueue(&mut self, owner: usize, entity: usize, share: bool) {
        let Some(seat) = self.seats.get_mut(owner) else {
            return;
        };
        self.mask |= 1 << owner;
        self.marches += 1;
        seat.orders.push(Entry {
            entity,
            share,
            claimed: false,
        });
    }

    /// The caller checks actual terrain only for this candidate. Calling again
    /// without granting skips a clear route without spending the seat's turn.
    pub fn candidate(&mut self) -> Option<usize> {
        self.awaiting_grant = false;
        self.remaining = 0;
        let select = if self.revision == 3 {
            march_slice_seat
        } else {
            march_route_seat
        };
        let load = if self.revision == 1 { 0 } else { self.marches };
        loop {
            let owner = select(self.tick, self.mask, self.issued, self.previous, load) as usize;
            let seat = self.seats.get_mut(owner)?;
            if let Some(entry) = seat.orders.get(seat.cursor) {
                seat.cursor += 1;
                if !entry.claimed {
                    self.current = owner;
                    self.awaiting_grant = true;
                    return Some(entry.entity);
                }
            } else {
                self.mask &= !(1 << owner);
            }
        }
    }

    pub fn grant(&mut self) {
        if !self.awaiting_grant {
            return;
        }
        self.awaiting_grant = false;
        self.awaiting_distance = false;
        let seat = &self.seats[self.current];
        self.previous = self.current as u32;
        self.issued += 1;
        self.scan = seat.cursor;
        self.remaining = if self.revision >= 2 && seat.orders[seat.cursor - 1].share {
            march_group_size() - 1
        } else {
            0
        };
    }

    /// Scan past non-matching orders without consuming their own turn.
    pub fn follower(&mut self) -> Option<usize> {
        self.awaiting_distance = false;
        if self.remaining == 0 {
            return None;
        }
        let seat = &self.seats[self.current];
        while let Some(entry) = seat.orders.get(self.scan) {
            self.scan += 1;
            if entry.share && !entry.claimed {
                self.awaiting_distance = true;
                return Some(entry.entity);
            }
        }
        None
    }

    pub fn join(&mut self, start: f64, goal: f64) -> bool {
        if !std::mem::take(&mut self.awaiting_distance)
            || self.remaining == 0
            || !march_follower(start, goal)
        {
            return false;
        }
        let entry = &mut self.seats[self.current].orders[self.scan - 1];
        if entry.claimed {
            return false;
        }
        entry.claimed = true;
        self.remaining -= 1;
        true
    }
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::RefCell;
    thread_local! { static QUEUE: RefCell<Scheduler> = RefCell::default(); }

    #[unsafe(no_mangle)]
    pub extern "C" fn march_begin(revision: u32, tick: u32) {
        QUEUE.with_borrow_mut(|q| q.reset(revision, tick))
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn march_enqueue(owner: usize, index: usize, share: bool) {
        QUEUE.with_borrow_mut(|q| q.enqueue(owner, index, share))
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn march_candidate() -> i32 {
        QUEUE.with_borrow_mut(|q| q.candidate().map_or(-1, |i| i as i32))
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn march_grant() {
        QUEUE.with_borrow_mut(Scheduler::grant)
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn march_peer() -> i32 {
        QUEUE.with_borrow_mut(|q| q.follower().map_or(-1, |i| i as i32))
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn march_join(start: f64, goal: f64) -> bool {
        QUEUE.with_borrow_mut(|q| q.join(start, goal))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn skipping_clear_paths_preserves_the_turn_and_rejected_peers_can_lead() {
        let mut q = Scheduler::default();
        q.reset(3, 1);
        for id in 0..6 {
            q.enqueue(0, id, id != 2)
        }
        q.enqueue(7, 6, true);
        assert_eq!(q.candidate(), Some(0));
        assert_eq!(q.candidate(), Some(1));
        q.grant();
        assert_eq!(q.follower(), Some(3));
        assert!(!q.join(12., 12.00001));
        assert_eq!(q.follower(), Some(4));
        assert!(q.join(12., 12.));
        assert_eq!(q.follower(), Some(5));
        assert!(q.join(0., 0.));
        assert_eq!(q.follower(), None);
        assert_eq!(q.candidate(), Some(6));
        q.grant();
        assert_eq!(q.candidate(), Some(2));
        q.grant();
        assert_eq!(q.follower(), None);
        assert_eq!(q.candidate(), Some(3));
        assert_eq!(q.candidate(), None);
    }

    #[test]
    fn revision_budget_and_group_caps_reset_between_rooms() {
        let mut q = Scheduler::default();
        for (rev, count, budget, group) in [
            (2, 128, 1, 16),
            (1, 128, 4, 1),
            (3, 32, 3, 16),
            (2, 32, 2, 16),
            (3, 31, 4, 16),
        ] {
            q.reset(rev, 1);
            for i in 0..count {
                q.enqueue(i % 8, i, true)
            }
            for seat in 0..budget {
                assert_eq!(q.candidate(), Some(seat));
                q.grant();
                for expected in (seat + 8..count).step_by(8).take(group - 1) {
                    assert_eq!(q.follower(), Some(expected));
                    assert!(q.join(1., 1.));
                }
                assert_eq!(q.follower(), None);
            }
            assert_eq!(q.candidate(), None);
        }
        q.reset(3, 1);
        for i in 0..35 {
            q.enqueue(0, i, true)
        }
        for id in [0, 16, 32] {
            assert_eq!(q.candidate(), Some(id));
            q.grant();
            while q.follower().is_some() {
                assert!(q.join(0., 0.))
            }
        }
        assert_eq!(q.candidate(), None);
    }
}
