//! Which contacts must remain visible after accepting an order?
use earth_protocol::vision::Contact;

const OBJECT: u8 = 1;
const TRACK: u8 = 2;
const WARD: u8 = 4;

// Indices in the shared disaster list. Legacy storms aim at coordinates.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn targeted_spell(faith: u32, spell: i32) -> bool {
    spell == 5 || (spell == 0 && faith >= 7)
}

/// Order tags are local to the host adapter, never stored in saves.
/// Wards are checked against known temples on submission. Resolution checks
/// actual temples separately, so a hidden ward cannot leak via rejection.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn target_policy(
    order: u8,
    faith: u32,
    spell: i32,
    has_target: bool,
    hunting: bool,
) -> u8 {
    match order {
        1..=5 => OBJECT | TRACK, // attack, conscript, heal, cry, convert
        6 => OBJECT | if hunting { TRACK } else { 0 }, // gather
        7 if has_target => OBJECT, // rally
        8 => {
            let aim = if targeted_spell(faith, spell) {
                OBJECT | TRACK
            } else {
                0
            };
            aim | if faith >= 8 { WARD } else { 0 }
        }
        _ => 0,
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn target_visible(contact: u8, concealed: bool, wonder: bool) -> bool {
    !concealed && (contact == Contact::Public as u8 || wonder)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_live_prey_requires_tracking_after_gather_starts() {
        for tag in 1..=5 {
            assert_eq!(target_policy(tag, 0, -1, false, false), OBJECT | TRACK);
        }
        assert_eq!(target_policy(6, 0, -1, true, true), OBJECT | TRACK);
        assert_eq!(target_policy(6, 0, -1, true, false), OBJECT);
        assert_eq!(target_policy(7, 0, -1, true, true), OBJECT);
        assert_eq!(target_policy(7, 0, -1, false, false), 0);
    }

    #[test]
    fn legacy_storm_and_ward_revisions_are_independent() {
        for (faith, storm, plague, quake) in [(6, 0, 3, 0), (7, 3, 3, 0), (8, 7, 7, 4)] {
            for (spell, expected) in [(0, storm), (5, plague), (1, quake)] {
                assert_eq!(target_policy(8, faith, spell, true, false), expected);
            }
        }
    }

    #[test]
    fn concealment_overrides_both_sources_of_sight() {
        for contact in [Contact::Hidden, Contact::Public, Contact::Memory] {
            assert_eq!(
                target_visible(contact as u8, false, false),
                contact == Contact::Public
            );
            assert!(target_visible(contact as u8, false, true));
            for wonder in [true, false] {
                assert!(!target_visible(contact as u8, true, wonder));
            }
        }
    }
}
