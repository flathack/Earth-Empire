//! Native audit of project-owned data. No input from local research is bundled.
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

#[derive(Debug, Default, Deserialize)]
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
    object: Object,
    family: Family,
    price: Option<Cost>,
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
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "lowercase")]
enum Resource {
    Wood,
    Gold,
    Stone,
    Iron,
    Farm,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
enum Effect {
    Harvest { resource: Resource, percent: u8 },
    Fee(u8),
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
    fn check(&self) -> Result<(), String> {
        let (max, families) = match self.profile {
            Profile::EE => (14, 55),
            Profile::AoC => (15, 60),
        };
        if self.version != 1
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
        for (object, family) in self
            .buildings
            .iter()
            .map(|b| (&b.object, &b.family))
            .chain(self.units.iter().map(|u| (&u.object, &u.family)))
        {
            if family.0 >= families || !objects.insert(object) {
                return Err(format!("invalid family or duplicate object {}", object.0));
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
            let promoted = self
                .buildings
                .iter()
                .any(|other| other.next.as_ref() == Some(&b.id));
            if b.price.is_none() != promoted || b.price.as_ref().is_some_and(Cost::free) {
                return Err(format!("bad construction price {}", b.id.0));
            }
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
            if usize::from(age.epoch) != i + 1 || age.ms == 0 || age.price.free() != (i == 0) {
                return Err(format!("invalid age {}", age.epoch));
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
