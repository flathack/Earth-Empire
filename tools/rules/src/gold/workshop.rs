//! Static cross-check only. Byte 245 is a marker, not a runtime availability rule.
use super::{Database, DockLine, Event, Profile, Result, indexed, number};
use earth_sim::siege;
use std::collections::BTreeMap;

#[derive(Debug, PartialEq, Eq)]
struct Tech {
    age: u32,
    kind: u32,
    object: u32,
    marker: u8,
    requirements: [u32; 4],
    event_slot: u32,
}

fn workshop(mut tree: &[u8], ages: u32, width: usize) -> Result<BTreeMap<u32, Tech>> {
    let mut rows = BTreeMap::new();
    let mut dock = std::collections::BTreeSet::new();
    for age in 1..=ages {
        let last = number(tree.get(..4).ok_or("short technology block")?);
        tree = &tree[4..];
        if last > 4095 {
            return Err("invalid technology count");
        }
        for _ in 0..=last {
            let row = tree.get(..width).ok_or("short technology record")?;
            tree = &tree[width..];
            let count = number(&row[width - 4..]) as usize;
            if count >= 1024 {
                return Err("invalid number of training sites");
            }
            let sites = tree.get(..count * 4).ok_or("short site list")?;
            tree = &tree[count * 4..];
            if row[0] == 0 {
                continue;
            }
            let key = number(&row[104..]);
            for line in [DockLine::Frigate, DockLine::Ferry] {
                if let Some(index) = line
                    .keys()
                    .iter()
                    .position(|r| key != 0 && (key == r[0] || key == r[2]))
                {
                    super::dock_tech(row, sites, age, ages, line, index)?;
                    if !dock.insert(key) {
                        return Err("duplicate dock technology");
                    }
                }
            }
            let entry = Tech {
                age,
                kind: number(&row[188..]),
                object: number(&row[172..]),
                marker: row[245],
                requirements: std::array::from_fn(|i| number(&row[156 + i * 4..])),
                event_slot: number(&row[116..]),
            };
            if entry.requirements.contains(&4094) || (entry.object == 738 && key != 4094) {
                return Err("unexpected Scorpion dependency");
            }
            if !sites.as_chunks::<4>().0.iter().any(|s| number(s) == 63) {
                if key == 4094 {
                    return Err("unexpected Scorpion training site");
                }
                continue;
            }
            // The workshop clock advances 500 source milliseconds per game tick.
            if let Some((tower, upgrade)) = match key {
                4022 => Some((103, false)),
                6091 => Some((308, false)),
                6092 => Some((308, true)),
                _ => None,
            } {
                let resources = [148, 124, 136, 144].map(|offset| number(&row[offset..]));
                let expected = std::array::from_fn(|i| siege::gun_cost(tower, upgrade, i as u32));
                if resources != expected
                    || number(&row[152..]) != 500 * siege::siege_ticks(tower, upgrade)
                {
                    return Err("tower prices or production times changed");
                }
            }
            if rows.insert(key, entry).is_some() {
                return Err("duplicate workshop key");
            }
        }
    }
    if !tree.is_empty() {
        return Err("trailing technology data");
    }
    let expected = (super::FRIGATES.len() + super::FERRIES.len()) * 2 - 2;
    if ages >= earth_sim::navy::raft_epoch() && dock.len() != expected {
        return Err("missing dock technology");
    }
    Ok(rows)
}

