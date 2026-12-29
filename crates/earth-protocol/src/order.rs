//! Exact-width production orders. Authentication belongs to the transport.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u8)]
pub enum Action {
    Train = 1,
    Cancel = 2,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct Order {
    pub rules: u8,
    pub player: u8,
    pub action: Action,
    pub sequence: u32,
    pub tick: u32,
    pub building: u32,
}

impl Order {
    pub const VERSION: u8 = 1;
    pub const LEN: usize = 16;

    pub fn encode(self) -> [u8; Self::LEN] {
        let mut bytes = [0; Self::LEN];
        bytes[..4].copy_from_slice(&[Self::VERSION, self.rules, self.player, self.action as u8]);
        bytes[4..8].copy_from_slice(&self.sequence.to_le_bytes());
        bytes[8..12].copy_from_slice(&self.tick.to_le_bytes());
        bytes[12..].copy_from_slice(&self.building.to_le_bytes());
        bytes
    }

    pub fn decode(bytes: &[u8]) -> Option<Self> {
        if bytes.len() != Self::LEN || bytes[0] != Self::VERSION {
            return None;
        }
        let word = |i| Some(u32::from_le_bytes(bytes[i..i + 4].try_into().ok()?));
        Some(Self {
            rules: bytes[1],
            player: bytes[2],
            action: match bytes[3] {
                1 => Action::Train,
                2 => Action::Cancel,
                _ => return None,
            },
            sequence: word(4)?,
            tick: word(8)?,
            building: word(12)?,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn wire_is_canonical_and_framed() {
        let packet = [1, 1, 7, 2, 4, 3, 2, 1, 255, 255, 255, 255, 25, 0, 0, 0];
        let order = Order::decode(&packet).unwrap();
        assert_eq!(order.sequence, 0x01020304);
        assert_eq!(order.tick, u32::MAX);
        assert_eq!(order.encode(), packet);
        for n in 0..packet.len() {
            assert!(Order::decode(&packet[..n]).is_none());
        }
        assert!(Order::decode(&[&packet[..], &[0]].concat()).is_none());
        for i in [0, 3] {
            let mut bad = packet;
            bad[i] = 9;
            assert!(Order::decode(&bad).is_none());
        }
    }
}
