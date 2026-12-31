//! Native and browser WASM parity fixture for AoC Epoch XV, Space & Powers (#83).
//! Only this standalone example exports the trace probe.
use earth_sim::damage::{Hit, Rounding};
use earth_sim::orbit::space::Board;
use earth_sim::orbit::{
    Error, METEOR_RADIUS, ORBITAL_STATION_RADIUS, PowerOrder, Role::*, SPACE_TURRET_RANGE, Sector,
};

const STEPS: usize = 121;
type Row = [u32; 8];
type Trace = [Row; STEPS];

fn hit(attack: f64) -> Hit {
    Hit {
        attack,
        armor: 0.0,
        weapon: 0,
        target_weapon: 0,
        family_percent: 100,
        morale: 0.0,
        morale_limit: 10.0,
        rounding: Rounding::Nearest,
        height_probe: None,
        status_probe: false,
        computer_percent: 100,
    }
}

/// Mode 0: Digital Age (Epoch 13) Spy Satellite stealth detection and AoC -> EE profile switch.
fn trace_digital_and_isolation() -> Trace {
    let mut s = Sector::new(true, 13, 12).unwrap();
    s.assign_civ(0, 9).unwrap(); // Camouflage
    s.assign_civ(1, 20).unwrap(); // TownCloak
    let soldier = s.add(0, Infantry, [-30.0, 0.0], 100).unwrap();
    let _enemy_watcher = s.add(1, Infantry, [-24.0, 0.0], 100).unwrap();
    let town = s.add(1, Town, [34.0, 0.0], 1000).unwrap();
    let hidden_ally = s.add(1, Infantry, [28.0, 0.0], 100).unwrap();
    let _spotter = s.add(0, Infantry, [22.0, 0.0], 100).unwrap();
    let mut sat = None;

    std::array::from_fn(|i| {
        if i > 0 {
            s.step();
        }
        match i {
            20 => {
                s.activate_power(0, PowerOrder::Camouflage { unit: soldier })
                    .unwrap();
                s.activate_power(1, PowerOrder::TownCloak { town }).unwrap();
            }
            35 => {
                // Deploy Spy Satellite in Digital Age (Epoch 13) over Planet Beta -> reveals TownCloak.
                sat = Some(s.add(0, SpySatellite, [30.0, 0.0], 100).unwrap());
            }
            60 => {
                // Profile switch from AoC to EE strips every power, cloak and AoC assignment.
                s.hurt(sat.unwrap(), 100).unwrap();
                s.switch_profile(false).unwrap();
                assert_eq!(s.assign_civ(0, 9), Err(Error::Profile));
                assert_eq!(
                    s.activate_power(0, PowerOrder::Camouflage { unit: soldier }),
                    Err(Error::Profile)
                );
            }
            _ => {}
        }
        [
            s.tick() as u32,
            u32::from(s.expansion()),
            u32::from(s.epoch()),
            s.civ_power(0).map_or(0, |p| p.id()),
            u32::from(s.is_cloaked(soldier)),
            u32::from(s.is_cloaked(hidden_ally)),
            u32::from(s.visible_to(0, hidden_ally)),
            u32::from(sat.is_some()),
        ]
    })
}

