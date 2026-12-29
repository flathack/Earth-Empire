//! Runtime effects for completed wonders, revision 1. Numerical balance is
//! provisional where the supplied manual specifies only the direction.
use crate::production::population_limit;

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn wonder_zeus(tick: u32, hp: u32, maximum: u32) -> u32 {
    if hp > 0 && hp < maximum && tick.is_multiple_of(10) {
        hp + 1
    } else {
        hp
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn wonder_ishtar(base: u32, tournament: bool) -> u32 {
    base.saturating_add(if tournament { base } else { base / 2 })
}

/// Round up on gaining the bonus, down on losing it. Switching the bonus
/// repeatedly cannot regenerate a damaged wall from rounding alone.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn wonder_scale(hp: u32, previous: u32, next: u32) -> u32 {
    if previous == 0 || hp == 0 || next == 0 {
        return 0;
    }
    let product = u64::from(hp.min(previous)) * u64::from(next);
    if next >= previous {
        product.div_ceil(u64::from(previous)) as u32
    } else {
        (product / u64::from(previous)).max(1) as u32
    }
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn wonder_babel(dx: f64, dz: f64, extra: u32) -> bool {
    extra < 2 && dx * dx + dz * dz <= 9.
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn wonder_pharos_radius() -> u32 {
    36
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn wonder_pharos(dx: f64, dz: f64) -> bool {
    let radius = f64::from(wonder_pharos_radius());
    dx * dx + dz * dz <= radius * radius
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn wonder_alexandria(hostile: bool, building: bool, complete: bool) -> bool {
    hostile && building && complete
}

/// Transfer a share once per opposing pair. Two owners cancel one another,
/// including in games where both also compete with an unprotected third seat.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn wonder_population(
    world: u32,
    seats: u32,
    owner: u32,
    holders: u32,
    rivals: u32,
) -> i32 {
    if !(2..=8).contains(&seats) || owner >= 8 || holders > 255 || rivals > 255 {
        return 0;
    }
    let others = rivals & !(1 << owner);
    let balance = if holders & (1 << owner) != 0 {
        (others & !holders).count_ones() as i32
    } else {
        -((others & holders).count_ones() as i32)
    };
    let share = (population_limit(world, seats) / 20).max(1);
    balance * share as i32
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bonuses_have_closed_boundaries_and_never_resurrect() {
        assert_eq!(wonder_zeus(9, 1, 2), 1);
        assert_eq!(wonder_zeus(10, 1, 2), 2);
        assert_eq!(wonder_zeus(10, 2, 2), 2);
        assert_eq!(wonder_zeus(10, 0, 2), 0);
        assert!(wonder_babel(3., 0., 1));
        assert!(!wonder_babel(3.01, 0., 0));
        assert!(!wonder_babel(0., 0., 2));
        assert!(wonder_pharos(0., -36.));
        assert!(!wonder_pharos(36., 0.1));
        assert!(!wonder_pharos(f64::NAN, 1.));
        assert!(!wonder_alexandria(true, true, false));
        assert!(wonder_alexandria(true, true, true));
    }

    #[test]
    fn damage_survives_repeated_gain_and_loss_of_ishtar() {
        for base in [1, 7, 100, 1501] {
            for tournament in [false, true] {
                let raised = wonder_ishtar(base, tournament);
                for hp in 0..=base {
                    assert_eq!(
                        wonder_scale(wonder_scale(hp, base, raised), raised, base),
                        hp
                    );
                }
            }
        }
    }

    #[test]
    fn colosseum_is_pairwise_and_preserves_the_world_budget() {
        for holders in 0..=255 {
            let total: i32 = (0..8)
                .map(|seat| wonder_population(100, 8, seat, holders, 255))
                .sum();
            assert_eq!(total, 0);
        }
        assert_eq!(wonder_population(0, 2, 0, 1, 2), 10);
        assert_eq!(wonder_population(0, 2, 1, 1, 1), -10);
        assert_eq!(wonder_population(0, 2, 0, 3, 2), 0);
        assert_eq!(wonder_population(0, 2, 0, 1, 0), 0);
    }
}
