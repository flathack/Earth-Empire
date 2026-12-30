//! Native audit of project-owned data. No input from local research is bundled.
use earth_sim::{
    abilities, faith, fishing, forts, harvest, medicine, navy, orbit, progression, shipyard, siege,
    submarine, transport,
};
use serde::Deserialize;
use std::collections::{BTreeMap, BTreeSet};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
pub enum Profile {
    EE,
    AoC,
}
#[derive(Debug, PartialEq, Eq, PartialOrd, Ord, Deserialize)]
struct Id(String);
#[derive(Debug, PartialEq, Eq, PartialOrd, Ord, Deserialize)]
struct Object(u16);
#[derive(Debug, Deserialize)]
struct Family(u8);

#[derive(Debug, Default, PartialEq, Eq, Deserialize)]
#[serde(default, deny_unknown_fields)]
struct Cost {
    food: u32,
    wood: u32,
    stone: u32,
    gold: u32,
    iron: u32,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Building {
    id: Id,
    object: u32,
    family: Family,
    price: Option<Cost>,
    from: Option<u8>,
    next: Option<Id>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
struct Upgrade {
    price: Cost,
    ticks: u32,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Unit {
    id: Id,
    object: Object,
    family: Family,
    site: Id,
    from: u8,
    to: u8,
    price: Cost,
    ticks: u32,
    previous: Option<Id>,
    upgrade: Option<Upgrade>,
    cargo: Option<Cargo>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "lowercase")]
enum Resource {
    Wood,
    Gold,
    Stone,
    Iron,
    Farm,
    Forage,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
enum Effect {
    Harvest { resource: Resource, percent: u8 },
    Fee(u8),
    DockRepair(u32),
    UniversityWard(u32),
    ProphetHp(u32),
    ProphetSpeed(u32),
    ProphetRange(u32),
    TempleWard(u32),
    PriestHp(u32),
    PriestSpeed(u32),
    ConversionRange(u32),
    ConversionTarget(u32),
    ConversionCooldown(u32),
    CitizenCombat(u32),
    Healing(u32),
    CitizenSpeed(u32),
    Population(u32),
    SpaceDockRepair(u32),
    FortRank(u32),
    BuildingHp(u16),
    BuildingSight(u16),
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Research {
    id: Id,
    site: Id,
    epoch: u8,
    price: Cost,
    ticks: u32,
    requires: Option<Id>,
    effect: Effect,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Age {
    epoch: u8,
    price: Cost,
    ms: u32,
    prerequisites: Vec<u32>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
struct Refit {
    object: Object,
    from: u32,
    hp: u32,
    price: Cost,
    ticks: u32,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
struct Cargo {
    capacity: u32,
    hp: u32,
    speed: u32,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Catalogue {
    version: u8,
    pub profile: Profile,
    pub buildings: Vec<Building>,
    pub units: Vec<Unit>,
    pub research: Vec<Research>,
    pub ages: Vec<Age>,
    refits: Vec<Refit>,
}

impl Cost {
    fn free(&self) -> bool {
        [self.food, self.wood, self.stone, self.gold, self.iron] == [0; 5]
    }
}

// Each production line has at most one predecessor. Traversing from every
// vertex catches disconnected cycles as well as a cycle at the first unlock.
fn links(edges: BTreeMap<&Id, Option<&Id>>) -> Result<(), String> {
    for start in edges.keys() {
        let mut path = BTreeSet::new();
        let mut id = *start;
        loop {
            if !path.insert(id) {
                return Err(format!("cycle at {}", id.0));
            }
            match edges.get(id) {
                None => return Err(format!("missing link {} from {}", id.0, start.0)),
                Some(None) => break,
                Some(Some(next)) => id = next,
            }
        }
    }
    Ok(())
}

impl Catalogue {
    /// Numeric links from the approved projection only. Refitted fishing
    /// vessels retain the target family of their base hull.
    pub fn object_families(&self) -> BTreeMap<u16, u8> {
        let mut families: BTreeMap<_, _> = self
            .buildings
            .iter()
            // Project-only fort IDs have no corresponding Gold record.
            .filter_map(|b| u16::try_from(b.object).ok().map(|id| (id, b.family.0)))
            .chain(self.units.iter().map(|u| (u.object.0, u.family.0)))
            .collect();
        if let Some(boat) = self.units.iter().find(|u| u.id.0 == "boat") {
            for hull in &self.refits {
                families.insert(hull.object.0, boat.family.0);
            }
        }
        families
    }

    pub fn passengers(&self) -> impl Iterator<Item = u32> + '_ {
        self.units
            .iter()
            .filter(|u| matches!(u.site.0.as_str(), "town" | "archery" | "barracks" | "siege"))
            .map(|u| u32::from(u.object.0))
    }

    pub fn upgrade_pairs(&self) -> BTreeSet<(u16, u16)> {
        let units: BTreeMap<_, _> = self.units.iter().map(|u| (&u.id, u.object.0)).collect();
        let mut pairs = BTreeSet::new();
        for unit in &self.units {
            if let Some(id) = &unit.previous
                && let Some(&base) = units.get(id)
            {
                pairs.insert((base, unit.object.0));
            }
        }
        if let Some(boat) = self.units.iter().find(|u| u.id.0 == "boat") {
            let mut last = boat.object.0;
            for hull in &self.refits {
                pairs.insert((last, hull.object.0));
                last = hull.object.0;
            }
        }
        pairs
    }

    fn check_ferries(&self, max: u8) -> Result<(), String> {
        let ferries: BTreeMap<_, _> = self
            .units
            .iter()
            .filter_map(|u| u.cargo.as_ref().map(|cargo| (u.id.0.as_str(), (u, cargo))))
            .collect();
        if ferries.len() != transport::HULLS.len() {
            return Err("invalid transport count".into());
        }
        let wood = |wood| Cost {
            wood,
            ..Cost::default()
        };
        let mut previous = None;
        for (level, hull) in transport::HULLS.iter().enumerate() {
            let id = if level == 0 {
                "transport".to_owned()
            } else {
                format!("transport-{level}")
            };
            let &(unit, cargo) = ferries
                .get(id.as_str())
                .ok_or_else(|| format!("missing transport {id}"))?;
            let valid_upgrade = match &unit.upgrade {
                None => level == 0,
                Some(step) => {
                    level != 0
                        && step.ticks == transport::ferry_upgrade_ticks()
                        && step.price == wood(hull.upgrade_wood)
                }
            };
            if unit.site.0 != "dock"
                || u32::from(unit.object.0) != hull.object
                || u32::from(unit.family.0) != transport::FERRY_FAMILY
                || u32::from(unit.from) != hull.epoch
                || unit.to != max
                || unit.price != wood(transport::ferry_wood())
                || unit.ticks != transport::ferry_ticks()
                || unit.previous.as_ref() != previous
                || cargo.hp != hull.hp
                || cargo.capacity != hull.slots
                || cargo.speed != hull.speed_hundredths
                || !valid_upgrade
            {
                return Err(format!("invalid transport {id}"));
            }
            previous = Some(&unit.id);
        }
        Ok(())
    }

    fn check_fighters(&self, max: u8) -> Result<(), String> {
        let planes: BTreeMap<_, _> = self
            .units
            .iter()
            .filter(|u| u.site.0 == "airfield")
            .map(|u| (u.id.0.as_str(), u))
            .collect();
        let price = |each| Cost {
            gold: each,
            iron: each,
            ..Default::default()
        };
        let mut previous = None;
        for level in 0..6 {
            let stat = |field| earth_sim::aviation::fighter_stat(level, field);
            let id = format!("fighter-{level}");
            let plane = planes
                .get(id.as_str())
                .ok_or_else(|| format!("missing fighter {id}"))?;
            let valid_upgrade = match &plane.upgrade {
                None => level == 0,
                Some(step) => level > 0 && step.price == price(stat(11)) && step.ticks == stat(12),
            };
            if u32::from(plane.object.0) != stat(0)
                || plane.family.0 != 5
                || u32::from(plane.from) != stat(1)
                || plane.to != max
                || plane.price != price(stat(9))
                || plane.ticks != stat(10)
                || plane.cargo.is_some()
                || plane.previous.as_ref() != previous
                || !valid_upgrade
            {
                return Err(format!("invalid fighter {id}"));
            }
            previous = Some(&plane.id);
        }
        if planes.len() != 6 {
            return Err("invalid fighter count".into());
        }
        Ok(())
    }

    fn check_hunters(&self, max: u8) -> Result<(), String> {
        let yard: BTreeMap<_, _> = self
            .units
            .iter()
            .filter(|u| u.site.0 == "navalYard")
            .map(|u| (u.id.0.as_str(), u))
            .collect();
        let price = |each| Cost {
            wood: each,
            iron: each,
            ..Default::default()
        };
        let mut previous = None;
        let mut level = 0;
        while let Some(order) = submarine::order(max.into(), max == 15, level, false, 0) {
            let id = format!("hunter-{level}");
            let ship = yard
                .get(id.as_str())
                .ok_or_else(|| format!("missing hunter {id}"))?;
            let upgrade = level
                .checked_sub(1)
                .and_then(|base| submarine::order(order.hull.epoch, max == 15, base, true, 0));
            let matches = match (&ship.upgrade, upgrade) {
                (None, None) => level == 0,
                (Some(step), Some(job)) => step.price == price(job.each) && step.ticks == job.ticks,
                _ => false,
            };
            if u32::from(ship.object.0) != order.hull.object
                || ship.family.0 != 7
                || u32::from(ship.from) != order.hull.epoch
                || ship.to != max
                || ship.price != price(order.each)
                || ship.ticks != order.ticks
                || ship.cargo.is_some()
                || ship.previous.as_ref() != previous
                || !matches
            {
                return Err(format!("invalid hunter {id}"));
            }
            previous = Some(&ship.id);
            level += 1;
        }
        if level == 0 || yard.len() != level as usize {
            return Err("invalid hunter count".into());
        }
        Ok(())
    }

    fn check_frigates(&self, max: u8) -> Result<(), String> {
        let fleet: BTreeMap<_, _> = self
            .units
            .iter()
            .filter(|u| u.site.0 == "dock" && u.id.0 != "boat" && u.cargo.is_none())
            .map(|u| (u.id.0.as_str(), u))
            .collect();
        if fleet.len() != navy::frigate_count() as usize {
            return Err("invalid frigate count".into());
        }
        let price = Cost {
            wood: navy::raft_wood(),
            iron: navy::raft_iron(),
            ..Cost::default()
        };
        let mut previous = None;
        for level in 0..navy::frigate_count() {
            let id = if level == 0 {
                "warRaft".to_owned()
            } else {
                format!("frigate-{level}")
            };
            let ship = fleet
                .get(id.as_str())
                .ok_or_else(|| format!("missing frigate {id}"))?;
            let cost = navy::frigate_cost(level);
            let valid_upgrade = match &ship.upgrade {
                None => level == 0,
                Some(step) => {
                    level != 0
                        && step.ticks == navy::frigate_ticks(level)
                        && step.price
                            == Cost {
                                wood: cost,
                                iron: cost,
                                ..Cost::default()
                            }
                }
            };
            if u32::from(ship.object.0) != navy::frigate_object(level)
                || u32::from(ship.family.0) != navy::frigate_family(level)
                || u32::from(ship.from) != navy::frigate_epoch(level)
                || ship.to != max
                || ship.price != price
                || ship.ticks != navy::raft_ticks()
                || ship.previous.as_ref() != previous
                || !valid_upgrade
            {
                return Err(format!("invalid frigate {id}"));
            }
            previous = Some(&ship.id);
        }
        Ok(())
    }

    fn check(&self) -> Result<(), String> {
        let (max, families) = match self.profile {
            Profile::EE => (14, 55),
            Profile::AoC => (15, 60),
        };
        if self.version != 8
            || self.ages.len() != max as usize
            || self.units.is_empty()
            || self.research.is_empty()
        {
            return Err("unsupported or incomplete catalogue".into());
        }
        let mut ids = BTreeSet::new();
        for id in self
            .buildings
            .iter()
            .map(|b| &b.id)
            .chain(self.units.iter().map(|u| &u.id))
            .chain(self.research.iter().map(|r| &r.id))
        {
            if id.0.is_empty() || !ids.insert(id) {
                return Err(format!("empty or duplicate id {}", id.0));
            }
        }
        let mut objects = BTreeSet::new();
        for (object, family) in self.buildings.iter().map(|b| (b.object, &b.family)).chain(
            self.units
                .iter()
                .map(|u| (u32::from(u.object.0), &u.family)),
        ) {
            if family.0 >= families || !objects.insert(object) {
                return Err(format!("invalid family or duplicate object {}", object));
            }
        }
        let sites: BTreeSet<_> = self.buildings.iter().map(|b| &b.id).collect();
        links(
            self.buildings
                .iter()
                .map(|b| (&b.id, b.next.as_ref()))
                .collect(),
        )?;
        links(
            self.units
                .iter()
                .map(|u| (&u.id, u.previous.as_ref()))
                .collect(),
        )?;
        links(
            self.research
                .iter()
                .map(|r| (&r.id, r.requires.as_ref()))
                .collect(),
        )?;
        for b in &self.buildings {
            if !matches!(b.id.0.as_str(), "navalYard" | "airfield") && b.from.is_some() {
                return Err(format!("unexpected building epoch {}", b.id.0));
            }
            let internal = match b.id.0.as_str() {
                "wall" => Some(forts::WALL_OBJECT),
                "tower" => Some(forts::TOWER_OBJECT),
                "gate" => Some(forts::GATE_OBJECT),
                _ => None,
            };
            if match internal {
                Some(id) => b.object != id || b.family.0 != forts::FAMILY,
                None => u16::try_from(b.object).is_err(),
            } {
                return Err(format!("invalid building object {}", b.id.0));
            }
            let promoted = self
                .buildings
                .iter()
                .any(|other| other.next.as_ref() == Some(&b.id));
            if b.price.is_none() != promoted || b.price.as_ref().is_some_and(Cost::free) {
                return Err(format!("bad construction price {}", b.id.0));
            }
        }
        let field_price = Cost {
            wood: earth_sim::aviation::airfield_stat(3),
            ..Default::default()
        };
        if !self.buildings.iter().any(|b| {
            b.id.0 == "airfield"
                && b.object == earth_sim::aviation::airfield_stat(0)
                && b.family.0 == 3
                && b.price.as_ref() == Some(&field_price)
                && b.from.map(u32::from) == Some(earth_sim::aviation::airfield_stat(1))
                && b.next.is_none()
        }) {
            return Err("invalid airfield".into());
        }
        let yard_price = Cost {
            wood: earth_sim::submarine::yard_wood(),
            ..Default::default()
        };
        if !self.buildings.iter().any(|b| {
            b.id.0 == "navalYard"
                && b.object == 65
                && b.family.0 == 3
                && b.price.as_ref() == Some(&yard_price)
                && b.from == Some(10)
                && b.next.is_none()
        }) {
            return Err("invalid naval yard".into());
        }
        let mut predecessors = BTreeSet::new();
        for u in &self.units {
            if !sites.contains(&u.site)
                || u.from == 0
                || u.from > u.to
                || u.to > max
                || u.ticks == 0
                || u.price.free()
                || u.previous.is_some() != u.upgrade.is_some()
                || u.upgrade
                    .as_ref()
                    .is_some_and(|x| x.ticks == 0 || x.price.free())
            {
                return Err(format!("bad training or upgrade {}", u.id.0));
            }
            if let Some(previous) = &u.previous
                && (!predecessors.insert(previous)
                    || !self.units.iter().any(|base| {
                        &base.id == previous && base.site == u.site && base.from <= u.from
                    }))
            {
                return Err(format!("conflicting upgrade {}", u.id.0));
            }
        }
        let workshop = Cost {
            wood: siege::siege_cost(63, false),
            ..Default::default()
        };
        if !self.buildings.iter().any(|b| {
            b.id.0 == "siege"
                && b.object == 63
                && b.family.0 == 3
                && b.price.as_ref() == Some(&workshop)
        }) {
            return Err("invalid siege workshop".into());
        }
        for (id, object, family, from, to, previous) in [
            ("siege-tower", 103, 30, 4, 6, None),
            ("heavy-siege-tower", 308, 30, 6, 6, Some("siege-tower")),
            ("ram", 102, 30, 4, 6, None),
            ("heavy-ram", 287, 30, 6, 6, Some("ram")),
            ("catapult", 104, 31, 4, 6, None),
            ("trebuchet", 105, 31, 6, 6, Some("catapult")),
            ("stone-thrower", 14, 39, 4, 6, None),
            ("ballista", 144, 39, 6, 6, Some("stone-thrower")),
            ("basilisk", 141, 31, 7, max, None),
            ("serpentine", 107, 31, 9, max, Some("basilisk")),
            ("howitzer", 602, 31, 10, max, Some("serpentine")),
            ("paladin", 603, 31, 13, max, Some("howitzer")),
            ("culverin", 106, 11, 7, 9, None),
            ("bronze-cannon", 142, 11, 9, 9, Some("culverin")),
            ("bombard", 187, 53, 8, max, None),
            ("artillery", 143, 53, 10, max, Some("bombard")),
            ("colossus", 101, 53, 13, max, Some("artillery")),
            ("at-57", 91, 4, 10, max, None),
            ("at-120", 18, 4, 12, max, Some("at-57")),
            ("thor", 248, 4, 13, max, Some("at-120")),
            ("hercules", 174, 4, 14, max, Some("thor")),
        ] {
            let price = |upgrade| {
                if from >= 7 || siege::siege_tower_capacity(object) > 0 {
                    let cost = |resource| siege::gun_cost(object, upgrade, resource);
                    Cost {
                        food: cost(0),
                        wood: cost(1),
                        gold: cost(2),
                        iron: cost(3),
                        ..Default::default()
                    }
                } else {
                    let cost = siege::siege_cost(object, upgrade);
                    Cost {
                        gold: cost,
                        wood: cost,
                        ..Default::default()
                    }
                }
            };
            if !self.units.iter().any(|u| {
                u.id.0 == id
                    && u32::from(u.object.0) == object
                    && u.site.0 == "siege"
                    && u.family.0 == family
                    && u.price == price(false)
                    && u.from == from
                    && u.to == to
                    && u.ticks == siege::siege_ticks(object, false)
                    && match (&u.previous, &u.upgrade) {
                        (None, None) => previous.is_none(),
                        (Some(base), Some(step)) => {
                            previous == Some(base.0.as_str())
                                && step.ticks == siege::siege_ticks(object, true)
                                && step.price == price(true)
                        }
                        _ => false,
                    }
            }) {
                return Err(format!("invalid siege unit {id}"));
            }
        }
        let hospital = self
            .buildings
            .iter()
            .find(|b| b.id.0 == "hospital")
            .ok_or("missing hospital")?;
        if hospital.object != 62 || hospital.family.0 != 3 {
            return Err("invalid hospital object".into());
        }
        if !self
            .buildings
            .iter()
            .any(|b| b.id.0 == "temple" && b.object == 39 && b.family.0 == 3)
        {
            return Err("invalid temple".into());
        }
        for (id, object, family, food, gold, ticks) in [
            ("priest", 1, 6, 50, 125, 90),
            ("prophet", 216, 23, 200, 200, 100),
        ] {
            let cost = Cost {
                food,
                gold,
                ..Default::default()
            };
            if !self.units.iter().any(|u| {
                u.id.0 == id
                    && u.object.0 == object
                    && u.site.0 == "temple"
                    && u.family.0 == family
                    && u.price == cost
                    && u.from == 1
                    && u.to == max
                    && u.ticks == ticks
                    && u.previous.is_none()
            }) {
                return Err("invalid specialist".into());
            }
        }
        let mut temple = 0;
        for (index, (line, epochs)) in faith::LINES.iter().zip(faith::EPOCHS).enumerate() {
            let index = index as u32;
            let mut previous = None;
            for (i, &epoch) in epochs.iter().enumerate() {
                if epoch > u32::from(max) {
                    continue;
                }
                let rank = i as u32 + 1;
                let id = format!("{line}{rank}");
                let r = self
                    .research
                    .iter()
                    .find(|r| r.id.0 == id)
                    .ok_or("missing temple research")?;
                let cost = Cost {
                    food: faith::faith_cost(index, rank, 0),
                    gold: faith::faith_cost(index, rank, 1),
                    ..Default::default()
                };
                let actual = match r.effect {
                    Effect::ProphetHp(n) => ("prophetHp", n),
                    Effect::ProphetSpeed(n) => ("prophetSpeed", n),
                    Effect::ProphetRange(n) => ("prophetRange", n),
                    Effect::TempleWard(n) => ("templeWard", n),
                    Effect::PriestHp(n) => ("priestHp", n),
                    Effect::PriestSpeed(n) => ("priestSpeed", n),
                    Effect::ConversionRange(n) => ("conversionRange", n),
                    Effect::ConversionTarget(n) => ("conversionTarget", n),
                    Effect::ConversionCooldown(n) => ("conversionCooldown", n),
                    _ => return Err(format!("invalid temple effect {id}")),
                };
                if r.site.0 != "temple"
                    || actual != (*line, rank)
                    || r.price != cost
                    || r.ticks != faith::faith_ticks()
                    || u32::from(r.epoch) != epoch
                    || r.requires.as_ref() != previous
                {
                    return Err(format!("invalid temple research {id}"));
                }
                previous = (line != &"conversionTarget").then_some(&r.id);
                temple += 1;
            }
        }
        if self
            .research
            .iter()
            .filter(|r| r.site.0 == "temple")
            .count()
            != temple
        {
            return Err("extra temple research".into());
        }
        let mut medical = 0;
        for (index, (line, epochs)) in medicine::LINES.iter().zip(medicine::EPOCHS).enumerate() {
            let index = index as u32;
            let mut previous = None;
            for (i, &epoch) in epochs.iter().enumerate() {
                let rank = i as u32 + 1;
                let id = format!("{line}{rank}");
                let r = self
                    .research
                    .iter()
                    .find(|r| r.id.0 == id)
                    .ok_or("missing medical research")?;
                let cost = Cost {
                    food: medicine::medicine_cost(index, rank, 0),
                    wood: medicine::medicine_cost(index, rank, 1),
                    gold: medicine::medicine_cost(index, rank, 2),
                    ..Default::default()
                };
                let actual = match r.effect {
                    Effect::CitizenCombat(n) => ("citizenCombat", n),
                    Effect::Healing(n) => ("healing", n),
                    Effect::CitizenSpeed(n) => ("citizenSpeed", n),
                    Effect::Population(n) => ("population", n),
                    _ => return Err(format!("invalid medical effect {id}")),
                };
                if r.site.0 != "hospital"
                    || actual != (*line, rank)
                    || r.price != cost
                    || r.ticks != medicine::medicine_ticks(index)
                    || u32::from(r.epoch) != epoch
                    || r.requires.as_ref() != previous
                {
                    return Err(format!("invalid medical research {id}"));
                }
                previous = Some(&r.id);
                medical += 1;
            }
        }
        let expansion = self.profile == Profile::AoC;
        let mut previous = None;
        let mut rank = 1;
        while let Some(stage) = forts::modernization::level(expansion, rank) {
            let id = format!("fortification{rank}");
            let row = self
                .research
                .iter()
                .find(|r| r.id.0 == id)
                .ok_or("missing fort research")?;
            let price = Cost {
                stone: stage.stone,
                ..Cost::default()
            };
            if row.site.0 != "town"
                || u32::from(row.epoch) != stage.epoch
                || row.price != price
                || row.ticks != stage.ticks()
                || row.requires.as_ref() != previous
                || !matches!(row.effect, Effect::FortRank(n) if n == rank)
            {
                return Err(format!("invalid fort research {id}"));
            }
            previous = Some(&row.id);
            rank += 1;
        }
        let space: Vec<_> = self
            .research
            .iter()
            .filter(|r| matches!(r.effect, Effect::SpaceDockRepair(_)))
            .collect();
        let space_id = self.research.iter().find(|r| r.id.0 == "spaceDockRepair");
        if self.profile == Profile::AoC {
            let row = space_id.ok_or("missing space dock repair")?;
            let price = Cost {
                iron: orbit::SPACE_DOCK_REPAIR_IRON,
                gold: orbit::SPACE_DOCK_REPAIR_GOLD,
                ..Cost::default()
            };
            if space.len() != 1
                || row.site.0 != "hospital"
                || u32::from(row.epoch) != orbit::SPACE_DOCK_REPAIR_EPOCH
                || row.price != price
                || row.ticks != orbit::SPACE_DOCK_REPAIR_TICKS
                || row.requires.is_some()
                || !matches!(row.effect, Effect::SpaceDockRepair(1))
            {
                return Err("invalid space dock repair".into());
            }
        } else if space_id.is_some() || !space.is_empty() {
            return Err("invalid space dock repair".into());
        }
        let hospital_research = self
            .research
            .iter()
            .filter(|r| r.site.0 == "hospital")
            .count();
        if hospital_research != medical + usize::from(self.profile == Profile::AoC) {
            return Err("extra hospital research".into());
        }
        let mut prior = None;
        for (i, id) in abilities::WARD_IDS.iter().enumerate() {
            let level = i as u32 + 1;
            let row = self
                .research
                .iter()
                .find(|r| r.id.0 == *id)
                .ok_or("missing ward research")?;
            let price = Cost {
                wood: abilities::ward_wood(level),
                iron: abilities::ward_iron(level),
                ..Cost::default()
            };
            if row.price != price
                || u32::from(row.epoch) != abilities::ward_epoch(level)
                || row.ticks != abilities::ward_ticks()
                || row.requires.as_ref() != prior
                || !matches!(row.effect,Effect::UniversityWard(n) if n==abilities::ward_radius(level))
            {
                return Err(format!("invalid ward research {id}"));
            }
            prior = Some(&row.id);
        }
        let mut prior = None;
        for tier in shipyard::TIERS {
            let row = self
                .research
                .iter()
                .find(|r| r.id.0 == tier.id)
                .ok_or("missing dock research")?;
            let price = Cost {
                wood: tier.wood,
                gold: tier.gold,
                iron: tier.iron,
                ..Cost::default()
            };
            if row.price != price
                || row.epoch != tier.epoch
                || row.ticks != shipyard::shipyard_ticks()
                || row.requires.as_ref() != prior
                || !matches!(row.effect,Effect::DockRepair(n) if n==tier.repair)
            {
                return Err(format!("invalid dock research {}", tier.id));
            }
            prior = Some(&row.id);
        }
        let forage_ids = [
            "flintTools",
            "falconry",
            "landCare",
            "habitatLaw",
            "selfSupply",
        ];
        if self
            .research
            .iter()
            .filter(|r| {
                matches!(
                    r.effect,
                    Effect::Harvest {
                        resource: Resource::Forage,
                        ..
                    }
                )
            })
            .count()
            != forage_ids.len()
        {
            return Err("invalid foraging line".into());
        }
        let mut previous = None;
        for (i, id) in forage_ids.into_iter().enumerate() {
            let index = i as u32;
            let row = self
                .research
                .iter()
                .find(|r| r.id.0 == id)
                .ok_or("missing foraging tier")?;
            let price = Cost {
                food: harvest::forage_food(index),
                ..Cost::default()
            };
            if u32::from(row.epoch) != harvest::forage_epoch(index)
                || row.ticks != harvest::forage_ticks()
                || row.price != price
                || row.requires.as_ref() != previous
                || !matches!(row.effect, Effect::Harvest{resource:Resource::Forage,percent} if u32::from(percent)==harvest::forage_percent(index))
            {
                return Err(format!("invalid foraging tier {id}"));
            }
            previous = Some(&row.id);
        }
        for r in &self.research {
            let effect_ok = match r.effect {
                Effect::Harvest {
                    ref resource,
                    percent,
                } => {
                    let site = if matches!(resource, Resource::Farm) {
                        "granary"
                    } else {
                        "town"
                    };
                    r.site.0 == site && (1..100).contains(&percent)
                }
                Effect::ProphetHp(_)
                | Effect::ProphetSpeed(_)
                | Effect::ProphetRange(_)
                | Effect::TempleWard(_)
                | Effect::PriestHp(_)
                | Effect::PriestSpeed(_)
                | Effect::ConversionRange(_)
                | Effect::ConversionTarget(_)
                | Effect::ConversionCooldown(_) => r.site.0 == "temple",
                Effect::CitizenCombat(_)
                | Effect::Healing(_)
                | Effect::CitizenSpeed(_)
                | Effect::Population(_)
                | Effect::SpaceDockRepair(_) => r.site.0 == "hospital",
                Effect::FortRank(n) => {
                    (1..rank).contains(&n) && r.id.0 == format!("fortification{n}")
                }
                Effect::UniversityWard(_) => {
                    r.site.0 == "university" && abilities::WARD_IDS.contains(&r.id.0.as_str())
                }
                Effect::DockRepair(_) => {
                    r.site.0 == "university" && shipyard::TIERS.iter().any(|tier| tier.id == r.id.0)
                }
                Effect::Fee(value) => r.site.0 == "university" && value <= 100,
                Effect::BuildingHp(value) | Effect::BuildingSight(value) => {
                    r.site.0 == "university" && value > 0
                }
            };
            if !sites.contains(&r.site)
                || r.ticks == 0
                || r.price.free()
                || !(1..=max).contains(&r.epoch)
                || !effect_ok
                || r.requires.as_ref().is_some_and(|id| {
                    !self
                        .research
                        .iter()
                        .any(|base| base.id == *id && base.epoch <= r.epoch)
                })
            {
                return Err(format!("invalid research {}", r.id.0));
            }
        }
        for (i, age) in self.ages.iter().enumerate() {
            let epoch = i as u32 + 1;
            let mineral = progression::age_mineral(epoch);
            let price = Cost {
                food: progression::age_food(epoch),
                iron: mineral,
                gold: mineral,
                ..Cost::default()
            };
            if u32::from(age.epoch) != epoch
                || age.ms != progression::age_ms(epoch)
                || age.price != price
                || !age
                    .prerequisites
                    .iter()
                    .copied()
                    .eq((1..epoch).map(|first| {
                        progression::age_required(first, epoch - 1, max.into(), expansion)
                    }))
            {
                return Err(format!("invalid age {}", age.epoch));
            }
        }
        self.check_ferries(max)?;
        self.check_frigates(max)?;
        self.check_hunters(max)?;
        self.check_fighters(max)?;
        let boat = self
            .units
            .iter()
            .find(|u| u.id.0 == "boat")
            .ok_or("missing fishing boat")?;
        let wood = |wood| Cost {
            wood,
            ..Cost::default()
        };
        if boat.site.0 != "dock"
            || boat.object.0 as u32 != fishing::BOATS[0].object
            || boat.from as u32 != fishing::BOATS[0].first_epoch
            || boat.to != max
            || boat.ticks != fishing::boat_ticks()
            || boat.price != wood(fishing::boat_wood())
            || self.refits.len() + 1 != fishing::BOATS.len()
        {
            return Err("invalid fishing line".into());
        }
        for (i, row) in self.refits.iter().enumerate() {
            let upgrade =
                fishing::next_upgrade(max.into(), expansion, i as u32).ok_or("missing refit")?;
            let price = Cost {
                food: upgrade.food,
                wood: upgrade.wood,
                ..Cost::default()
            };
            if !objects.insert(u32::from(row.object.0))
                || u32::from(row.object.0) != upgrade.to.object
                || row.from != upgrade.to.first_epoch
                || row.hp != upgrade.to.hp
                || row.price != price
                || row.ticks != fishing::boat_upgrade_ticks()
            {
                return Err(format!("invalid refit {}", i + 1));
            }
        }
        Ok(())
    }
}

pub fn validate(rows: &[Catalogue]) -> Result<(), String> {
    if rows.len() != 2 || rows[0].profile == rows[1].profile {
        return Err("expected EE and AoC".into());
    }
    for row in rows {
        row.check()
            .map_err(|msg| format!("{:?}: {msg}", row.profile))?;
    }
    Ok(())
}
