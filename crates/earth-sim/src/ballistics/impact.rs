//! Apply an eligible impact after the current armor and morale are known.
use super::after_blast;
use crate::{faith::fire_clock, flaming::flaming_ignites};

#[derive(Clone, Copy)]
pub struct Ignition {
    pub burning: bool,
    pub fire_class: u32,
    pub seed: u32,
    pub launch_tick: u32,
    pub shooter: u32,
    pub target: u32,
}

#[derive(Debug, PartialEq)]
pub struct Effect {
    pub hp: u32,
    /// Zero leaves the current fire clock untouched.
    pub new_fire: u32,
}

pub fn apply(hp: u32, points: u32, divisor: u32, fire: Option<Ignition>) -> Option<Effect> {
    if points == 0 || divisor == 0 {
        return None;
    }
    let hp = after_blast(hp, points, divisor);
    let ignite = hp > 0
        && fire.is_some_and(|f| {
            !f.burning
                && f.fire_class == 1
                && flaming_ignites(f.seed, f.launch_tick, f.shooter, f.target)
        });
    Some(Effect {
        hp,
        new_fire: if ignite { fire_clock() } else { 0 },
    })
}

#[cfg(target_arch = "wasm32")]
#[unsafe(no_mangle)]
pub extern "C" fn impact_apply(
    hp: u32,
    points: u32,
    divisor: u32,
    flaming: bool,
    burning: bool,
    fire_class: u32,
    seed: u32,
    launch_tick: u32,
    shooter: u32,
    target: u32,
) -> *const u32 {
    use std::cell::Cell;
    thread_local! {static OUT:Cell<[u32;2]>=const{Cell::new([0;2])};}
    let fire = flaming.then_some(Ignition {
        burning,
        fire_class,
        seed,
        launch_tick,
        shooter,
        target,
    });
    let Some(result) = apply(hp, points, divisor, fire) else {
        return std::ptr::null();
    };
    OUT.with(|out| {
        out.set([result.hp, result.new_fire]);
        out.as_ptr().cast()
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_a_surviving_target_can_catch_fire() {
        let launch_tick = (1..=1000).find(|&t| flaming_ignites(42, t, 3, 4)).unwrap();
        let ignition = Ignition {
            burning: false,
            fire_class: 1,
            seed: 42,
            launch_tick,
            shooter: 3,
            target: 4,
        };
        let fire = Some(ignition);
        let already_burning = Some(Ignition {
            burning: true,
            ..ignition
        });
        let boat = Some(Ignition {
            fire_class: 3,
            ..ignition
        });
        for ineligible in [already_burning, boat] {
            assert_eq!(
                apply(7, 5, 1, ineligible),
                Some(Effect { hp: 2, new_fire: 0 })
            );
        }
        assert_eq!(apply(7, 0, 1, fire), None);
        assert_eq!(apply(7, 9, 0, fire), None);
        assert_eq!(apply(7, 9, 1, fire), Some(Effect { hp: 0, new_fire: 0 }));
        assert_eq!(apply(7, 9, 2, None), Some(Effect { hp: 2, new_fire: 0 }));
        assert_eq!(
            apply(7, 5, 1, fire),
            Some(Effect {
                hp: 2,
                new_fire: fire_clock()
            })
        );
    }
}
