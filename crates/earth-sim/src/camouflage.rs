//! Passive Camouflage in free matches, separate from the timed orbit power.
use crate::{civilization::troop_start, orbit::powers::Power};

const REST: u32 = 100;
// The reference gives no precise delay after movement or fire.
const FADE: u32 = 5;

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn camouflage_wait(revision: u32, expansion: bool, preset: u32) -> u32 {
    if revision == 1 && Power::for_preset(expansion, preset) == Some(Power::Camouflage) {
        REST
    } else {
        0
    }
}

// Playable intersection of AoC groups 162 -> 163 -> 164 -> 23 and its links.
// Explicit siege objects matter: not every launcher or gun qualifies.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn camouflage_unit(object: u32) -> bool {
    matches!(troop_start(object), Some(12 | 26))
        || matches!(
            object,
            104 | 105 | 141 | 107 | 602 | 603 | 657 | 19 | 92 | 91 | 18 | 248 | 174
        )
}

// 0..REST accumulates uninterrupted idle ticks. REST is fully cloaked.
// Once started the reveal cannot be cancelled by immediately stopping.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn camouflage_step(state: u32, active: bool) -> u32 {
    if state >= REST + FADE - 1 {
        0
    } else if state > REST || active && state == REST {
        state + 1
    } else if active {
        0
    } else {
        (state + 1).min(REST)
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn camouflage_valid(state: u32) -> bool {
    (1..REST + FADE).contains(&state)
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn camouflage_radius(state: u32) -> u32 {
    if state >= REST && camouflage_valid(state) {
        crate::emissaries::CLOSE_RANGE
    } else {
        0
    }
}

#[test]
fn idle_reveal_and_rearm() {
    for preset in 0..=23 {
        assert_eq!(
            camouflage_wait(1, true, preset),
            if preset == 9 { 100 } else { 0 }
        );
        assert_eq!(camouflage_wait(1, false, preset), 0);
        assert_eq!(camouflage_wait(0, true, preset), 0);
    }
    let mut counter = 0;
    for _ in 1..100 {
        counter = camouflage_step(counter, false);
        assert_eq!(camouflage_radius(counter), 0);
    }
    assert_eq!(camouflage_step(counter, true), 0);
    counter = camouflage_step(counter, false);
    assert_eq!(camouflage_step(counter, false), counter);
    for elapsed in 0..5 {
        assert_eq!(camouflage_radius(counter), 2);
        counter = camouflage_step(counter, elapsed == 0);
    }
    assert_eq!(counter, 0);
    assert_eq!(camouflage_step(counter, false), 1);
    assert!(!camouflage_valid(105));
    assert_eq!(camouflage_step(u32::MAX, true), 0);
}

#[test]
fn excludes_mounted_and_unlisted_siege() {
    for id in [10, 207, 788, 104, 141, 657, 248] {
        assert!(camouflage_unit(id));
    }
    for id in [0, 11, 12, 277, 102, 144, 14, 24, 149, 103] {
        assert!(!camouflage_unit(id));
    }
}
