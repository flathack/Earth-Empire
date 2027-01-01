//! Shared request formats for native and WebAssembly builds.
#![forbid(unsafe_code)]
pub mod map_shape;
pub mod order;
pub mod save;
pub mod vision;
pub use map_shape::{MapKind, MapShape};

/// Start a plains layout. One seat is valid for generation and replay tests.
/// A multiplayer lobby separately enforces the minimum number of players.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct MapRequest {
    pub seats: u32,
    pub seed: u32,
}

impl MapRequest {
    /// Wire format version, independent of the map generator version.
    pub const VERSION: u8 = 1;

    pub fn new(seats: u32, seed: u32) -> Option<Self> {
        (1..=8).contains(&seats).then_some(Self { seats, seed })
    }

    /// One version byte, one seat count byte and a little-endian 32-bit seed.
    /// Check public fields again before narrowing the seat count.
    pub fn encode(self) -> Option<[u8; 6]> {
        let request = Self::new(self.seats, self.seed)?;
        let [a, b, c, d] = request.seed.to_le_bytes();
        Some([Self::VERSION, request.seats as u8, a, b, c, d])
    }

    /// Accept exactly one complete request, rejecting trailing bytes.
    pub fn decode(bytes: &[u8]) -> Option<Self> {
        let &[Self::VERSION, seats, a, b, c, d] = bytes else {
            return None;
        };
        Self::new(u32::from(seats), u32::from_le_bytes([a, b, c, d]))
    }
}

#[cfg(test)]
mod tests {
    use super::MapRequest;

    #[test]
    fn version_one_has_stable_byte_order() {
        let wire = [1, 8, 0x78, 0x56, 0x34, 0x12];
        let request = MapRequest::new(8, 0x1234_5678).unwrap();
        assert_eq!(request.encode(), Some(wire));
        assert_eq!(MapRequest::decode(&wire), Some(request));
    }

    #[test]
    fn all_seats_preserve_unsigned_seed_boundaries() {
        for seats in 1..=8 {
            for seed in [0, 42, 1 << 31, u32::MAX] {
                let request = MapRequest::new(seats, seed).unwrap();
                assert_eq!(
                    MapRequest::decode(&request.encode().unwrap()),
                    Some(request)
                );
            }
        }
    }

    #[test]
    fn invalid_seats_cannot_wrap_to_a_valid_byte() {
        for seats in [0, 9, 255, 257, u32::MAX] {
            assert_eq!(MapRequest::new(seats, 0), None);
            assert_eq!(MapRequest { seats, seed: 0 }.encode(), None);
        }
        for seats in [0, 9, 255] {
            assert_eq!(MapRequest::decode(&[1, seats, 0, 0, 0, 0]), None);
        }
    }

    #[test]
    fn invalid_length_or_version_is_rejected() {
        let bytes = [1, 2, 0, 0, 0, 0, 0];
        for len in [0, 1, 2, 3, 4, 5, 7] {
            assert_eq!(MapRequest::decode(&bytes[..len]), None);
        }
        for version in [0, 2, 255] {
            assert_eq!(MapRequest::decode(&[version, 2, 0, 0, 0, 0]), None);
        }
    }
}