/// Mode 1: Space Age (Epoch 15) Space Dock border, Hospital Space Dock Repair, Carrier/Fighters,
/// Space Transport ground<->space<->ground transition, Space Turret, Anti-Missile, Robotic Farm,
/// Orbital Station morale aura + real Hit damage, and Meteor Storm in space.
fn trace_space_age() -> Trace {
    let mut s = Sector::new(true, 15, 30).unwrap();
    s.assign_civ(0, 18).unwrap(); // MissileBase
    s.assign_civ(1, 14).unwrap(); // CyberNinja

    let _hospital = s.add(0, Hospital, [-34.0, 0.0], 900).unwrap();
    let dock = s.add(0, SpaceDock, [-16.0, 0.0], 1200).unwrap();
    let farm = s.add(0, Farm, [-34.0, 8.0], 250).unwrap();
    let missile_base = s.add(0, MissileBase, [-30.0, -8.0], 600).unwrap();
    let prophet = s.add(0, Prophet, [-17.0, 5.0], 150).unwrap();
    let soldier = s.add(0, Infantry, [-17.0, 0.0], 100).unwrap();

    let transport = s.build_ship(dock, SpaceTransport).unwrap();
    let carrier = s.build_ship(dock, SpaceCarrier).unwrap();
    let corvette = s.build_ship(dock, SpaceCorvette).unwrap();
    s.hurt(corvette, 100).unwrap(); // 120/220 HP
    s.relocate(corvette, [-7.0, 0.0]).unwrap(); // 9.0 m from dock (needs Hospital upgrade to repair)
    s.relocate(carrier, [-4.0, -10.0]).unwrap();
    let fighter = s.carrier_build_fighter(carrier).unwrap();

    let station = s.add(0, OrbitalStation, [0.0, -4.0], 1500).unwrap();
    let _battery = s.add(1, AntiMissileBattery, [34.0, 0.0], 500).unwrap();
    let _turret = s.add(1, SpaceTurret, [20.0, 0.0], 500).unwrap();
    let meteor_target = s.add(1, SpaceCorvette, [METEOR_RADIUS, 20.0], 220).unwrap();
    let enemy_raider = s
        .add(1, SpaceCorvette, [0.0, -4.0 - ORBITAL_STATION_RADIUS], 220)
        .unwrap();

    // Start Hospital Space Dock Repair, upgrade Farm -> RoboticFarm, board SpaceTransport,
    // launch strategic missile into AntiMissileBattery umbrella, launch Fighter.
    s.research_space_dock_repair(0).unwrap();
    s.upgrade_to_robotic_farm(farm).unwrap();
    s.board_transport(transport, soldier).unwrap();
    s.activate_power(
        0,
        PowerOrder::MissileBase {
            base: missile_base,
            target: [40.0, 0.0],
        },
    )
    .unwrap();
    s.carrier_launch(carrier, fighter).unwrap();

    std::array::from_fn(|i| {
        if i > 0 {
            s.step();
        }
        match i {
            15 => {
                // Move fighter into Space Turret range on Planet Beta edge.
                s.relocate(fighter, [20.0 - SPACE_TURRET_RANGE, 0.0])
                    .unwrap();
            }
            25 => {
                // Transport crosses Space to Planet Beta border and lands infantry.
                s.relocate(transport, [12.0, 0.0]).unwrap();
                s.disembark_transport(transport, [17.0, 0.0]).unwrap();
            }
            40 => {
                // Real combat strike against corvette under Orbital Station aura.
                s.relocate(corvette, [0.0, -4.0 - ORBITAL_STATION_RADIUS])
                    .unwrap();
                s.strike(enemy_raider, corvette, hit(40.0), 1, false)
                    .unwrap();
                // Return corvette into upgraded Space Dock repair range (9 m <= 11 m).
                s.relocate(corvette, [-7.0, 0.0]).unwrap();
            }
            60 => {
                // Cast Meteor Storm into outer space and destroy Prophet before first pulse.
                s.cast_meteor_storm(prophet, [0.0, 20.0]).unwrap();
                s.hurt(prophet, 150).unwrap();
            }
            90 => {
                // Destroy Orbital Station to verify morale aura disappears cleanly.
                s.hurt(station, 1500).unwrap();
            }
            _ => {}
        }
        let planet_code = match Board::planet(s.get(soldier).unwrap().point) {
            Some(0) => 1,
            Some(1) => 2,
            _ => 0,
        };
        [
            s.tick() as u32,
            s.stock(0).unwrap().food,
            s.get(corvette).unwrap().hp,
            planet_code,
            s.get(fighter).unwrap().hp,
            s.intercepted_missiles(),
            s.morale(corvette, 1).unwrap(),
            s.get(meteor_target).unwrap().hp,
        ]
    })
}

