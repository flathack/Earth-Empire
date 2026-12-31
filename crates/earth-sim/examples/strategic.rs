//! Native and Chromium-WASM parity fixture for Air Defense & Strategic Strikes (#75).
//! Only this standalone example exports the trace probe.
use earth_sim::strategic::{Airspace, CraftKind, CraftPhase, DefenseKind, GroundKind};

const STEPS: usize = 121;
type Row = [u32; 8];
type Trace = [Row; STEPS];

/// Mode 0 (EE Epoch XII): AA defense prioritizes and shoots down an incoming
/// Atomic Bomber before payload drop, while a surviving Strategic Bomber diverts
/// to a backup airfield after home-base destruction.
fn trace_ee_interception() -> Trace {
    let mut s = Airspace::new(false, 12).unwrap();
    let home = s
        .add_ground(0, GroundKind::Airfield, [-30.0, 0.0], 11000, 3.0)
        .unwrap();
    let backup = s
        .add_ground(0, GroundKind::Airfield, [-30.0, -12.0], 11000, 3.0)
        .unwrap();
    let target = s
        .add_ground(1, GroundKind::Building, [25.0, 0.0], 4000, 10.0)
        .unwrap();
    let _radar = s
        .add_ground(1, GroundKind::Building, [0.0, 0.0], 800, 20.0)
        .unwrap();
    for x in [0.0, 5.0, 10.0, 15.0] {
        s.add_defense(1, DefenseKind::Sam, [x, 4.0]).unwrap();
        s.add_defense(1, DefenseKind::Stinger, [x, -3.0]).unwrap();
    }
    let nuke = s.add_aircraft(home, CraftKind::AtomicBomber).unwrap();
    let escort = s.add_aircraft(home, CraftKind::StrategicBomber).unwrap();

    std::array::from_fn(|i| {
        if i > 0 {
            s.step();
        }
        match i {
            5 => {
                s.dispatch(nuke, [25.0, 0.0]).unwrap();
                s.dispatch(escort, [-10.0, -12.0]).unwrap();
            }
            20 => {
                s.destroy_ground(home).unwrap();
            }
            _ => {}
        }
        let b = s.craft(nuke).unwrap();
        let e = s.craft(escort).unwrap();
        [
            s.tick() as u32,
            b.hp,
            e.hp,
            u32::from(e.home == backup && e.phase == CraftPhase::Parked),
            s.aa_shots(),
            s.blasts().len() as u32,
            s.ground(target).unwrap().hp,
            u32::from(s.visible_aircraft(1, nuke)),
        ]
    })
}

/// Mode 1 (AoC Epoch XV): Radar-assisted Anti-Missile intercepts first ballistic
/// strike; Atomic Bomber bypasses the north corridor to detonate over enemy and
/// friendly units while leaving a submerged submarine unharmed.
fn trace_aoc_strategic() -> Trace {
    let mut s = Airspace::new(true, 15).unwrap();
    let base = s
        .add_ground(0, GroundKind::Airfield, [-35.0, 16.0], 11000, 3.0)
        .unwrap();
    let silo = s
        .add_ground(0, GroundKind::MissileSilo, [-40.0, 0.0], 1200, 6.0)
        .unwrap();
    let town = s
        .add_ground(1, GroundKind::Building, [30.0, 16.0], 2000, 8.0)
        .unwrap();
    let sub = s
        .add_ground(1, GroundKind::Submarine, [31.0, 16.0], 300, 6.0)
        .unwrap();
    let ally = s
        .add_ground(0, GroundKind::Infantry, [27.0, 16.0], 100, 6.0)
        .unwrap();
    let _radar = s
        .add_ground(1, GroundKind::Building, [10.0, 0.0], 600, 14.0)
        .unwrap();
    let _abm = s
        .add_defense(1, DefenseKind::AntiMissile, [24.0, 0.0])
        .unwrap();
    let bomber = s.add_aircraft(base, CraftKind::AtomicBomber).unwrap();
    let mut missile = None;

    std::array::from_fn(|i| {
        if i > 0 {
            s.step();
        }
        if i == 10 {
            missile = Some(s.launch_missile(silo, [30.0, 0.0]).unwrap());
            s.dispatch(bomber, [30.0, 16.0]).unwrap();
        }
        let intercepted = missile.is_some_and(|m| s.missile(m).unwrap().intercepted);
        [
            s.tick() as u32,
            u32::from(intercepted),
            s.intercepted_missiles(),
            s.blasts().len() as u32,
            s.ground(town).unwrap().hp,
            s.ground(sub).unwrap().hp,
            s.ground(ally).unwrap().hp,
            s.craft(bomber).unwrap().hp,
        ]
    })
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::RefCell;

    thread_local! {
        static OUT: RefCell<Trace> = const { RefCell::new([[0; 8]; STEPS]) };
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn strategic_trace(mode: u32) -> *const u32 {
        OUT.with_borrow_mut(|out| {
            *out = if mode == 0 {
                trace_ee_interception()
            } else {
                trace_aoc_strategic()
            };
            out.as_ptr().cast()
        })
    }
}

#[cfg(not(target_arch = "wasm32"))]
fn main() {
    for trace in [trace_ee_interception(), trace_aoc_strategic()] {
        print!("[");
        for (i, row) in trace.iter().enumerate() {
            if i > 0 {
                print!(",");
            }
            print!(
                "[{},{},{},{},{},{},{},{}]",
                row[0], row[1], row[2], row[3], row[4], row[5], row[6], row[7]
            );
        }
        println!("]");
    }
}

#[cfg(target_arch = "wasm32")]
fn main() {}
