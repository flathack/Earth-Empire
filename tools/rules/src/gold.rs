//! Native, read-only audit. No strings, tables or logs are written or bundled.
//! External codes and array positions occupy different namespaces.
mod workshop;
use earth_rules::Profile;
use earth_sim::{navy, transport};
use std::collections::{BTreeMap, BTreeSet};
use std::io::{self, Read};

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
struct Event(u32);
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
struct Effect(u32);
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct Slot(usize);
type Chains = BTreeMap<Event, Vec<Effect>>;
type Result<T> = std::result::Result<T, &'static str>;

struct Database {
    event_slots: BTreeMap<u32, Event>,
    slots: BTreeMap<Effect, Slot>,
    chains: Chains,
}

fn number(bytes: &[u8]) -> u32 {
    u32::from_le_bytes(bytes[..4].try_into().unwrap())
}

fn database(events: &[u8], effects: &[u8], width: usize) -> Result<Database> {
    let mut slots = BTreeMap::new();
    if !effects.len().is_multiple_of(width) {
        return Err("partial effect row");
    }
    for (index, row) in effects.chunks_exact(width).enumerate() {
        let code = Effect(number(row));
        if code.0 == 0 {
            continue;
        }
        if index == 0
            || number(&row[4..]) as usize != index
            || slots.insert(code, Slot(index)).is_some()
        {
            return Err("duplicate effect code or invalid slot");
        }
    }
    let mut chains = Chains::new();
    let mut tail = events;
    let mut event_slots = BTreeMap::new();
    for index in 0..1500 {
        let header = tail.get(..108).ok_or("short event header")?;
        let code = Event(number(&header[100..]));
        let count = number(&header[104..]) as usize;
        if count > 2000 {
            return Err("invalid event length");
        }
        let row = tail.get(108..108 + count * 4).ok_or("short effect list")?;
        tail = &tail[108 + count * 4..];
        if code.0 == 0 {
            if count != 0 || header[0] != 0 {
                return Err("event without code");
            }
            continue;
        }
        event_slots.insert(index, code);
        let mut chain = Vec::with_capacity(count);
        for id in row.as_chunks::<4>().0 {
            let slot = number(id) as usize;
            if slot >= effects.len() / width {
                return Err("missing effect slot");
            }
            let effect = Effect(number(&effects[slot * width..]));
            if slots.get(&effect) != Some(&Slot(slot)) {
                return Err("empty effect slot");
            }
            chain.push(effect);
        }
        if chains.insert(code, chain).is_some() {
            return Err("duplicate event code");
        }
    }
    if !tail.is_empty() {
        return Err("trailing event bytes");
    }
    Ok(Database {
        slots,
        chains,
        event_slots,
    })
}

fn log_chains(log: &[u8]) -> Result<Chains> {
    let mut chains = Chains::new();
    let mut index = 0;
    for line in log.split(|c| *c == b'\n') {
        let line = line.trim_ascii_start();
        if !line.starts_with(b"EventDetails Record") {
            continue;
        }
        let line = std::str::from_utf8(line).map_err(|_| "invalid link line")?;
        let (record, rest) = line["EventDetails Record".len()..]
            .trim_start()
            .strip_prefix('[')
            .and_then(|s| s.split_once(']'))
            .ok_or("missing record number")?;
        if record.parse::<usize>() != Ok(index) {
            return Err("nonconsecutive log record");
        }
        index += 1;
        let (event, rest) = rest
            .trim_start()
            .strip_prefix('=')
            .map(str::trim_start)
            .and_then(|s| s.strip_prefix("EventID{"))
            .and_then(|s| s.split_once('}'))
            .ok_or("invalid event field")?;
        let effect = rest
            .trim()
            .strip_prefix("and")
            .map(str::trim_start)
            .and_then(|s| s.strip_prefix("EffectID{"))
            .and_then(|s| s.strip_suffix('}'))
            .ok_or("invalid effect field")?;
        let event = Event(event.trim().parse().map_err(|_| "invalid event code")?);
        let effect = Effect(effect.trim().parse().map_err(|_| "invalid effect code")?);
        chains.entry(event).or_default().push(effect);
    }
    if index == 0 {
        return Err("missing conversion links");
    }
    Ok(chains)
}

fn counts(db: &Database) -> (usize, usize, usize, usize) {
    let unique = db.chains.values().flatten().collect::<BTreeSet<_>>();
    (
        db.chains.len(),
        db.slots.len(),
        db.chains.values().map(Vec::len).sum(),
        unique.len(),
    )
}