/// Mode 2: embark one tick before founding, then cast only after landing.
fn trace_passengers() -> Trace {
    let mut s = Sector::new(true, 15, 10).unwrap();
    let ship = s.add(0, SpaceTransport, [-11.5, 0.0], 200).unwrap();
    let citizen = s.add(0, Citizen, [-17.0, 0.0], 100).unwrap();
    let prophet = s.add(0, Prophet, [-17.0, 0.0], 100).unwrap();
    let target = s.add(1, SpaceCorvette, [0.0, 0.0], 220).unwrap();
    s.add(1, Infantry, [-18.0, 1.0], 100).unwrap();
    let order = PowerOrder::Expansionism {
        citizen,
        site: [-21.0, 0.0],
    };
    s.assign_civ(0, order.power().id()).unwrap();
    s.activate_power(0, order).unwrap();
    std::array::from_fn(|i| {
        if i > 0 {
            s.step();
        }
        match i {
            39 => {
                s.board_transport(ship, citizen).unwrap();
                s.board_transport(ship, prophet).unwrap();
                assert_eq!(s.cast_meteor_storm(prophet, [0.0, 0.0]), Err(Error::Target));
            }
            45 => {
                s.disembark_transport(ship, [-17.0, 0.0]).unwrap();
                s.cast_meteor_storm(prophet, [0.0, 0.0]).unwrap();
            }
            _ => {}
        }
        let p = s.get(prophet).unwrap();
        [
            s.tick() as u32,
            s.transport_cargo(ship).len() as u32,
            s.units().iter().filter(|u| u.role == Town).count() as u32,
            p.power,
            u32::from(s.clone().cast_meteor_storm(prophet, [0.0, 0.0]) == Err(Error::Busy)),
            s.get(target).unwrap().hp,
            u32::from(s.visible_to(1, citizen)),
            u32::from(s.visible_to(1, prophet)),
        ]
    })
}

/// Mode 3: disable one hospital and replace its opponent just before completion.
fn trace_repair_projects() -> Trace {
    let mut s = Sector::new(true, 15, 20).unwrap();
    s.assign_civ(1, 14).unwrap();
    let hospital = s.add(0, Hospital, [-34., 0.], 900).unwrap();
    s.add(0, Hospital, [-34., 10.], 900).unwrap();
    let other = s.add(1, Hospital, [34., 0.], 900).unwrap();
    let ninja = s.add(1, CyberNinja, [-33., 0.], 100).unwrap();
    let ships = [0, 1].map(|owner| {
        let side = if owner == 0 { -1. } else { 1. };
        let dock = s.add(owner, SpaceDock, [side * 16., 0.], 1200).unwrap();
        let ship = s.build_ship(dock, SpaceCorvette).unwrap();
        s.relocate(ship, [side * 6.5, 0.]).unwrap();
        s.hurt(ship, 100).unwrap();
        s.research_space_dock_repair(owner).unwrap();
        ship
    });
    std::array::from_fn(|i| {
        if i > 0 {
            s.step();
        }
        if i == 49 {
            s.activate_power(
                1,
                PowerOrder::CyberNinja {
                    ninja,
                    target_building: hospital,
                },
            )
            .unwrap();
            s.hurt(other, 900).unwrap();
            s.add(1, Hospital, [34., 0.], 900).unwrap();
            s.research_space_dock_repair(1).unwrap();
        }
        [
            s.tick() as u32,
            u32::from(s.tick() < s.get(hospital).unwrap().disabled_until),
            u32::from(s.space_dock_repair_unlocked(0)),
            u32::from(s.space_dock_repair_unlocked(1)),
            s.get(ships[0]).unwrap().hp,
            s.get(ships[1]).unwrap().hp,
            s.stock(0).unwrap().gold,
            s.stock(1).unwrap().gold,
        ]
    })
}

#[cfg(target_arch = "wasm32")]
#[unsafe(no_mangle)]
pub extern "C" fn orbit_trace(mode: u32) -> *const u32 {
    thread_local! {
        static OUTPUT: std::cell::RefCell<Trace> = const { std::cell::RefCell::new([[0; 8]; STEPS]) };
    }
    OUTPUT.with_borrow_mut(|out| {
        *out = match mode {
            0 => trace_digital_and_isolation(),
            1 => trace_space_age(),
            2 => trace_passengers(),
            3 => trace_repair_projects(),
            _ => return std::ptr::null(),
        };
        out.as_ptr().cast()
    })
}

fn main() {
    println!("{:?}", trace_digital_and_isolation());
    println!("{:?}", trace_space_age());
    println!("{:?}", trace_passengers());
    println!("{:?}", trace_repair_projects());
}
