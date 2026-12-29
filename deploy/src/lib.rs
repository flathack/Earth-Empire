// The deployment protocol is independent of the simulation and save versions.
// A server can support an interval of client versions during a rolling update.
pub const VERSION: u32 = 1;

#[unsafe(no_mangle)]
pub extern "C" fn compatible(first: u32, last: u32) -> bool {
    first <= VERSION && VERSION <= last
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accept_only_a_range_containing_this_client() {
        assert!(compatible(VERSION, VERSION));
        assert!(compatible(VERSION, VERSION + 1));
        assert!(!compatible(VERSION + 1, VERSION + 2));
        assert!(!compatible(2, 1));
        assert!(!compatible(0, 0));
    }
}
