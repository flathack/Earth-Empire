//! Direct-hit arithmetic. Catalogue lookups and visibility stay on the host.
//! The default tie rule is provisional until a complete match is measured.

#[derive(Clone, Copy, Debug, Default)]
#[repr(u32)]
pub enum Rounding {
    #[default]
    Nearest = 0,
    Up,
    Down,
    Truncate,
}

impl Rounding {
    fn apply(self, value: f64) -> f64 {
        match self {
            Self::Nearest => value.round_ties_even(),
            Self::Up => value.ceil(),
            Self::Down => value.floor(),
            Self::Truncate => value.trunc(),
        }
    }
}

#[derive(Clone, Copy, Debug)]
pub struct Hit {
    pub attack: f64,
    pub armor: f64,
    pub weapon: u8,
    pub target_weapon: u8,
    pub family_percent: u32,
    pub morale: f64,
    pub morale_limit: f64,
    pub rounding: Rounding,
    /// Class 5 measurement only. Ordinary map height is not a class marker.
    pub height_probe: Option<f64>,
    /// Isolated expansion probe. No automatic activation in game orders.
    pub status_probe: bool,
    pub computer_percent: u32,
}

impl Hit {
    pub fn damage(self) -> f64 {
        if self.family_percent == 0
            || self.attack <= 0.
            || self.weapon > 5
            || self.target_weapon > 5
            || ![self.attack, self.armor, self.morale, self.morale_limit]
                .into_iter()
                .all(f64::is_finite)
        {
            return 0.;
        }
        // Shock beats arrow, arrow beats pierce, pierce beats shock.
        let bonus = match (self.weapon, self.target_weapon) {
            (0, 1) | (1, 2) | (2, 0) => 1.5,
            _ => 1.,
        };
        let mut hit = self.attack * bonus * f64::from(self.family_percent) / 100.;
        if self.status_probe {
            hit *= 1.5;
        }
        hit -= self.armor;
        if let Some(height) = self.height_probe {
            if height >= 0.82 {
                hit *= 1.5;
            } else if height <= -0.41 {
                hit *= 0.8;
            }
        }
        if self.computer_percent != 100 {
            hit = hit * f64::from(self.computer_percent) / 100.;
        }
        if !hit.is_finite() {
            return 0.;
        }
        let direct = self.rounding.apply(hit).max(1.);
        let levels = self.morale.min(self.morale_limit).clamp(0., 10.).trunc();
        direct - self.rounding.apply(direct * levels / 10.)
    }
}

#[cfg(target_arch = "wasm32")]
fn mode(value: u32) -> Rounding {
    match value {
        1 => Rounding::Up,
        2 => Rounding::Down,
        3 => Rounding::Truncate,
        _ => Rounding::Nearest,
    }
}

#[cfg(target_arch = "wasm32")]
#[unsafe(no_mangle)]
pub extern "C" fn damage_round(value: f64, rounding: u32) -> f64 {
    mode(rounding).apply(value)
}

#[cfg(target_arch = "wasm32")]
#[unsafe(no_mangle)]
pub extern "C" fn direct_damage(
    attack: f64,
    armor: f64,
    weapon: u32,
    target_weapon: u32,
    family_percent: u32,
    morale: f64,
    morale_limit: f64,
    rounding: u32,
    height: f64,
    status_probe: bool,
    computer_percent: u32,
) -> f64 {
    let (Ok(weapon), Ok(target_weapon)) = (u8::try_from(weapon), u8::try_from(target_weapon))
    else {
        return 0.;
    };
    Hit {
        attack,
        armor,
        weapon,
        target_weapon,
        family_percent,
        morale,
        morale_limit,
        rounding: mode(rounding),
        height_probe: height.is_finite().then_some(height),
        status_probe,
        computer_percent,
    }
    .damage()
}

#[cfg(test)]
mod tests {
    use super::*;
    const SPEAR: Hit = Hit {
        attack: 15.,
        armor: 0.,
        weapon: 2,
        target_weapon: 0,
        family_percent: 100,
        morale: 0.,
        morale_limit: 10.,
        rounding: Rounding::Nearest,
        height_probe: None,
        status_probe: false,
        computer_percent: 100,
    };
    #[test]
    fn halves_and_morale_round_independently() {
        assert_eq!(SPEAR.damage(), 22.);
        assert_eq!(
            Hit {
                rounding: Rounding::Up,
                ..SPEAR
            }
            .damage(),
            23.
        );
        assert_eq!(
            Hit {
                attack: 17.,
                ..SPEAR
            }
            .damage(),
            26.
        );
        let plain = Hit {
            weapon: 0,
            attack: 45.,
            morale: 5.,
            ..SPEAR
        };
        assert_eq!(plain.damage(), 23.);
        assert_eq!(
            Hit {
                attack: 20.,
                morale_limit: 3.,
                ..plain
            }
            .damage(),
            14.
        );
    }
    #[test]
    fn excluded_targets_skip_the_minimum() {
        let armored = Hit {
            armor: 1000.,
            ..SPEAR
        };
        assert_eq!(armored.damage(), 1.);
        assert_eq!(
            Hit {
                family_percent: 0,
                ..armored
            }
            .damage(),
            0.
        );
        assert_eq!(
            Hit {
                morale: 10.,
                ..armored
            }
            .damage(),
            0.
        );
        assert_eq!(
            Hit {
                attack: f64::NAN,
                ..SPEAR
            }
            .damage(),
            0.
        );
    }
    #[test]
    fn status_before_armor_and_height_after() {
        let hit = Hit {
            weapon: 0,
            attack: 20.,
            family_percent: 150,
            armor: 2.,
            ..SPEAR
        };
        assert_eq!(hit.damage(), 28.);
        assert_eq!(
            Hit {
                status_probe: true,
                ..hit
            }
            .damage(),
            43.
        );
        assert_eq!(
            Hit {
                height_probe: Some(0.82),
                ..hit
            }
            .damage(),
            42.
        );
        assert_eq!(
            Hit {
                height_probe: Some(-0.41),
                ..hit
            }
            .damage(),
            22.
        );
        assert_eq!(
            Hit {
                computer_percent: 66,
                ..hit
            }
            .damage(),
            18.
        );
    }
}
