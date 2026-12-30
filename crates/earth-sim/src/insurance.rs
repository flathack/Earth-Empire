//! Passive insurance for free matches. AoC F132 is provisionally interpreted
//! as 10% of each paid resource, rounded down separately per lost object.
use crate::orbit::powers::Power;

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn insurance_percent(revision: u32, expansion: bool, preset: u32) -> u32 {
    if revision == 1 && Power::for_preset(expansion, preset) == Some(Power::Insurance) {
        10
    } else {
        0
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn insurance_refund(revision: u32, expansion: bool, preset: u32, paid: u32) -> u32 {
    (u64::from(paid) * u64::from(insurance_percent(revision, expansion, preset)) / 100) as u32
}

#[test]
fn only_live_insurance_refunds_whole_resources() {
    for preset in 0..=23 {
        for amount in [0, 1, 9, 10, 19, 40, 50, 225, 500, u32::MAX] {
            assert_eq!(
                insurance_refund(1, true, preset, amount),
                if preset == 5 { amount / 10 } else { 0 }
            );
            assert_eq!(insurance_refund(1, false, preset, amount), 0);
            for version in [0, 2] {
                assert_eq!(insurance_refund(version, true, preset, amount), 0);
            }
        }
    }
}
