//! Work ticks for one unboosted citizen on a new globe match.
use earth_sim::globe::system::{Command, EntityKind, EntityOrder, EpochProfile, Setup, System};
use earth_sim::harvest::{CAPACITY, gather_interval};

fn start(revised: bool) -> System {
    System::with_landscape(42, 2, 0, 1, 2048, EpochProfile::Expansion, vec![], 1)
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

fn gather_load(kind: EntityKind, revised: bool) -> (u32, u32, u32) {
    let mut system = start(revised);
    let town = own(&system, EntityKind::TownCentre);
    let worker = own(&system, EntityKind::Villager);
    let source = nearest(&system, town, kind);
    system
        .command(
            0,
            Command::Gather {
                unit_id: worker,
                resource_id: source,
            },
        )
        .unwrap();
    let mut first = None;
    let mut full = None;
    for t in 1..=400 {
        system.step();
        let unit = system.entity(worker).unwrap();
        if first.is_none() && unit.carry > 0 {
            first = Some(t);
        }
        if unit.carry >= CAPACITY {
            full = Some(t);
            break;
        }
        assert_ne!(unit.order, EntityOrder::Idle, "{kind:?} stalled at {t}");
    }
    (
        first.expect("first unit"),
        full.expect("full load"),
        gather_interval(revised),
    )
}

#[test]
fn reference_tempo_needs_three_work_ticks_per_unit() {
    assert_eq!(gather_interval(false), 2000);
    assert_eq!(gather_interval(true), 3000);
    for kind in [
        EntityKind::Tree,
        EntityKind::Stone,
        EntityKind::Gold,
        EntityKind::Iron,
        EntityKind::Berries,
    ] {
        let (first_old, full_old, _) = gather_load(kind, false);
        let (first_new, full_new, _) = gather_load(kind, true);
        assert_eq!(full_old - first_old, 18, "{kind:?} old load span");
        assert_eq!(full_new - first_new, 27, "{kind:?} revised load span");
    }
}

#[test]
fn first_wood_delivery_keeps_approach_work_and_return_apart() {
    let mut system = start(true);
    let town = own(&system, EntityKind::TownCentre);
    let worker = own(&system, EntityKind::Villager);
    let tree = nearest(&system, town, EntityKind::Tree);
    let start_wood = system.players()[0].stock.wood;
    system
        .command(
            0,
            Command::Gather {
                unit_id: worker,
                resource_id: tree,
            },
        )
        .unwrap();
    let mut outbound = 0;
    let mut work = 0;
    let mut inbound = 0;
    for t in 1..=400 {
        let before = system.entity(worker).unwrap().clone();
        system.step();
        let after = system.entity(worker).unwrap();
        if system.players()[0].stock.wood != start_wood {
            assert_eq!(before.carry, CAPACITY);
            assert_eq!(after.carry, 0);
            assert_eq!(system.players()[0].stock.wood, start_wood + CAPACITY);
            assert!(outbound > 0 && work >= 30 && inbound > 0, "t={t}");
            return;
        } else if after.up != before.up {
            if before.carry > 0 {
                inbound += 1;
            } else {
                outbound += 1;
            }
        } else if after.carry > before.carry
            || matches!(
                after.order,
                EntityOrder::Gather {
                    effort: Some(_),
                    ..
                }
            ) && after.order != before.order
        {
            work += 1;
        }
    }
    panic!("no wood delivery");
}
