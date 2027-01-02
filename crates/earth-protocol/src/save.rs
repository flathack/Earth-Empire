//! Versioned save policy shared by the native server and WASM adapter.
//! Version 1 has implicit component revisions. Version 2 makes them explicit
//! outside the simulation, keeping historic replay checksums unchanged.
pub const VERSION: u32 = 2;
pub const INTERVAL: u32 = 100;
pub const SLOTS: u32 = 3;
pub const MAX_TICK: u64 = (1_u64 << 53) - 1;

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Component {
    Movement,
    Construction,
    Harvest,
    Hunting,
    Fishing,
    Map,
    Ballistics,
    Transport,
    Foraging,
    Shipyard,
    Attributes,
    Ward,
    Medicine,
    Faith,
    Scenario,
    Diplomacy,
    Wonders,
    Forts,
    Heroes,
    Siege,
    Navy,
    Stable,
    ContactVision,
    MarchRouting,
    Volley,
    Submarines,
    Aviation,
    ShoreSites,
    Housing,
    MapShape,
    FootPace,
}

impl Component {
    pub fn compatible(self, current: Option<u32>, initial: Option<u32>) -> bool {
        let latest = match self {
            Self::Movement | Self::Housing => 8,
            Self::Navy | Self::Stable | Self::MarchRouting | Self::Construction => 3,
            Self::Submarines | Self::Scenario | Self::Forts | Self::Aviation => 4,
            Self::Transport => 6,
            Self::Fishing | Self::ShoreSites => 7,
            Self::Heroes | Self::Siege => 5,
            Self::Faith => 8,
            Self::FootPace
            | Self::Volley
            | Self::Wonders
            | Self::Harvest
            | Self::Attributes
            | Self::Ballistics => 2,
            _ => 1,
        };
        current == initial && current.is_none_or(|v| (1..=latest).contains(&v))
    }
}

/// A manual save must never displace a periodic recovery point.
pub fn autosave_slot(tick: u64) -> Option<u32> {
    let interval = u64::from(INTERVAL);
    if tick == 0 || tick > MAX_TICK || !tick.is_multiple_of(interval) {
        return None;
    }
    Some(((tick / interval - 1) % u64::from(SLOTS)) as u32 + 1)
}

