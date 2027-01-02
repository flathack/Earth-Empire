//! Measure one citizen gathering wood, stone, gold, iron and berries.
//! These are Dawn to Orbit scenario values, not observations from the original games.
use earth_sim::globe::system::{Command, EntityKind, EntityOrder, EpochProfile, Setup, System};
use earth_sim::harvest::{CAPACITY, gather_interval};
use serde_json::{Value, json};

const TICKS_PER_SECOND: u32 = 10;
const SEED: u32 = 42;
const KINDS: [EntityKind; 5] = [
    EntityKind::Tree,
    EntityKind::Stone,
    EntityKind::Gold,
    EntityKind::Iron,
    EntityKind::Berries,
];

fn resource_name(kind: EntityKind) -> &'static str {
    match kind {
        EntityKind::Tree => "tree",
        EntityKind::Stone => "stone",
        EntityKind::Gold => "gold",
        EntityKind::Iron => "iron",
        EntityKind::Berries => "berries",
        _ => "other",
    }
}

fn stock_of(system: &System, kind: EntityKind) -> u32 {
    let stock = system.players()[0].stock;
    match kind {
        EntityKind::Berries => stock.food,
        EntityKind::Tree => stock.wood,
        EntityKind::Stone => stock.stone,
        EntityKind::Gold => stock.gold,
        EntityKind::Iron => stock.iron,
        _ => 0,
    }
}

fn own(system: &System, kind: EntityKind) -> u32 {
    system
        .entities()
        .iter()
        .find(|e| e.owner == Some(0) && e.kind == kind)
        .unwrap()
        .id
}

fn nearest(system: &System, town: u32, kind: EntityKind) -> u32 {
    system
        .entities()
        .iter()
        .filter(|e| e.kind == kind && e.body_id == 0 && e.hp > 0)
        .min_by(|a, b| {
            system
                .surface_distance(town, a.id)
                .unwrap()
                .total_cmp(&system.surface_distance(town, b.id).unwrap())
        })
        .unwrap()
        .id
}

fn effort_of(order: EntityOrder) -> Option<u32> {
    match order {
        EntityOrder::Gather { effort, .. } => effort,
        _ => None,
    }
}

fn start(revised: bool) -> System {
    System::with_landscape(SEED, 2, 0, 1, 2048, EpochProfile::Expansion, vec![], 1)
        .and_then(|system| system.with_shared_sites(true))
        .and_then(|system| {
            system.with_setup(Some(Setup {
                deathmatch: false,
                extra_groves: false,
                speed: 1.,
            }))
        })
        .map(System::continuous_harvest)
        .map(|system| system.with_reference_tempo(revised))
        .map(|system| system.with_quick_walk(revised))
        .unwrap()
}

fn measure(kind: EntityKind, revised: bool) -> Value {
    let mut system = start(revised);
    let town = own(&system, EntityKind::TownCentre);
    let worker = own(&system, EntityKind::Villager);
    let source = nearest(&system, town, kind);
    let start_stock = stock_of(&system, kind);
    let start_hp = system.entity(source).unwrap().hp;
    let worker_up = system.entity(worker).unwrap().up;
    let source_up = system.entity(source).unwrap().up;
    system
        .command(
            0,
            Command::Gather {
                unit_id: worker,
                resource_id: source,
            },
        )
        .unwrap();

    let mut ticks = json!({
        "outbound": 0,
        "inbound": 0,
        "work": 0,
        "delivery": 0,
        "idle": 0
    });
    let mut delivered = 0u32;
    let mut first_delivery = None;
    let mut first_unit = None;
    let mut samples = Vec::new();
    let horizon = 300 * TICKS_PER_SECOND;

    for t in 1..=horizon {
        let before = system.entity(worker).unwrap().clone();
        let stock = stock_of(&system, kind);
        system.step();
        let after = system.entity(worker).unwrap();
        let credited = stock_of(&system, kind);
        if credited != stock {
            assert!(before.carry > 0 && after.carry == 0);
            delivered += before.carry;
            ticks["delivery"] = json!(ticks["delivery"].as_u64().unwrap() + 1);
            first_delivery.get_or_insert(t);
        } else if after.up != before.up {
            let key = if before.carry > 0 {
                "inbound"
            } else {
                "outbound"
            };
            ticks[key] = json!(ticks[key].as_u64().unwrap() + 1);
        } else if after.carry > before.carry
            || effort_of(after.order).is_some() && effort_of(after.order) != effort_of(before.order)
        {
            ticks["work"] = json!(ticks["work"].as_u64().unwrap() + 1);
            if first_unit.is_none() && after.carry > before.carry {
                first_unit = Some(t);
            }
        } else {
            ticks["idle"] = json!(ticks["idle"].as_u64().unwrap() + 1);
        }
        if t != 60 * TICKS_PER_SECOND && t != horizon {
            continue;
        }
        let counted = ticks["outbound"].as_u64().unwrap()
            + ticks["inbound"].as_u64().unwrap()
            + ticks["work"].as_u64().unwrap()
            + ticks["delivery"].as_u64().unwrap()
            + ticks["idle"].as_u64().unwrap();
        assert_eq!(counted, u64::from(t));
        samples.push(json!({
            "seconds": t / TICKS_PER_SECOND,
            "ticks": ticks,
            "delivered": delivered,
            "cargo": after.carry,
            "stock": credited,
            "credited": credited - start_stock,
        }));
    }

    json!({
        "map": "globe",
        "kind": resource_name(kind),
        "revised": revised,
        "interval": gather_interval(revised),
        "capacity": CAPACITY,
        "worker": worker_up,
        "source": source_up,
        "sourceHp": start_hp,
        "startStock": start_stock,
        "firstUnitTick": first_unit,
        "firstDeliveryTick": first_delivery,
        "samples": samples,
    })
}

fn main() {
    let mut runs = Vec::new();
    for revised in [false, true] {
        for kind in KINDS {
            runs.push(measure(kind, revised));
        }
    }
    let data = json!({
        "ticksPerSecond": TICKS_PER_SECOND,
        "seed": SEED,
        "startEpoch": 1,
        "runs": runs,
    });
    println!("{}", serde_json::to_string_pretty(&data).unwrap());
}