// Compare within each event. The file order of the events differs between
// the log and the database. Keep duplicates and original positions intact.
fn compare(db: &Database, log: &Chains) -> Result<Vec<(Event, usize, Effect, Effect)>> {
    if log.keys().any(|e| !db.chains.contains_key(e)) {
        return Err("unknown logged event");
    }
    let mut changes = vec![];
    for (event, actual) in &db.chains {
        let expected = log.get(event).map_or(&[][..], Vec::as_slice);
        if expected.len() != actual.len() {
            return Err("effect count mismatch");
        }
        for (i, (&a, &b)) in expected.iter().zip(actual).enumerate() {
            if a != b {
                changes.push((*event, i + 1, a, b))
            }
        }
    }
    Ok(changes)
}

fn part(reader: &mut impl Read) -> Result<Vec<u8>> {
    let mut size = [0; 4];
    reader.read_exact(&mut size).map_err(|_| "missing input")?;
    let size = number(&size) as usize;
    if !(1..=2_000_000).contains(&size) {
        return Err("invalid input length");
    }
    let mut bytes = vec![0; size];
    reader.read_exact(&mut bytes).map_err(|_| "short input")?;
    Ok(bytes)
}

// A type change may refer to a source object or an entire unit group.
// The destination is always an object. Leave all asset labels in memory.
fn indexed(data: &[u8], width: usize, offset: usize, id: u32) -> Result<&[u8]> {
    if data.len() < 4
        || (number(data) as usize).checked_mul(width) != Some(data.len() - 4)
        || id >= number(data)
    {
        return Err("invalid table size or record index");
    }
    let start = 4 + id as usize * width;
    let row = &data[start..start + width];
    if row[0] == 0 || number(&row[offset..]) != id {
        return Err("empty or mismatched record");
    }
    Ok(row)
}

// Production key/id, upgrade key/id, event slot and projectile, by hull.
#[rustfmt::skip]
const FRIGATES: [[u32;6];11] = [
    [2001,457,0,0,0,256],
    [3041,842,3042,843,347,716],
    [4035,459,4084,713,365,716],
    [5015,456,5084,714,367,716],
    [6038,496,6085,721,385,716],
    [7004,460,7081,715,369,84],
    [8007,499,8084,716,371,84],
    [9020,501,9082,717,373,84],
    [10051,844,10052,845,534,289],
    [11041,492,11044,718,379,289],
    [13040,668,13042,719,381,u32::MAX],
];

// The two chains have different build costs but the same event format.
// The projectile field must be empty for the unarmed transports.
#[rustfmt::skip]
const FERRIES: [[u32;6];transport::HULLS.len()] = [
    [2002,462,0,0,0,u32::MAX],
    [3039,657,3081,699,337,u32::MAX],
    [4108,464,4109,700,339,u32::MAX],
    [8020,466,8081,701,341,u32::MAX],
    [10028,468,10027,702,343,u32::MAX],
    [13095,465,13096,703,345,u32::MAX],
];

#[derive(Clone, Copy)]
enum DockLine {
    Frigate,
    Ferry,
}

impl DockLine {
    fn keys(self) -> &'static [[u32; 6]] {
        match self {
            Self::Frigate => &FRIGATES,
            Self::Ferry => &FERRIES,
        }
    }

    fn object(self, level: u32) -> u32 {
        match self {
            Self::Frigate => navy::frigate_object(level),
            Self::Ferry => transport::ferry_object(level),
        }
    }
}

