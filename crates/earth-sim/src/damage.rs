//! Combat profiles and direct-hit arithmetic. The host supplies roster power and visibility.
//! The default tie rule is provisional until a complete match is measured.
pub mod profile;

/// Select the percentage before armor, morale and rounding. Mounted and
/// artillery profiles have their own rules, including target-specific overrides.
/// A field gun and an infantry unit may share the same attack class.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn damage_percent(
    class: u32,
    family: u32,
    target: u32,
    field_gun: bool,
    expansion: bool,
) -> u32 {
    if class == 12 || family == 5 {
        return match (class, family) {
            (12 | 40, 5) => 125,
            (41, 5) => 45,
            (50, 5) => 75,
            (7 | 15 | 58, 5) | (12, 16 | 24) => 100,
            (62 | 64, 5) | (12, 57) if expansion => 100,
            (12, 20 | 42) => 140,
            (12, 33) => 150,
            _ => 0,
        };
    }
    if family == 7 || class == 18 {
        return crate::submarine::percent(class, family, expansion);
    }
    if matches!(family, 41 | 48 | 14 | 19) || matches!(class, 13 | 16 | 42) {
        return crate::stable::stable_percent(class, family);
    }
    if field_gun || matches!(class, 6 | 10) || matches!(family, 4 | 11 | 53) {
        return crate::gunnery::gun_percent(class, family, target);
    }
    match (family, class) {
        (30, _) => crate::siege::ram_incoming(class),
        (_, 7) => 0,
        (3, 19) => 100,
        (_, 19) => 0,
        (3, 0 | 50 | 52 | 55 | 56 | 57) => 50,
        (3, 2 | 14 | 21 | 25 | 54) => 20,
        (3, 17 | 43 | 46 | 48 | 49 | 53) => 33,
        (3, 32) => 10,
        (3, 38) => 25,
        (3, 45) => 150,
        (6, 2) => 300,
        (6, 14 | 32) => 75,
        (6, 39) => 1200,
        (8, 2 | 4 | 26 | 27) => 150,
        (8, 3 | 6 | 22 | 40 | 41 | 42 | 54 | 58) => 50,
        (8, 9 | 11 | 12 | 18 | 36 | 37) => 0,
        (8, 21) => 85,
        (8, 25 | 35) => 75,
        (8, 31) => 250,
        (8, 32) => 90,
        (8, 33) => 200,
        (8, 39) => 300,
        (9, 8 | 9 | 12 | 20 | 36 | 37 | 51) => 0,
        (9, 16) => 44,
        (9, 40) => 190,
        (9, 41) => 75,
        (10, 2 | 46) => 300,
        (10, 25) => 175,
        (10, 39) => 1200,
        (10, 48) => 80,
        (10, 53) => 60,
        (10, 54) => 135,
        (12, 2) => 300,
        (12, 14 | 32 | 55) => 90,
        (12, 25) => 175,
        (12, 39) => 1200,
        (12, 48 | 54) => 85,
        (12, 49) => 150,
        (12, 53) => 70,
        (13, 2 | 14) => 300,
        (13, 25 | 32 | 43) => 175,
        (13, 39) => 1200,
        (13, 48 | 49) => 150,
        (13, 55) => 125,
        (15, 2) => 350,
        (15, 17) => 220,
        (15, 38) => 125,
        (15, 48 | 49) => 150,
        (15, 53) => 140,
        (17, 1 | 9 | 11 | 12 | 18 | 36 | 37 | 40 | 41 | 47) => 0,
        (17, 23) => 150,
        (17, 27) => 44,
        (23, 2) => 300,
        (23, 25) => 175,
        (23, 39) => 1200,
        (23, 49) => 200,
        (29, 39) => 1200,
        (29, 43) => 250,
        (29, 46) => 400,
        (31, 1 | 34) => 30,
        (31, 2 | 5) => 150,
        (31, 4 | 33) => 33,
        (31, 10) => 70,
        (31, 35) => 75,
        (31, 44) => 12,
        (31, 49) => 125,
        (32, 2) => 200,
        (36, 17 | 46 | 48) => 200,
        (36, 25) => 50,
        (36, 38 | 39) => 300,
        (36, 49) => 125,
        (38, 2) => 210,
        (38, 14 | 32 | 52) => 50,
        (38, 39) => 1200,
        (38, 57) => 150,
        (39, 3 | 23 | 26 | 28 | 29) => 200,
        (39, 6) => 135,
        (39, 14) => 33,
        (39, 16) => 150,
        (39, 21 | 22 | 39 | 44 | 54) => 20,
        (40, 2) => 300,
        (40, 14) => 170,
        (40, 25) => 175,
        (40, 39) => 1200,
        (40, 43) => 125,
        (40, 54) => 140,
        (45, 2) => 300,
        (45, 14) => 150,
        (45, 21 | 54) => 15,
        (45, 25 | 32) => 175,
        (45, 39) => 1200,
        (45, 49) => 200,
        (49, 43 | 48 | 49 | 53) => 200,
        (49, 46) => 300,
        (52, 2) => 300,
        (52, 14) => 80,
        (52, 25) => 175,
        (52, 39) => 1200,
        (52, 49) => 200,
        (54, 43) => 250,
        (54, 46) => 400,
        (54, 49) => 175,
        _ => 100,
    }
}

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
    pub fn after_morale(self, direct: f64, levels: f64) -> f64 {
        direct - self.apply(direct * levels / 10.)
    }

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
        self.rounding.after_morale(direct, levels)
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

#[cfg(test)]
mod matrix_tests {
    use super::*;
    #[test]
    fn exclusions_and_special_profiles_take_precedence() {
        assert_eq!(damage_percent(7, 5, 5, false, false), 100);
        assert_eq!(damage_percent(7, 3, 34, false, false), 0);
        assert_eq!(damage_percent(19, 3, 34, false, false), 100);
        assert_eq!(damage_percent(19, 9, 108, false, false), 0);
        assert_eq!(damage_percent(2, 14, 0, false, false), 350);
        assert_eq!(damage_percent(45, 4, 0, true, false), 50);
        assert_eq!(damage_percent(39, 12, 28, false, false), 1200);
        assert_eq!(damage_percent(1, 9, 108, false, false), 100);
    }
}