pub fn accepts_tick(previous: u64, tick: u64, end: u64, strict: bool) -> bool {
    previous <= tick && (!strict || previous != tick) && tick <= end && end <= MAX_TICK
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn old_revisions_are_not_promoted() {
        for component in [
            Component::Movement,
            Component::Construction,
            Component::Harvest,
            Component::Hunting,
            Component::Fishing,
            Component::Map,
            Component::Ballistics,
            Component::Transport,
            Component::Foraging,
            Component::Shipyard,
            Component::Attributes,
            Component::Ward,
            Component::Medicine,
            Component::Faith,
            Component::Scenario,
            Component::Diplomacy,
            Component::Wonders,
            Component::Forts,
            Component::Heroes,
            Component::Siege,
            Component::Navy,
            Component::Stable,
            Component::ContactVision,
            Component::MarchRouting,
            Component::Volley,
            Component::Submarines,
            Component::Aviation,
            Component::ShoreSites,
            Component::Housing,
            Component::MapShape,
            Component::FootPace,
        ] {
            assert!(component.compatible(None, None));
            assert!(component.compatible(Some(1), Some(1)));
            assert!(!component.compatible(Some(0), Some(0)));
            assert!(!component.compatible(Some(1), None));
            assert!(!component.compatible(Some(9), Some(9)));
        }
        assert!(Component::Housing.compatible(Some(7), Some(7)));
        assert!(!Component::Housing.compatible(Some(7), Some(6)));
        assert!(Component::Housing.compatible(Some(8), Some(8)));
        assert!(!Component::Housing.compatible(Some(8), Some(7)));
        assert!(Component::MapShape.compatible(Some(1), Some(1)));
        assert!(!Component::MapShape.compatible(Some(1), None));
        assert!(!Component::MapShape.compatible(Some(2), Some(2)));
        assert!(Component::Wonders.compatible(Some(2), Some(2)));
        assert!(!Component::Wonders.compatible(Some(2), Some(1)));
        assert!(!Component::Wonders.compatible(Some(3), Some(3)));
        assert!(Component::Heroes.compatible(Some(5), Some(5)));
        assert!(!Component::Heroes.compatible(Some(5), Some(4)));
        assert!(!Component::Heroes.compatible(Some(6), Some(6)));
        assert!(Component::Movement.compatible(Some(5), Some(5)));
        assert!(Component::Movement.compatible(Some(6), Some(6)));
        assert!(Component::Movement.compatible(Some(7), Some(7)));
        assert!(Component::Movement.compatible(Some(8), Some(8)));
        assert!(!Component::Movement.compatible(Some(9), Some(9)));
        assert!(!Component::Movement.compatible(Some(6), Some(5)));
        assert!(Component::Ballistics.compatible(Some(2), Some(2)));
        assert!(!Component::Ballistics.compatible(Some(2), Some(1)));
        assert!(!Component::Ballistics.compatible(Some(3), Some(3)));
        assert!(Component::Transport.compatible(Some(2), Some(2)));
        assert!(!Component::Transport.compatible(Some(1), Some(2)));
        assert!(Component::Transport.compatible(Some(3), Some(3)));
        assert!(!Component::Transport.compatible(Some(3), Some(2)));
        assert!(Component::Transport.compatible(Some(4), Some(4)));
        assert!(Component::Transport.compatible(Some(5), Some(5)));
        assert!(!Component::Transport.compatible(Some(5), Some(4)));
        assert!(Component::Transport.compatible(Some(6), Some(6)));
        assert!(!Component::Transport.compatible(Some(6), Some(5)));
        assert!(!Component::Transport.compatible(Some(7), Some(7)));
        assert!(Component::Faith.compatible(Some(2), Some(2)));
        assert!(!Component::Faith.compatible(Some(1), Some(2)));
        assert!(Component::Faith.compatible(Some(3), Some(3)));
        assert!(!Component::Faith.compatible(Some(3), Some(2)));
        assert!(Component::Faith.compatible(Some(4), Some(4)));
        assert!(!Component::Faith.compatible(Some(4), Some(3)));
        assert!(Component::Faith.compatible(Some(5), Some(5)));
        assert!(!Component::Faith.compatible(Some(5), Some(4)));
        assert!(Component::Faith.compatible(Some(6), Some(6)));
        assert!(!Component::Faith.compatible(Some(6), Some(5)));
        assert!(Component::Faith.compatible(Some(7), Some(7)));
        assert!(!Component::Faith.compatible(Some(7), Some(6)));
        assert!(Component::Faith.compatible(Some(8), Some(8)));
        assert!(!Component::Faith.compatible(Some(8), Some(7)));
        assert!(!Component::Faith.compatible(Some(9), Some(9)));
        assert!(Component::Construction.compatible(Some(2), Some(2)));
        assert!(Component::Construction.compatible(Some(3), Some(3)));
        assert!(!Component::Construction.compatible(Some(3), Some(2)));
        assert!(!Component::Construction.compatible(Some(4), Some(4)));
        assert!(Component::Scenario.compatible(Some(3), Some(3)));
        assert!(Component::Scenario.compatible(Some(4), Some(4)));
        assert!(!Component::Scenario.compatible(Some(5), Some(5)));
        assert!(Component::Forts.compatible(Some(1), Some(1)));
        assert!(Component::Forts.compatible(Some(2), Some(2)));
        assert!(!Component::Forts.compatible(Some(1), Some(2)));
        assert!(Component::Forts.compatible(Some(3), Some(3)));
        assert!(Component::Forts.compatible(Some(4), Some(4)));
        assert!(!Component::Forts.compatible(Some(5), Some(5)));
    }
    #[test]
    fn three_periodic_slots_and_no_manual_rotation() {
        for tick in [0, 1, 99, 101, MAX_TICK + 9, u64::MAX] {
            assert_eq!(autosave_slot(tick), None);
        }
        for i in 1..=1000 {
            assert_eq!(autosave_slot(i * 100), Some(((i - 1) % 3 + 1) as u32));
        }
    }
    #[test]
    fn only_commands_can_share_a_tick() {
        assert!(accepts_tick(400, 400, 400, false));
        assert!(!accepts_tick(400, 400, 400, true));
        assert!(!accepts_tick(2, 1, 5, false));
        assert!(!accepts_tick(2, 6, 5, true));
        assert!(!accepts_tick(0, 0, MAX_TICK + 1, false));
    }
}