pub(super) fn check(
    profile: Profile,
    tree: &[u8],
    objects: &[u8],
    db: &Database,
    effects: &[u8],
) -> Result<()> {
    let (ages, width, stride) = match profile {
        Profile::EE => (14, 1948, 68),
        Profile::AoC => (15, 1960, 88),
    };
    let rows = workshop(tree, ages, if ages == 15 { 272 } else { 268 })?;
    let units = rows.iter().filter(|(_, r)| r.kind == 1).collect::<Vec<_>>();
    let marked = units
        .iter()
        .filter(|(_, r)| r.marker != 0)
        .map(|(key, _)| **key)
        .collect::<Vec<_>>();
    let expected: &[u32] = if profile == Profile::AoC {
        &[4094]
    } else {
        &[]
    };
    if units.len() != 21 + expected.len() || marked != expected {
        return Err("unexpected workshop markers");
    }
    for (key, age, object, prereq, capacity) in [
        (4022, 4, 103, 0, 8),
        (6091, 6, 308, 6092, 12),
        (4038, 4, 14, 0, 0),
        (6037, 6, 144, 6088, 0),
        (4094, 4, 738, 0, 0),
    ] {
        if key == 4094 && profile == Profile::EE {
            if rows.contains_key(&key) || number(objects) > 738 {
                return Err("unexpected EE Scorpion");
            }
            continue;
        }
        let marker = u8::from(key == 4094);
        if rows.get(&key)
            != Some(&Tech {
                age,
                kind: 1,
                object,
                marker,
                requirements: [prereq, 0, 0, 0],
                event_slot: 0,
            })
        {
            return Err("workshop training link changed");
        }
        let row = indexed(objects, width, 116, object)?;
        if number(&row[432..]) != capacity || siege::siege_tower_capacity(object) != capacity {
            return Err("workshop capacity changed");
        }
        if capacity > 0
            && (number(&row[120..]) != siege::siege_hp(object)
                || number(&row[192..]) != siege::siege_attack(object)
                || number(&row[148..]) != ((2. * siege::siege_speed(object)) as f32).to_bits())
        {
            return Err("tower durability, attack or movement changed");
        }
        if key == 4094 && (number(&row[120..]), number(&row[192..])) != (180, 75) {
            return Err("Scorpion stats changed");
        }
    }
    for (key, slot, event, old, new, from, to) in [
        (6088, 409, 477, 4038, 6037, 14, 144),
        (6092, 419, 487, 4022, 6091, 103, 308),
    ] {
        if !rows
            .get(&key)
            .is_some_and(|r| r.kind == 7 && r.age == 6 && r.event_slot == slot && r.marker == 0)
        {
            return Err("workshop upgrade link changed");
        }
        if db.event_slots.get(&slot) != Some(&Event(event)) {
            return Err("workshop event slot mismatch");
        }
        let chain = db
            .chains
            .get(&Event(event))
            .ok_or("missing workshop upgrade")?;
        let actions = chain
            .iter()
            .map(|id| {
                let row = &effects[db.slots[id].0 * stride..];
                (
                    number(&row[32..]),
                    number(&row[40..]),
                    number(&row[20..]),
                    number(&row[24..]),
                )
            })
            .collect::<Vec<_>>();
        let none = u32::MAX;
        if actions
            != [
                (8, new, none, none),
                (9, old, none, none),
                (19, new, from, to),
            ]
        {
            return Err("workshop upgrade effects changed");
        }
    }
    for id in db.chains.values().flatten() {
        let row = &effects[db.slots[id].0 * stride..];
        let kind = number(&row[32..]);
        if (matches!(kind, 8 | 9 | 19) && number(&row[40..]) == 4094)
            || (kind == 19 && [number(&row[20..]), number(&row[24..])].contains(&738))
        {
            return Err("explicit Scorpion effect found");
        }
    }
    println!(
        "{profile:?}: {} workshop units, {} marked, tower capacities 8/12, both upgrade paths verified",
        units.len(),
        marked.len()
    );
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn varying_headers_and_site_lists_are_bounded() {
        for width in [268, 272] {
            let mut data = vec![0u8; 4 + width + 8];
            let row = &mut data[4..];
            row[0] = 1;
            row[104..108].copy_from_slice(&4094u32.to_le_bytes());
            row[245] = 1;
            row[width - 4] = 2;
            row[width + 4] = 63;
            assert_eq!(workshop(&data, 1, width).unwrap()[&4094].marker, 1);
            for end in 0..data.len() {
                assert!(workshop(&data[..end], 1, width).is_err())
            }
            data.push(0);
            assert!(workshop(&data, 1, width).is_err());
            data.pop();
            data[4 + 156..4 + 160].copy_from_slice(&4094u32.to_le_bytes());
            assert!(workshop(&data, 1, width).is_err());
        }
    }
}
