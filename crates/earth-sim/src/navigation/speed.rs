//! Land movement in metres per simulation tick. The active replay revisions
//! decide which catalogue values and bonuses participate in a given match.
use crate::{
    attributes::attribute_value,
    civilization::{civ_citizen_speed, civ_faith, civ_troop_stat_full},
    faith::faith_speed,
    siege::siege_speed,
    stable::stable_field,
};

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn land_citizen_speed(medicine: bool, low: u32, rank: u32) -> f64 {
    if medicine {
        civ_citizen_speed(low, rank)
    } else {
        0.36
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn land_faith_speed(prophet: bool, rank: u32, high: u32, third: u32) -> f64 {
    civ_faith(high, third, prophet, 2, faith_speed(prophet, rank))
}

/// None means no attribute purchases anywhere on the player's roster.
/// Some(0) means the feature is active but this line has no improvements.
pub fn troop_speed(
    object: u32,
    siege: u32,
    improvements: Option<u32>,
    civilization: u32,
    mask: [u32; 4],
) -> f64 {
    let cavalry = stable_field(object, 9);
    let machine = siege_speed(object);
    let base = if cavalry > 0. {
        cavalry
    } else if machine > 0. && (siege >= 4 || civilization >= 4 || improvements.is_some()) {
        machine
    } else {
        0.45
    };
    let trained = attribute_value(object, improvements.unwrap_or(0), 2, base);
    if civilization < 4 {
        return trained;
    }
    let [low, high, third, fourth] = mask;
    civ_troop_stat_full(low, high, third, fourth, object, 2, trained)
}

#[cfg(target_arch = "wasm32")]
#[unsafe(no_mangle)]
pub extern "C" fn land_troop_speed(
    object: u32,
    siege: u32,
    purchased: bool,
    levels: u32,
    civilization: u32,
    low: u32,
    high: u32,
    third: u32,
    fourth: u32,
) -> f64 {
    troop_speed(
        object,
        siege,
        purchased.then_some(levels),
        civilization,
        [low, high, third, fourth],
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn old_machines_switch_on_the_first_purchase_even_in_another_line() {
        let speed = |revision, levels, civ| troop_speed(104, revision, levels, civ, [0; 4]);
        assert_eq!(speed(3, None, 3), 0.45);
        assert_eq!(speed(3, Some(0), 3), 0.2);
        assert_eq!(speed(3, None, 4), 0.2);
        assert_eq!(speed(4, None, 0), 0.2);
        assert_eq!(troop_speed(136, 0, None, 0, [0; 4]), 0.8);
        assert_eq!(troop_speed(13, 0, None, 0, [0; 4]), 0.5);
    }

    #[test]
    fn research_and_bonuses_keep_their_own_revision_gates() {
        assert_eq!(land_citizen_speed(false, u32::MAX, 4), 0.36);
        assert!(land_citizen_speed(true, 1 << 11, 4) > land_citizen_speed(true, 0, 4));
        assert!(land_faith_speed(false, 2, 1 << 29, 0) > faith_speed(false, 2));
        assert!(land_faith_speed(true, 2, 0, 1 << 2) > faith_speed(true, 2));
        let mask = [0, 0, 0, 1];
        let trained = troop_speed(137, 0, Some(2 << 4), 3, mask);
        assert!(trained > 0.8);
        assert!(troop_speed(137, 0, Some(2 << 4), 4, mask) > trained);
    }
}