// Called from the bounded technology reader before the workshop-site filter.
fn dock_tech(
    row: &[u8],
    sites: &[u8],
    age: u32,
    ages: u32,
    line: DockLine,
    index: usize,
) -> Result<()> {
    let get = |offset: usize| number(&row[offset..]);
    let level = index as u32;
    let keys = line.keys();
    let [build, build_id, upgrade, upgrade_id, slot, _] = keys[index];
    let upgrading = index > 0 && get(104) == upgrade;
    let (key, id, event, kind, object, previous) = if upgrading {
        (upgrade, upgrade_id, slot, 7, 0, keys[index - 1][2])
    } else {
        (build, build_id, 0, 1, line.object(level), upgrade)
    };
    let (epoch, wood, iron, ticks) = match line {
        DockLine::Frigate if upgrading => {
            let cost = navy::frigate_cost(level);
            (
                navy::frigate_epoch(level),
                cost,
                cost,
                navy::frigate_ticks(level),
            )
        }
        DockLine::Frigate => (
            navy::frigate_epoch(level),
            navy::raft_wood(),
            navy::raft_iron(),
            navy::raft_ticks(),
        ),
        DockLine::Ferry if upgrading => (
            transport::ferry_epoch(level),
            transport::HULLS[index].upgrade_wood,
            0,
            transport::ferry_upgrade_ticks(),
        ),
        DockLine::Ferry => (
            transport::ferry_epoch(level),
            transport::ferry_wood(),
            0,
            transport::ferry_ticks(),
        ),
    };
    if age != epoch
        || sites != 36u32.to_le_bytes()
        || [100, 104, 108, 112, 116].map(get) != [id, key, age - 1, ages, event]
        || get(172) != object
        || get(188) != kind
        || row[245] != 0
        || [124, 128, 132, 136, 140, 144, 148].map(get) != [wood, 0, 0, 0, 0, iron, 0]
        || get(152) != ticks * 500
        || [156, 160, 164, 168].map(get) != [previous, 0, 0, 0]
    {
        return Err("unexpected dock technology record");
    }
    Ok(())
}

fn dock_effects(
    line: DockLine,
    index: usize,
    db: &Database,
    effects: &[u8],
    stride: usize,
) -> Result<()> {
    let keys = line.keys();
    let [build, _, _, _, slot, _] = keys[index];
    let event = db.event_slots.get(&slot).ok_or("missing dock event")?;
    let chain = db.chains.get(event).ok_or("missing dock effect chain")?;
    let level = index as u32;
    let none = u32::MAX;
    let mut expected = vec![
        [8, build, none, none],
        [9, keys[index - 1][0], none, none],
        [19, build, line.object(level - 1), line.object(level)],
    ];
    if let Some(next) = keys.get(index + 1) {
        expected.push([8, next[2], none, none]);
    }
    let mut actual = chain
        .iter()
        .map(|id| {
            let row = &effects[db.slots[id].0 * stride..];
            [32, 40, 20, 24].map(|offset| number(&row[offset..]))
        })
        .collect::<Vec<_>>();
    actual.sort_unstable();
    expected.sort_unstable();
    if actual != expected {
        return Err("dock upgrade effects mismatch");
    }
    Ok(())
}

