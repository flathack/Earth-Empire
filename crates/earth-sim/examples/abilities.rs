//! Native and browser parity fixture. Only the example exports the probe.
use earth_sim::abilities::{Disaster, Encounter, Order::*, Role::*};
use earth_sim::damage::{Hit, Rounding};

const STEPS: usize = 121;
type Trace = [[u32; 6]; STEPS];

fn trace(expansion: bool, quake: bool) -> Trace {
    let mut b = Encounter::new(expansion, if expansion { 15 } else { 14 }, 10).unwrap();
    let soldier = b.add(0, Infantry, [0., 0.], 100).unwrap();
    b.add(0, Warrior, [-8., 0.], 100).unwrap();
    let medic = b.add(0, Strategist, [-6., 0.], 80).unwrap();
    let leader = b.add(1, Strategist, [8., 0.], 80).unwrap();
    let priest = b.add(0, Priest, [32., 0.], 60).unwrap();
    let target = b.add(1, Infantry, [40., 0.], 60).unwrap();
    let school = b.add(1, University, [49., 0.], 1000).unwrap();
    let prophet = b.add(0, Prophet, [64., 0.], 60).unwrap();
    let disaster = if quake {
        Disaster::Quake
    } else {
        Disaster::Storm
    };
    let impact = b.add(1, Infantry, [85., 0.], 100).unwrap();
    let temple = b.add(1, Temple, [93., 0.], 500).unwrap();
    let hit = Hit {
        attack: 20.,
        armor: 0.,
        weapon: 0,
        target_weapon: 0,
        family_percent: 100,
        morale: 0.,
        morale_limit: 10.,
        rounding: Rounding::Nearest,
        height_probe: None,
        status_probe: false,
        computer_percent: 100,
    };
    b.strike(soldier, hit, 1).unwrap();
    b.order(medic, Heal(soldier)).unwrap();
    b.order(leader, Cry).unwrap();
    b.order(priest, Convert(target)).unwrap();
    b.order(prophet, Invoke(disaster, [80., 0.])).unwrap();
    std::array::from_fn(|i| {
        if i > 0 {
            b.step()
        }
        match i {
            5 => {
                b.strike(soldier, hit, 1).unwrap();
            }
            10 => {
                b.hurt(temple, 500).unwrap();
            }
            29 => b.extend_ward(1).unwrap(),
            30 => {
                b.hurt(school, 1000).unwrap();
            }
            90 => b.order(priest, Convert(target)).unwrap(),
            _ => {}
        }
        [
            b.tick() as u32,
            b.get(soldier).unwrap().hp,
            b.morale(soldier, 1).unwrap(),
            b.get(target).unwrap().owner as u32,
            b.get(prophet).unwrap().power,
            b.get(impact).unwrap().hp,
        ]
    })
}

#[cfg(target_arch = "wasm32")]
#[unsafe(no_mangle)]
pub extern "C" fn ability_trace(expansion: bool, quake: bool) -> *const u32 {
    thread_local! {static OUTPUT:std::cell::RefCell<Trace>=const{std::cell::RefCell::new([[0;6];STEPS])};}
    OUTPUT.with_borrow_mut(|out| {
        *out = trace(expansion, quake);
        out.as_ptr().cast()
    })
}

fn main() {
    for expansion in [false, true] {
        for quake in [false, true] {
            println!("{:?}", trace(expansion, quake))
        }
    }
}
