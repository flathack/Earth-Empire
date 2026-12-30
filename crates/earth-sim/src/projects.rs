//! Ordered alternatives for one settlement. Only the first feasible order
//! is paid. A failed geometry probe must leave the entire budget available.
use crate::{fishing::fishing_boat, terrain::expedition::expedition_fleet_quote};
use serde::{Deserialize, Serialize};

#[derive(Deserialize, Default)]
struct Crossing {
    short: bool,
    aboard: u32,
    ships: u32,
    dock: bool,
    idle: bool,
    space: bool,
    ferry: u32,
    port: u32,
}

#[derive(Deserialize, Default)]
pub struct Construction {
    epoch: u32,
    expansion: bool,
    tick: u32,
    wood: f64,
    workers: u32,
    troops: u32,
    builder: bool,
    building: bool,
    staffed: bool,
    barracks: u32,
    required: u32,
    raid: bool,
    stable_available: bool,
    stable: bool,
    crossing: Option<Crossing>,
    depot_price: f64,
    barracks_price: f64,
    stable_price: f64,
}

#[derive(Debug, PartialEq, Serialize)]
pub enum Project {
    Dock,
    Transport,
    Resume,
    Agriculture,
    Depot,
    Barracks,
    Stable,
}

impl Construction {
    pub fn plan(&self) -> Vec<Project> {
        use Project::*;
        let mut options = Vec::new();
        if let Some(c) = &self.crossing
            && fishing_boat(self.epoch, self.expansion, 0) != 0
        {
            if !c.dock && !self.building && self.wood >= f64::from(c.port) {
                options.push(Dock);
            } else if c.dock
                && c.idle
                && c.space
                && self.wood >= f64::from(c.ferry)
                && c.ships
                    < expedition_fleet_quote(
                        c.short,
                        self.troops.saturating_add(c.aboard),
                        self.wood as u32,
                        self.epoch,
                        self.tick,
                        c.ferry,
                        c.port,
                    )
            {
                return vec![Transport];
            }
        }
        if self.building {
            if self.builder && !self.staffed {
                options.push(Resume);
            }
            return options;
        }
        // An existing field can be staffed even without any wood.
        if self.workers > 0 {
            options.push(Agriculture);
        }
        let need_barracks = self.barracks < self.required;
        let reserve = if need_barracks {
            self.barracks_price
        } else {
            0.
        };
        if self.workers >= 4 && self.barracks >= 2 && self.wood >= self.depot_price + reserve {
            options.push(Depot);
        }
        if !self.builder {
            return options;
        }
        if need_barracks && self.wood >= self.barracks_price {
            options.push(Barracks);
        }
        if self.stable_available
            && !self.stable
            && !self.raid
            && self.crossing.is_none()
            && self.barracks >= self.required.max(2)
            && self.workers >= 4
            && self.troops >= 3
            && self.wood >= self.stable_price + self.depot_price
        {
            options.push(Stable);
        }
        options
    }
}

#[cfg(test)]
mod tests {
    use super::{Project::*, *};

    fn base() -> Construction {
        Construction {
            epoch: 4,
            wood: 325.,
            workers: 4,
            troops: 3,
            builder: true,
            required: 3,
            barracks: 2,
            barracks_price: 225.,
            depot_price: 100.,
            stable_price: 180.,
            stable_available: true,
            ..Default::default()
        }
    }

    #[test]
    fn reserve_next_barracks_before_depot() {
        let mut s = base();
        assert_eq!(s.plan(), [Agriculture, Depot, Barracks]);
        s.wood -= 0.1;
        assert_eq!(s.plan(), [Agriculture, Barracks]);
        s.wood = 0.;
        assert_eq!(s.plan(), [Agriculture]);
    }

    #[test]
    fn stable_requires_spare_depot_and_peace() {
        let mut s = base();
        s.required = 2;
        s.wood = 280.;
        assert_eq!(s.plan(), [Agriculture, Depot, Stable]);
        s.wood -= 1.;
        assert_eq!(s.plan(), [Agriculture, Depot]);
        s.wood += 1.;
        s.raid = true;
        assert_eq!(s.plan(), [Agriculture, Depot]);
    }

    #[test]
    fn ferry_precedes_abandoned_site_only_with_room() {
        let mut s = base();
        s.building = true;
        s.crossing = Some(Crossing {
            dock: true,
            idle: true,
            space: true,
            ferry: 75,
            port: 100,
            ..Default::default()
        });
        assert_eq!(s.plan(), [Transport]);
        s.crossing.as_mut().unwrap().space = false;
        assert_eq!(s.plan(), [Resume]);
        s.staffed = true;
        assert!(s.plan().is_empty());
    }

    #[test]
    fn failed_port_probe_allows_other_projects() {
        let mut s = base();
        s.crossing = Some(Crossing {
            port: 100,
            ..Default::default()
        });
        assert_eq!(s.plan(), [Dock, Agriculture, Depot, Barracks]);
        s.builder = false;
        assert_eq!(s.plan(), [Dock, Agriculture, Depot]);
    }
}
