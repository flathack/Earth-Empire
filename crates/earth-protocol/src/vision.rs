//! Version 1 of the river and plains visibility field in JSON snapshots.
//! The wire bytes are ASCII digits, one per metre, with x varying fastest.
pub const SIDE: usize = 100;
pub const CELLS: usize = SIDE * SIDE;
pub const UNKNOWN: u8 = b'0';
pub const EXPLORED: u8 = b'1';
pub const VISIBLE: u8 = b'2';

/// Only Owner may carry private orders. Memory always refers to the frozen
/// public record, never to the entity currently occupying that location.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u8)]
pub enum Contact {
    Hidden,
    Owner,
    Public,
    Memory,
}

pub fn contact(cell: u8, own: bool, planned: bool, memory: bool) -> Contact {
    match (cell, own, planned, memory) {
        (_, true, _, false) => Contact::Owner,
        (VISIBLE, false, false, false) => Contact::Public,
        (EXPLORED, false, false, true) => Contact::Memory,
        _ => Contact::Hidden,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn memory_cannot_grant_live_access() {
        for byte in 0..=u8::MAX {
            assert_eq!(
                contact(byte, false, false, false) == Contact::Public,
                byte == VISIBLE
            );
            assert_eq!(
                contact(byte, false, false, true) == Contact::Memory,
                byte == EXPLORED
            );
            assert_eq!(contact(byte, false, true, false), Contact::Hidden);
            assert_eq!(contact(byte, true, true, false), Contact::Owner);
        }
    }
}
