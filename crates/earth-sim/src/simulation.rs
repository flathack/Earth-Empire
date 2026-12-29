//! Authoritative production slice. No input from render time or wall clocks.
use crate::production::{pay, production_left, queue_slot};
use earth_protocol::order::{Action, Order};
use std::collections::VecDeque;

pub const RULES: u8 = 1;
pub const TICK_MS: u32 = 100;

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Reject {
    Packet = 1,
    Player,
    Rules,
    Tick,
    Sequence,
    Building,
    Queue,
    Stock,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Seat {
    pub sequence: u32,
    pub stock: [f64; 5],
    pub units: [u32; 2],
    queues: [VecDeque<u32>; 2],
}

impl Default for Seat {
    fn default() -> Self {
        Self {
            sequence: 0,
            stock: [1200., 550., 200., 500., 650.],
            units: [4, 2],
            queues: Default::default(),
        }
    }
}

// River scenario, Copper Age. Site 0 produces villagers, site 1 spearmen.
const JOBS: [([f64; 5], u32); 2] = [([50., 0., 0., 0., 0.], 56), ([30., 0., 0., 0., 30.], 64)];

#[derive(Clone, Debug, PartialEq)]
pub struct Simulation {
    tick: u32,
    seats: Vec<Seat>,
}

impl Simulation {
    pub fn new(players: u8) -> Option<Self> {
        (2..=8).contains(&players).then(|| Self {
            tick: 0,
            seats: vec![Seat::default(); players as usize],
        })
    }

    pub fn tick(&self) -> u32 {
        self.tick
    }
    pub fn seat(&self, player: u8) -> Option<&Seat> {
        self.seats.get(player as usize)
    }

    /// The caller supplies the seat bound to the connection separately.
    /// Only accepted commands consume a sequence number.
    pub fn submit(&mut self, peer: u8, packet: &[u8]) -> Result<(), Reject> {
        let order = Order::decode(packet).ok_or(Reject::Packet)?;
        let seat = self.seats.get_mut(peer as usize).ok_or(Reject::Player)?;
        if order.player != peer {
            return Err(Reject::Player);
        }
        if order.rules != RULES {
            return Err(Reject::Rules);
        }
        if order.tick != self.tick {
            return Err(Reject::Tick);
        }
        if Some(order.sequence) != seat.sequence.checked_add(1) {
            return Err(Reject::Sequence);
        }
        // Map ABI v1 assigns 24 consecutive objects per camp, town first.
        let site = order
            .building
            .checked_sub(1 + 24 * u32::from(peer))
            .filter(|&i| i < 2)
            .ok_or(Reject::Building)? as usize;
        let queue = &mut seat.queues[site];
        let (price, duration) = JOBS[site];
        match order.action {
            Action::Train => {
                if queue_slot(queue.len() as u32, false) < 0 {
                    return Err(Reject::Queue);
                }
                seat.stock = pay(seat.stock, price).ok_or(Reject::Stock)?;
                queue.push_back(duration);
            }
            Action::Cancel => {
                queue.pop_front().ok_or(Reject::Queue)?;
                for (balance, paid) in seat.stock.iter_mut().zip(price) {
                    *balance += paid;
                }
            }
        }
        seat.sequence = order.sequence;
        Ok(())
    }

    pub fn step(&mut self) {
        self.tick = self.tick.checked_add(1).expect("tick limit");
        for seat in &mut self.seats {
            for (i, queue) in seat.queues.iter_mut().enumerate() {
                if let Some(left) = queue.front_mut() {
                    *left = production_left(*left, false);
                    if *left == 0 {
                        queue.pop_front();
                        seat.units[i] += 1;
                    }
                }
            }
        }
    }

    /// FNV-1a on a canonical little-endian stream for replay diagnostics.
    pub fn checksum(&self) -> u64 {
        let mut hash = 0xcbf29ce484222325u64;
        let mut push = |word: u64| {
            for byte in word.to_le_bytes() {
                hash = (hash ^ u64::from(byte)).wrapping_mul(0x100000001b3);
            }
        };
        push(RULES.into());
        push(self.tick.into());
        push(self.seats.len() as u64);
        for seat in &self.seats {
            push(seat.sequence.into());
            for value in seat.stock {
                push(value.to_bits());
            }
            for (i, queue) in seat.queues.iter().enumerate() {
                push(seat.units[i].into());
                push(queue.len() as u64);
                for left in queue {
                    push((*left).into());
                }
            }
        }
        hash
    }
}

// One independent WASM instance per client/replay. Rebuild the same wire bytes
// from four little-endian words, without passing raw pointers across the ABI.
#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::RefCell;
    thread_local! { static ROOM:RefCell<Option<Simulation>>=const{RefCell::new(None)}; }

    #[unsafe(no_mangle)]
    pub extern "C" fn room_start(players: u32) -> bool {
        ROOM.with_borrow_mut(|room| {
            *room = u8::try_from(players).ok().and_then(Simulation::new);
            room.is_some()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn room_submit(peer: u32, a: u32, b: u32, c: u32, d: u32) -> u32 {
        let Ok(peer) = u8::try_from(peer) else {
            return Reject::Player as u32;
        };
        let mut bytes = [0; Order::LEN];
        for (chunk, word) in bytes.as_chunks_mut::<4>().0.iter_mut().zip([a, b, c, d]) {
            chunk.copy_from_slice(&word.to_le_bytes());
        }
        ROOM.with_borrow_mut(|room| {
            room.as_mut()
                .ok_or(Reject::Player)
                .and_then(|room| room.submit(peer, &bytes))
                .map_or_else(|e| e as u32, |()| 0)
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn room_step() -> u64 {
        ROOM.with_borrow_mut(|room| {
            let room = room.as_mut().expect("start room before stepping");
            room.step();
            room.checksum()
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn train() -> Order {
        Order {
            player: 0,
            sequence: 1,
            tick: 0,
            rules: RULES,
            building: 1,
            action: Action::Train,
        }
    }

    #[test]
    fn rejects_do_not_charge_or_advance_the_sequence() {
        let mut room = Simulation::new(2).unwrap();
        let initial = room.clone();
        let ok = train();
        for (peer, order, reason) in [
            (1, ok, Reject::Player),
            (8, Order { player: 8, ..ok }, Reject::Player),
            (0, Order { rules: 0, ..ok }, Reject::Rules),
            (0, Order { tick: 1, ..ok }, Reject::Tick),
            (0, Order { sequence: 2, ..ok }, Reject::Sequence),
            (0, Order { sequence: 0, ..ok }, Reject::Sequence),
            (0, Order { building: 25, ..ok }, Reject::Building),
            (
                0,
                Order {
                    action: Action::Cancel,
                    ..ok
                },
                Reject::Queue,
            ),
        ] {
            assert_eq!(room.submit(peer, &order.encode()), Err(reason));
            assert_eq!(room, initial);
        }
        assert_eq!(room.submit(0, &[0; 16]), Err(Reject::Packet));
        room.submit(0, &ok.encode()).unwrap();
        let paid = room.clone();
        assert_eq!(room.submit(0, &ok.encode()), Err(Reject::Sequence));
        assert_eq!(room, paid);
        room.step();
        assert_eq!(
            room.submit(0, &Order { sequence: 2, ..ok }.encode()),
            Err(Reject::Tick)
        );
        room.submit(
            0,
            &Order {
                sequence: 2,
                tick: 1,
                action: Action::Cancel,
                ..ok
            }
            .encode(),
        )
        .unwrap();
        assert_eq!(room.seats[0].stock, initial.seats[0].stock);
        assert!(room.seats[0].queues[0].is_empty());
    }
    #[test]
    fn each_seat_owns_only_its_sites_and_queue() {
        for n in [0, 1, 9, 255] {
            assert!(Simulation::new(n).is_none());
        }
        let mut room = Simulation::new(8).unwrap();
        for player in 0..8 {
            let order = Order {
                player,
                building: 1 + 24 * u32::from(player),
                ..train()
            };
            room.submit(player, &order.encode()).unwrap();
            room.submit(
                player,
                &Order {
                    sequence: 2,
                    building: order.building + 1,
                    ..order
                }
                .encode(),
            )
            .unwrap();
        }
        for t in 1..=64 {
            room.step();
            for seat in &room.seats {
                assert_eq!(seat.units, [4 + u32::from(t >= 56), 2 + u32::from(t >= 64)]);
                assert_eq!(seat.stock, [1120., 550., 200., 500., 620.]);
            }
        }
    }
    #[test]
    fn full_queue_and_empty_stock_are_atomic() {
        let mut room = Simulation::new(2).unwrap();
        for sequence in 1..=8 {
            room.submit(
                0,
                &Order {
                    sequence,
                    ..train()
                }
                .encode(),
            )
            .unwrap();
        }
        let full = room.clone();
        let ninth = Order {
            sequence: 9,
            ..train()
        };
        assert_eq!(room.submit(0, &ninth.encode()), Err(Reject::Queue));
        assert_eq!(room, full);
        room.seats[0].stock[4] = 0.;
        let poor = room.clone();
        assert_eq!(
            room.submit(
                0,
                &Order {
                    building: 2,
                    ..ninth
                }
                .encode()
            ),
            Err(Reject::Stock)
        );
        assert_eq!(room, poor);
    }
}
