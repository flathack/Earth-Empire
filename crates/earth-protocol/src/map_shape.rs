//! Versioned map shape selection shared by lobby, protocol, simulation and saves.
//! Legacy saves and scenarios omit the shape field and remain rectangular.
//! Spherical planets stay unplayable until simulation and browser integration are complete.

pub const VERSION: u32 = 1;

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum MapShape {
    Rectangle = 0,
    Globe = 1,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum MapKind {
    River = 0,
    Plains = 1,
    Generated = 2,
}

impl MapKind {
    pub fn decode(code: u32) -> Option<Self> {
        match code {
            0 => Some(Self::River),
            1 => Some(Self::Plains),
            2 => Some(Self::Generated),
            _ => None,
        }
    }
}

impl MapShape {
    /// Target Release 1 default once spherical matches are playable end to end.
    pub const RELEASE_DEFAULT: Self = Self::Globe;
    /// Legacy saves, replays and fixed scenarios without an explicit shape.
    pub const LEGACY_DEFAULT: Self = Self::Rectangle;

    pub fn decode(code: u32) -> Option<Self> {
        match code {
            0 => Some(Self::Rectangle),
            1 => Some(Self::Globe),
            _ => None,
        }
    }

    pub fn from_optional(code: Option<u32>) -> Option<Self> {
        match code {
            None => Some(Self::LEGACY_DEFAULT),
            Some(value) => Self::decode(value),
        }
    }

    /// Only release shapes backed by playable simulation and rendering.
    pub fn playable(self) -> bool {
        matches!(self, Self::Rectangle)
    }

    /// Fixed river and plains layouts remain rectangular. Free generated maps
    /// separate shape from landscape, size, rule profile and seed.
    pub fn allowed_for(self, kind: MapKind, playable_only: bool) -> bool {
        if playable_only && !self.playable() {
            return false;
        }
        match kind {
            MapKind::River | MapKind::Plains => matches!(self, Self::Rectangle),
            MapKind::Generated => true,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn missing_shape_stays_rectangular_and_unknown_codes_fail() {
        assert_eq!(MapShape::from_optional(None), Some(MapShape::Rectangle));
        assert_eq!(MapShape::from_optional(Some(0)), Some(MapShape::Rectangle));
        assert_eq!(MapShape::from_optional(Some(1)), Some(MapShape::Globe));
        for bad in [2, 3, u32::MAX] {
            assert_eq!(MapShape::decode(bad), None);
            assert_eq!(MapShape::from_optional(Some(bad)), None);
        }
        assert_eq!(MapShape::RELEASE_DEFAULT, MapShape::Globe);
        assert_eq!(MapShape::LEGACY_DEFAULT, MapShape::Rectangle);
    }

    #[test]
    fn globe_stays_gated_for_live_matches_while_protocol_distinguishes_map_kinds() {
        assert!(MapShape::Rectangle.playable());
        assert!(!MapShape::Globe.playable());

        for kind in [MapKind::River, MapKind::Plains, MapKind::Generated] {
            assert!(MapShape::Rectangle.allowed_for(kind, true));
            assert!(MapShape::Rectangle.allowed_for(kind, false));
            assert!(!MapShape::Globe.allowed_for(kind, true));
            assert_eq!(
                MapShape::Globe.allowed_for(kind, false),
                kind == MapKind::Generated
            );
        }
    }
}