fn check_objects(
    catalogue: &earth_rules::Catalogue,
    db: &Database,
    effects: &[u8],
    objects: &[u8],
    groups: &[u8],
) -> Result<()> {
    let (width, stride, total) = match catalogue.profile {
        Profile::EE => (1948, 68, 157),
        Profile::AoC => (1960, 88, 181),
    };
    if navy::frigate_count() as usize != FRIGATES.len() {
        return Err("frigate level count mismatch");
    }
    for (index, entry) in FRIGATES.iter().enumerate() {
        let level = index as u32;
        let hull = indexed(objects, width, 116, navy::frigate_object(level))?;
        let field = |offset: usize| number(&hull[offset..]);
        if field(120) != navy::frigate_hp(level)
            || field(192) != navy::frigate_attack(level)
            || field(132) != (navy::frigate_range(level) as f32).to_bits()
            || field(136) != (navy::frigate_sight(level) as f32).to_bits()
            || field(140) != (navy::frigate_reload(level) as f32 / 2.).to_bits()
            || field(148) != (navy::frigate_speed(level) as f32 / 100.).to_bits()
            || [104, 188, 220, 224].map(field)
                != [
                    navy::frigate_family(level),
                    navy::frigate_weapon(level),
                    entry[5],
                    navy::frigate_class(level),
                ]
            || [196, 200, 204, 208, 212, 216].map(field)
                != std::array::from_fn(|w| navy::frigate_armour(level, w as u32))
        {
            return Err("frigate object mismatch");
        }
        if index > 0 {
            dock_effects(DockLine::Frigate, index, db, effects, stride)?;
        }
    }
    println!(
        "{:?}: 11 frigate training and combat records, 10 upgrades and effect chains verified",
        catalogue.profile
    );
    // Candidate cargo fields in both editions. This checks static data,
    // not the outcome of an embarkation in a running Gold match.
    for id in catalogue.passengers() {
        let row = indexed(objects, width, 116, id)?;
        if number(&row[428..]) != earth_sim::transport::transport_slots(3, id) {
            return Err("passenger slot mismatch");
        }
    }
    for boat in earth_sim::fishing::BOATS {
        let row = indexed(objects, width, 116, boat.object)?;
        if number(&row[148..]) != (boat.speed_hundredths as f32 / 100.).to_bits() {
            return Err("fishing speed mismatch");
        }
    }
    for (index, hull) in transport::HULLS.iter().enumerate() {
        let ferry = indexed(objects, width, 116, hull.object)?;
        if number(&ferry[112..]) != hull.epoch
            || number(&ferry[120..]) != hull.hp
            || number(&ferry[192..]) != 0
            || number(&ferry[220..]) != FERRIES[index][5]
        {
            return Err("transport object mismatch");
        }
        if number(&ferry[148..]) != (hull.speed_hundredths as f32 / 100.).to_bits() {
            return Err("transport speed mismatch");
        }
        if number(&ferry[432..]) != hull.slots {
            return Err("transport capacity mismatch");
        }
        if index > 0 {
            dock_effects(DockLine::Ferry, index, db, effects, stride)?;
        }
    }
    println!(
        "{:?}: 6 ferry hulls and training records, 5 upgrades and effect chains verified",
        catalogue.profile
    );
    let families = catalogue.object_families();
    for (&id, &family) in &families {
        let row = indexed(objects, width, 116, id.into())?;
        if number(&row[104..]) != u32::from(family) {
            return Err("target family mismatch");
        }
    }
    let mut changes = Vec::new();
    let mut grouped = 0;
    for code in db.chains.values().flatten() {
        let row = &effects[db.slots[code].0 * stride..];
        if number(&row[32..]) != 19 {
            continue;
        }
        let source = number(&row[20..]);
        let target = number(&row[24..]);
        indexed(objects, width, 116, target)?;
        if source == u32::MAX {
            indexed(groups, 184, 104, number(&row[28..]))?;
            grouped += 1;
        } else {
            indexed(objects, width, 116, source)?;
            changes.push((source as u16, target as u16));
        }
    }
    if changes.len() + grouped != total {
        return Err("unexpected type-change count");
    }
    let pairs = catalogue.upgrade_pairs();
    if !pairs.iter().all(|edge| changes.contains(edge)) {
        return Err("unconfirmed upgrade pair");
    }
    let confirmed = changes.iter().filter(|edge| pairs.contains(edge)).count();
    println!(
        "{:?}: {} object families, {total} type changes ({grouped} group sources), {} catalogue upgrade pairs match {confirmed} references",
        catalogue.profile,
        families.len(),
        pairs.len()
    );
    Ok(())
}

