//! Solo scenarios v1, campaign objectives v2 and expansion triggers v3.
//! The native gateway and the WASM editor/worker use the same closed vocabulary.
//! A document never contains executable code.
use crate::terrain::Terrain;
use serde::Deserialize;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Scenario {
    version: u8,
    title: String,
    objective: String,
    profile: String,
    age: u8,
    terrain: i8,
    size: u32,
    seed: u32,
    players: [Player; 2],
    areas: Vec<Area>,
    objects: Vec<Object>,
    rules: Vec<Rule>,
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Player {
    name: String,
    food: u32,
    wood: u32,
    #[serde(default)]
    gold: u32,
    #[serde(default)]
    iron: u32,
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Area {
    id: String,
    x: f64,
    z: f64,
    r: f64,
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Object {
    kind: String,
    side: i8,
    x: f64,
    z: f64,
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Rule {
    at: u32,
    period: u32,
    count: u32,
    when: String,
    area: String,
    need: u32,
    then: String,
    target: String,
    value: u32,
    text: String,
}

fn label(s: &str, limit: usize) -> bool {
    !s.trim().is_empty() && s.chars().count() <= limit && !s.chars().any(char::is_control)
}
impl Scenario {
    pub fn parse(bytes: &[u8]) -> Result<Self, u32> {
        let script = serde_json::from_slice::<Self>(bytes).map_err(|_| 1u32)?;
        script.check()?;
        Ok(script)
    }

    fn area(&self, id: &str) -> Option<&Area> {
        self.areas.iter().find(|a| a.id == id)
    }
    pub fn check(&self) -> Result<(), u32> {
        if !matches!(self.version, 1..=4)
            || (self.version == 4
                && (self.profile != "AoC"
                    || self.age != 5
                    || self.objects.iter().filter(|o| o.kind == "consul").count() != 1))
            || !label(&self.title, 60)
            || !label(&self.objective, 180)
            || !matches!(self.profile.as_str(), "EE" | "AoC")
            || !(1..=if self.profile == "EE" { 14 } else { 15 }).contains(&self.age)
            || self.players.iter().any(|p| {
                !label(&p.name, 32)
                    || p.food > 50000
                    || p.wood > 50000
                    || p.gold > 50000
                    || p.iron > 50000
                    || (self.version < 3 && (p.gold > 0 || p.iron > 0))
            })
            || self.areas.len() > 16
            || self.objects.len() > 32
            || !(1..=24).contains(&self.rules.len())
        {
            return Err(1);
        }
        // -1 is the original river, generated landscapes use the atlas indices.
        let map = if self.terrain == -1 && self.size == 0 && self.seed == 0 {
            None
        } else {
            Some(Terrain::new(self.terrain as u32, self.size, 2, self.seed).ok_or(2u32)?)
        };
        let edge = map.as_ref().map_or(50., |t| t.width / 2.);
        let land = |x: f64, z: f64| {
            map.as_ref().map_or_else(
                || x.abs().max(z.abs()) <= edge && (z.abs() >= 4. || x.abs() < 5.),
                |t| t.surface([x, z], 0.35, false),
            )
        };
        for (i, a) in self.areas.iter().enumerate() {
            if !label(&a.id, 24)
                || self.areas[..i].iter().any(|b| b.id == a.id)
                || a.x.abs().max(a.z.abs()) > edge
                || !(0.5..=edge).contains(&a.r)
            {
                return Err(100 + i as u32);
            }
        }
        let rows = map.as_ref().map_or_else(
            || crate::map_rows(2, None).unwrap().split_off(4),
            Terrain::spawn_rows,
        );
        let mut occupied: Vec<_> = rows
            .as_chunks::<3>()
            .0
            .iter()
            .map(|p| {
                let radius = match p[0] as u32 {
                    x if x == crate::Kind::Town as u32 => 3.,
                    x if x == crate::Kind::Barracks as u32 => 2.,
                    x if x == crate::Kind::Soldier as u32 || x == crate::Kind::Villager as u32 => {
                        0.35
                    }
                    _ => 0.8,
                };
                (p[1], p[2], radius)
            })
            .collect();
        for (i, o) in self.objects.iter().enumerate() {
            let valid = match o.kind.as_str() {
                "soldier" | "villager" => matches!(o.side, 0 | 1),
                "consul" => self.version == 4 && o.side == 0,
                "tree" | "berries" | "stone" | "gold" | "iron" => o.side == -1,
                _ => false,
            };
            let r: f64 = if o.side < 0 { 0.8 } else { 0.35 };
            if !valid
                || !land(o.x, o.z)
                || occupied
                    .iter()
                    .any(|&(x, z, b)| (x - o.x).powi(2) + (z - o.z).powi(2) < (r + b).powi(2))
            {
                return Err(200 + i as u32);
            }
            occupied.push((o.x, o.z, r));
        }
        for (i, r) in self.rules.iter().enumerate() {
            let valid_condition = match r.when.as_str() {
                "enter" | "clear" => self.area(&r.area).is_some(),
                "goals" if self.version >= 2 => {
                    r.area.is_empty()
                        && r.then != "goal"
                        && r.need as usize
                            <= self.rules[..i].iter().filter(|a| a.then == "goal").count()
                }
                "defeated" if self.version >= 2 => {
                    r.area.is_empty()
                        && r.need as usize <= self.objects.iter().filter(|o| o.side == 1).count()
                }
                "research" | "barracks" | "temples" | "soldiers" | "hospitals" | "granaries"
                    if self.version >= 2 =>
                {
                    r.area.is_empty()
                }
                "priests" | "prophets" | "universities" | "docks" | "boats"
                    if self.version >= 3 =>
                {
                    r.area.is_empty()
                }
                "expansionTech" if self.version >= 3 && self.profile == "AoC" => {
                    r.area.is_empty() && r.need <= 2
                }
                "time" | "wood" | "food" | "houses" | "citizens" => r.area.is_empty(),
                _ => false,
            };
            let valid_action = match r.then.as_str() {
                "goal" if self.version >= 2 => {
                    r.target.is_empty() && r.count == 1 && label(&r.text, 100)
                }
                "message" => r.target.is_empty() && label(&r.text, 160),
                "victory" | "defeat" | "wood" | "food" => r.target.is_empty(),
                "gold" | "iron" if self.version >= 3 => r.target.is_empty(),
                "camera" => self.area(&r.target).is_some(),
                "reinforce" | "raid" => self.area(&r.target).is_some_and(|a| land(a.x, a.z)),
                _ => false,
            };
            if !valid_condition
                || !valid_action
                || r.at == 0
                || r.at > 864000
                || r.period > 864000
                || !(1..=50).contains(&r.count)
                || (r.count > 1 && r.period < 10)
                || !(1..=50000).contains(&r.need)
                || !(1..=50000).contains(&r.value)
                || (!matches!(r.then.as_str(), "message" | "goal") && !r.text.is_empty())
            {
                return Err(300 + i as u32);
            }
        }
        if !self.rules.iter().any(|r| r.then == "victory") {
            return Err(3);
        }
        Ok(())
    }
    // Read one pre-effect snapshot. A gift or reinforcement cannot cause a
    // second condition in the same tick. The host applies bits in file order.
    pub fn events(&self, frame: &Frame) -> Option<u32> {
        if frame.history.len() != self.rules.len() || self.rules.len() > 24 {
            return None;
        }
        let mut bits = 0;
        for (i, r) in self.rules.iter().enumerate() {
            let [fires, last] = frame.history[i];
            if fires >= r.count
                || frame.tick < r.at
                || (fires > 0 && frame.tick.saturating_sub(last) < r.period)
            {
                continue;
            }
            let quantity = match r.when.as_str() {
                "wood" => frame.wood,
                "food" => frame.food,
                "houses" => frame.houses,
                "citizens" => frame.citizens,
                "goals" => self.rules[..i]
                    .iter()
                    .zip(&frame.history)
                    .filter(|(a, h)| a.then == "goal" && h[0] > 0)
                    .count() as u32,
                "research" => frame.research,
                "soldiers" => frame.soldiers,
                "barracks" => frame.barracks,
                "hospitals" => frame.hospitals,
                "temples" => frame.temples,
                "granaries" => frame.granaries,
                "defeated" => frame.defeated,
                "priests" => frame.priests,
                "prophets" => frame.prophets,
                "universities" => frame.universities,
                "docks" => frame.docks,
                "boats" => frame.boats,
                "expansionTech" => frame.expansion_tech,
                "enter" | "clear" => {
                    let a = self.area(&r.area)?;
                    let clear = r.when == "clear";
                    let n = frame
                        .units
                        .iter()
                        .filter(|(side, x, z)| {
                            *side == u8::from(clear)
                                && (x - a.x).powi(2) + (z - a.z).powi(2) <= a.r * a.r
                        })
                        .count();
                    if clear {
                        if n == 0 { r.need } else { 0 }
                    } else {
                        n as u32
                    }
                }
                "time" => r.need,
                _ => return None,
            };
            if quantity >= r.need {
                bits |= 1 << i
            }
        }
        Some(bits)
    }
}
#[derive(Deserialize, Default)]
#[serde(default)]
pub struct Frame {
    tick: u32,
    history: Vec<[u32; 2]>,
    units: Vec<(u8, f64, f64)>,
    food: u32,
    wood: u32,
    citizens: u32,
    houses: u32,
    soldiers: u32,
    research: u32,
    barracks: u32,
    hospitals: u32,
    temples: u32,
    granaries: u32,
    defeated: u32,
    priests: u32,
    prophets: u32,
    universities: u32,
    docks: u32,
    boats: u32,
    #[serde(rename = "expansionTech")]
    expansion_tech: u32,
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::RefCell;
    thread_local! {static INPUT:RefCell<Vec<u8>>=const{RefCell::new(Vec::new())};}
    #[unsafe(no_mangle)]
    pub extern "C" fn scenario_input(len: usize) -> *mut u8 {
        if len > 524288 {
            return std::ptr::null_mut();
        }
        INPUT.with_borrow_mut(|bytes| {
            bytes.resize(len, 0);
            bytes.as_mut_ptr()
        })
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn scenario_check() -> u32 {
        INPUT.with_borrow(|bytes| Scenario::parse(bytes).err().unwrap_or(0))
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn scenario_events() -> i32 {
        INPUT.with_borrow(|bytes| {
            serde_json::from_slice::<(Scenario, Frame)>(bytes)
                .ok()
                .and_then(|(s, f)| s.events(&f))
                .map_or(-1, |bits| bits as i32)
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn story() -> serde_json::Value {
        let player = json!({"name":"Port","food":200,"wood":100});
        json!({"title":"Shore","objective":"Reach the ford","version":1,"profile":"EE","age":3,
          "terrain":-1,"size":0,"seed":0,"objects":[],"players":[player,player],
          "areas":[{"id":"ford","x":0.0,"z":7.0,"r":2.5}],
          "rules":[{"at":5,"period":10,"count":3,"when":"enter","area":"ford","need":1,
          "then":"victory","target":"","text":"","value":1}]})
    }
    #[test]
    fn only_known_areas_and_versions_can_be_loaded() {
        let mut s = story();
        assert!(Scenario::parse(s.to_string().as_bytes()).is_ok());
        s["rules"][0]["area"] = json!("shore");
        assert_eq!(Scenario::parse(s.to_string().as_bytes()).err(), Some(300));
        s["version"] = json!(4);
        assert_eq!(Scenario::parse(s.to_string().as_bytes()).err(), Some(1));
    }
    #[test]
    fn expansion_triggers_require_version_three_and_aoc_profile() {
        let mut s = story();
        s["version"] = json!(3);
        s["profile"] = json!("AoC");
        s["age"] = json!(15);
        s["players"][0]["gold"] = json!(600);
        s["players"][0]["iron"] = json!(200);
        let mut goal = s["rules"][0].clone();
        goal["when"] = json!("expansionTech");
        goal["area"] = json!("");
        goal["need"] = json!(1);
        goal["then"] = json!("goal");
        goal["count"] = json!(1);
        goal["text"] = json!("AoC Epoch XV temple stage");
        let mut win = goal.clone();
        win["when"] = json!("goals");
        win["then"] = json!("victory");
        win["text"] = json!("");
        s["rules"] = json!([goal, win]);
        let parsed = Scenario::parse(s.to_string().as_bytes()).unwrap();
        let f = Frame {
            tick: 10,
            history: vec![[0, 0], [0, 0]],
            expansion_tech: 1,
            ..Frame::default()
        };
        assert_eq!(parsed.events(&f), Some(1));
        // EE rejects expansionTech and Epoch 15.
        let mut ee = s.clone();
        ee["profile"] = json!("EE");
        ee["age"] = json!(14);
        assert_eq!(Scenario::parse(ee.to_string().as_bytes()).err(), Some(300));
        // v2 rejects v3 gold/iron and v3 triggers.
        let mut v2 = s.clone();
        v2["version"] = json!(2);
        assert_eq!(Scenario::parse(v2.to_string().as_bytes()).err(), Some(1));
    }
    #[test]
    fn totals_count_distinct_completed_goals_only_in_campaigns() {
        let mut s = story();
        let mut end = s["rules"][0].clone();
        end["when"] = json!("goals");
        end["area"] = json!("");
        end["need"] = json!(2);
        let mut goal = end.clone();
        goal["when"] = json!("research");
        goal["then"] = json!("goal");
        goal["count"] = json!(1);
        goal["text"] = json!("Research");
        let mut guard = goal.clone();
        guard["when"] = json!("soldiers");
        s["rules"] = json!([goal, guard, end]);
        assert!(Scenario::parse(s.to_string().as_bytes()).is_err());
        s["version"] = json!(2);
        let s = Scenario::parse(s.to_string().as_bytes()).unwrap();
        let mut f = Frame {
            tick: 12,
            history: vec![[1, 8], [0, 0], [0, 0]],
            soldiers: 2,
            ..Frame::default()
        };
        assert_eq!(s.events(&f), Some(2));
        f.history[1] = [1, 12];
        f.tick += 1;
        assert_eq!(s.events(&f), Some(4));
    }
    #[test]
    fn boundary_is_inclusive_and_repeats_wait_for_the_prior_activation() {
        let s = Scenario::parse(story().to_string().as_bytes()).unwrap();
        let mut f = Frame {
            tick: 4,
            history: vec![[0, 0]],
            units: vec![(0, 2.5, 7.)],
            wood: 0,
            food: 0,
            citizens: 0,
            ..Frame::default()
        };
        assert_eq!(s.events(&f), Some(0));
        f.tick = 5;
        assert_eq!(s.events(&f), Some(1));
        f.history[0] = [1, 5];
        f.tick = 14;
        assert_eq!(s.events(&f), Some(0));
        f.tick = 15;
        assert_eq!(s.events(&f), Some(1));
        f.units[0].1 = 2.500001;
        assert_eq!(s.events(&f), Some(0));
        f.units[0] = (1, 0., 7.);
        assert_eq!(s.events(&f), Some(0));
        f.units[0].0 = 0;
        f.history[0] = [3, 25];
        f.tick = 35;
        assert_eq!(s.events(&f), Some(0));
    }
}
