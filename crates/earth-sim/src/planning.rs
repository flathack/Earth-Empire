//! Synchronous request and response buffer shared by AI planning phases.
use crate::terrain::sites::{Camp, Mining};
use crate::{farming::FarmPlan, projects::Construction, purchases::Market};
use serde::{Serialize, de::DeserializeOwned};
use std::cell::RefCell;

thread_local! {
    static DATA: RefCell<Vec<u8>> = const {RefCell::new(Vec::new())};
}

#[unsafe(no_mangle)]
pub extern "C" fn purchase_buffer(size: u32) -> *mut u8 {
    DATA.with_borrow_mut(|bytes| {
        if size > 0 {
            bytes.resize(size as usize, 0);
        }
        bytes.as_mut_ptr()
    })
}

pub(crate) fn decide<T: DeserializeOwned, P: Serialize>(plan: fn(&T) -> P) -> u32 {
    DATA.with_borrow_mut(|bytes| {
        let Ok(input) = serde_json::from_slice::<T>(bytes) else {
            return 0;
        };
        bytes.clear();
        if serde_json::to_writer(&mut *bytes, &plan(&input)).is_err() {
            return 0;
        }
        bytes.len() as u32
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn purchase_plan() -> u32 {
    decide(Market::plan)
}

#[unsafe(no_mangle)]
pub extern "C" fn construction_plan() -> u32 {
    decide(Construction::plan)
}

#[unsafe(no_mangle)]
pub extern "C" fn farm_plan() -> u32 {
    decide(FarmPlan::plan)
}

#[unsafe(no_mangle)]
pub extern "C" fn camp_sites() -> u32 {
    decide(Camp::sites)
}

#[unsafe(no_mangle)]
pub extern "C" fn mining_sites() -> u32 {
    decide(Mining::sites)
}