pub fn audit() -> Result<()> {
    let mut reader = io::stdin().lock();
    let catalogues: Vec<earth_rules::Catalogue> =
        serde_json::from_slice(&part(&mut reader)?).map_err(|_| "invalid projection")?;
    earth_rules::validate(&catalogues).map_err(|_| "catalogue validation failed")?;
    for (profile, width, expected) in [
        (Profile::EE, 68, (280, 1042, 976, 940)),
        (Profile::AoC, 88, (317, 1193, 1170, 1091)),
    ] {
        let events = part(&mut reader)?;
        let effects = part(&mut reader)?;
        if effects.len() != 2000 * width {
            return Err("unexpected effect table size");
        }
        let db = database(&events, &effects, width)?;
        let objects = part(&mut reader)?;
        let groups = part(&mut reader)?;
        workshop::check(profile, &part(&mut reader)?, &objects, &db, &effects)?;
        let catalogue = catalogues
            .iter()
            .find(|c| c.profile == profile)
            .ok_or("missing profile")?;
        check_objects(catalogue, &db, &effects, &objects, &groups)?;
        let totals = counts(&db);
        if totals != expected {
            return Err("unexpected Gold database counts");
        }
        println!(
            "{profile:?}: {} events, {} effects, {} references, {} distinct targets",
            totals.0, totals.1, totals.2, totals.3
        );
        if profile == Profile::EE {
            let log = log_chains(&part(&mut reader)?)?;
            let changes = compare(&db, &log)?;
            if changes != [(Event(315), 3, Effect(288), Effect(402))] {
                return Err("unexpected conversion differences");
            }
            println!("EE: 975/976 ordered links agree, one known substitution");
        }
        let references = db
            .chains
            .iter()
            .flat_map(|(event, chain)| {
                chain
                    .iter()
                    .enumerate()
                    .filter(|(_, effect)| **effect == Effect(402))
                    .map(move |(i, _)| (*event, i + 1))
            })
            .collect::<Vec<_>>();
        if db.slots.contains_key(&Effect(288))
            || db.slots.get(&Effect(402)) != Some(&Slot(239))
            || references != [(Event(262), 4), (Event(315), 3)]
        {
            return Err("unexpected shared effect mapping");
        }
        println!("{profile:?}: shared slot verified, logged alternate code absent");
    }
    if reader.read(&mut [0]).map_err(|_| "input error")? != 0 {
        return Err("trailing input");
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn raft_training_checks_dock_requirements_and_all_costs() {
        let mut row = [0; 268];
        for (at, value) in [
            (100, 457u32),
            (104, 2001),
            (108, 1),
            (112, 14),
            (124, 125),
            (144, 125),
            (152, 72000),
            (172, 242),
            (188, 1),
        ] {
            row[at..at + 4].copy_from_slice(&value.to_le_bytes());
        }
        let dock = 36u32.to_le_bytes();
        assert_eq!(dock_tech(&row, &dock, 2, 14, DockLine::Frigate, 0), Ok(()));
        assert!(dock_tech(&row, &dock, 2, 15, DockLine::Frigate, 0).is_err());
        assert!(dock_tech(&row, &63u32.to_le_bytes(), 2, 14, DockLine::Frigate, 0).is_err());
        for at in (124..=172).step_by(4) {
            let mut changed = row;
            changed[at] ^= 1;
            assert!(dock_tech(&changed, &dock, 2, 14, DockLine::Frigate, 0).is_err());
        }
    }

    #[test]
    fn frigate_upgrade_requires_previous_level_and_correct_event() {
        let mut row = [0; 268];
        for (at, value) in [
            (100, 713u32),
            (104, 4084),
            (108, 3),
            (112, 14),
            (116, 365),
            (124, 25),
            (144, 25),
            (152, 90000),
            (156, 3042),
            (188, 7),
        ] {
            row[at..at + 4].copy_from_slice(&value.to_le_bytes());
        }
        let dock = 36u32.to_le_bytes();
        assert_eq!(dock_tech(&row, &dock, 4, 14, DockLine::Frigate, 2), Ok(()));
        for at in [116, 124, 144, 152, 156, 172, 188, 245] {
            let mut changed = row;
            changed[at] ^= 1;
            assert!(dock_tech(&changed, &dock, 4, 14, DockLine::Frigate, 2).is_err());
        }
    }

    #[test]
    fn ferry_training_and_upgrade_use_wood_and_distinct_prerequisites() {
        let dock = 36u32.to_le_bytes();
        for [id, key, slot, wood, ms, previous, object, kind] in [
            [466u32, 8020, 0, 250, 50000, 8081, 112, 1],
            [701, 8081, 341, 90, 75000, 4109, 0, 7],
        ] {
            let mut row = [0; 272];
            for (at, value) in [
                (100, id),
                (104, key),
                (108, 7),
                (112, 15),
                (116, slot),
                (124, wood),
                (152, ms),
                (156, previous),
                (172, object),
                (188, kind),
            ] {
                row[at..at + 4].copy_from_slice(&value.to_le_bytes());
            }
            assert_eq!(dock_tech(&row, &dock, 8, 15, DockLine::Ferry, 3), Ok(()));
            for at in [104, 108, 112, 116, 124, 144, 148, 152, 156, 172, 188, 245] {
                let mut changed = row;
                changed[at] ^= 1;
                assert!(dock_tech(&changed, &dock, 8, 15, DockLine::Ferry, 3).is_err());
            }
        }
    }

    #[test]
    fn ferry_effects_require_the_correct_replacement_and_next_unlock() {
        let none = u32::MAX;
        let mut effects = vec![0; 4 * 68];
        let mut db = Database {
            event_slots: BTreeMap::from([(337, Event(1))]),
            slots: BTreeMap::new(),
            chains: BTreeMap::new(),
        };
        for (i, values) in [
            [8, 3039, none, none],
            [9, 2002, none, none],
            [8, 4109, none, none],
            [19, 3039, 313, 110],
        ]
        .into_iter()
        .enumerate()
        {
            let effect = Effect(i as u32 + 10);
            db.slots.insert(effect, Slot(i));
            db.chains.entry(Event(1)).or_default().push(effect);
            for (offset, value) in [32, 40, 20, 24].into_iter().zip(values) {
                let at = i * 68 + offset;
                effects[at..at + 4].copy_from_slice(&value.to_le_bytes());
            }
        }
        assert_eq!(dock_effects(DockLine::Ferry, 1, &db, &effects, 68), Ok(()));
        for at in [40, 68 + 40, 2 * 68 + 40, 3 * 68 + 20, 3 * 68 + 24] {
            effects[at] ^= 1;
            assert!(dock_effects(DockLine::Ferry, 1, &db, &effects, 68).is_err());
            effects[at] ^= 1;
        }
    }

    fn event(code: u32, links: &[u32]) -> Vec<u8> {
        let mut row = vec![0; 100];
        row.extend(code.to_le_bytes());
        row.extend((links.len() as u32).to_le_bytes());
        for link in links {
            row.extend(link.to_le_bytes())
        }
        row
    }
    fn sample() -> (Vec<u8>, Vec<u8>) {
        let mut events = event(9, &[1, 2, 1]);
        events.extend(event(3, &[1]));
        events.extend(vec![0; 1498 * 108]);
        let effects = [0u32, 0, 45, 1, 71, 2]
            .into_iter()
            .flat_map(u32::to_le_bytes)
            .collect();
        (events, effects)
    }
    fn log(pairs: &[(u32, u32)]) -> Chains {
        let lines = pairs
            .iter()
            .enumerate()
            .map(|(i, (e, v))| {
                format!(
                    "EventDetails Record   [{i}] = EventID{{ {e} }}   and EffectID{{ {v} }}\r\n"
                )
            })
            .collect::<String>();
        log_chains(lines.as_bytes()).unwrap()
    }
    #[test]
    fn compares_local_order_preserving_duplicates() {
        let (events, effects) = sample();
        let db = database(&events, &effects, 8).unwrap();
        assert_eq!(counts(&db), (2, 2, 4, 2));
        let other = log(&[(3, 45), (9, 45), (9, 71), (9, 45)]);
        assert!(compare(&db, &other).unwrap().is_empty());
        let swapped = log(&[(9, 71), (9, 45), (3, 45), (9, 45)]);
        assert_eq!(compare(&db, &swapped).unwrap().len(), 2);
        let replaced = log(&[(9, 45), (9, 66), (3, 45), (9, 45)]);
        assert_eq!(
            compare(&db, &replaced).unwrap(),
            [(Event(9), 2, Effect(66), Effect(71))]
        );
        assert!(compare(&db, &log(&[(9, 45), (9, 71), (3, 45)])).is_err());
        assert!(compare(&db, &log(&[(20, 45)])).is_err());
    }
    #[test]
    fn rejects_invalid_slots_duplicates_and_truncation() {
        let (events, effects) = sample();
        for (offset, bad) in [(108, 0u32), (108, 5), (104, u32::MAX), (220, 9)] {
            let mut rows = events.clone();
            rows[offset..offset + 4].copy_from_slice(&bad.to_le_bytes());
            assert!(database(&rows, &effects, 8).is_err())
        }
        for (offset, bad) in [(16, 45u32), (20, 1), (8, 0)] {
            let mut rows = effects.clone();
            rows[offset..offset + 4].copy_from_slice(&bad.to_le_bytes());
            assert!(database(&events, &rows, 8).is_err())
        }
        assert!(database(&events[..events.len() - 1], &effects, 8).is_err());
        assert!(database(&events, &effects[..effects.len() - 1], 8).is_err());
        assert!(part(&mut &[5, 0, 0, 0, 1][..]).is_err());
    }
    #[test]
    fn checks_indexed_source_and_destination_bounds() {
        let mut data = vec![0; 4 + 2 * 12];
        data[..4].copy_from_slice(&2u32.to_le_bytes());
        data[16] = 1;
        data[24] = 1;
        assert!(indexed(&data, 12, 8, 1).is_ok());
        assert!(indexed(&data, 12, 8, 0).is_err());
        assert!(indexed(&data, 12, 8, 2).is_err());
        assert!(indexed(&data[..27], 12, 8, 1).is_err());
        data[24] = 2;
        assert!(indexed(&data, 12, 8, 1).is_err());
    }
    #[test]
    fn rejects_gaps_and_malformed_log_records() {
        for line in [
            "",
            "EventDetails Record [1] = EventID{9} and EffectID{4}",
            "EventDetails Record [0] = EventID{9} and EffectID{}",
            "EventDetails Record [0] = EventID{9} and EffectID{4} extra",
        ] {
            assert!(log_chains(line.as_bytes()).is_err())
        }
    }
}
