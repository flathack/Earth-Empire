//! Passive Emissaries in free matches. The scenario's timed effect is separate.
use crate::orbit::powers::Power;
pub(crate) const CLOSE_RANGE: u32 = 2;

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn emissary_radius(revision: u32, expansion: bool, preset: u32) -> u32 {
    if revision == 1 && Power::for_preset(expansion, preset) == Some(Power::Emissaries) {
        // Provisional close detection distance until measured in Gold.
        CLOSE_RANGE
    } else {
        0
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn emissary_detected(radius: u32, dx: f64, dz: f64) -> bool {
    let r = f64::from(radius);
    dx * dx + dz * dz <= r * r
}

#[test]
fn only_new_expansion_emissaries_require_close_detection() {
    for revision in 0..=2 {
        for preset in 0..=23 {
            assert_eq!(emissary_radius(revision, false, preset), 0);
            assert_eq!(
                emissary_radius(revision, true, preset),
                if revision == 1 && preset == 15 { 2 } else { 0 }
            );
        }
    }
    assert!(emissary_detected(2, -2., 0.));
    assert!(!emissary_detected(2, -2., 0.001));
    assert!(!emissary_detected(2, f64::NAN, 0.));
}

// The four shared stages address both unit types. The AoC-only fifth
// stage has a single target, the regular priest.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn priest_hp_stage(revision: u32, rank: u32) -> bool {
    rank <= if revision == 1 { 4 } else { 5 }
}

#[test]
fn shared_health_stages_include_emissaries() {
    for stage in 1..=5 {
        assert!(priest_hp_stage(0, stage));
        assert_eq!(priest_hp_stage(1, stage), stage <= 4);
    }
}
