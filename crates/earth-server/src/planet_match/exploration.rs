//! Terrain memory is derived from the verified order log, never from a client.
//! The live room and replay both sample the initial state and every completed tick.
use super::{System, Value, json, view};
use std::collections::HashMap;

#[derive(Default)]
pub(super) struct Exploration {
    maps: HashMap<(u8, u32), Map>,
}

#[derive(Default)]
struct Map {
    // One metre buckets suppress repeated samples from idle and passing units.
    // Keep the actual centre in centimetres, and append only improved radii.
    seen: HashMap<[i32; 3], i32>,
    stamps: Vec<[i32; 4]>,
}

#[derive(Default)]
pub(super) struct Cursor {
    key: Option<(u8, u32)>,
    offset: usize,
}

impl Exploration {
    pub(super) fn observe(&mut self, game: &System) {
        for e in game.entities() {
            let Some(owner) = e.owner else { continue };
            if e.hp <= 0 || e.kind.sight() <= 0.0 {
                continue;
            }
            let team = game.players()[usize::from(owner)].team;
            let Some(body) = game.body(e.body_id) else {
                continue;
            };
            let radius = body.radius();
            let map = self.maps.entry((team, e.body_id)).or_default();
            let cell = e.up.map(|n| (n * radius).round() as i32);
            let sight = (e.kind.sight() * 100.0).round() as i32;
            let previous = map.seen.entry(cell).or_default();
            if *previous < sight {
                *previous = sight;
                let [x, y, z] = e.up.map(|n| (n * radius * 100.0).round() as i32);
                map.stamps.push([x, y, z, sight]);
            }
        }
    }

    pub(super) fn frame(&self, game: &System, seat: u8, cursor: &mut Cursor) -> Value {
        let mut frame = view(game, seat);
        let player = &game.players()[usize::from(seat)];
        let key = (player.team, player.viewed_body);
        let reset = cursor.key != Some(key);
        if reset {
            cursor.key = Some(key);
            cursor.offset = 0;
        }
        let stamps = self
            .maps
            .get(&key)
            .map_or(&[][..], |map| map.stamps.as_slice());
        if reset || cursor.offset < stamps.len() {
            frame["explored"] = json!({"reset":reset,"cm":&stamps[cursor.offset..]});
            cursor.offset = stamps.len();
        }
        frame
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::planet_match::{Command, EntityKind};

    #[test]
    fn only_team_terrain_is_sent_and_stationary_frames_are_free() {
        let mut game = System::standard(42, 2, 0, 15).unwrap();
        let mut memory = Exploration::default();
        memory.observe(&game);
        let mut cursor = Cursor::default();
        let first = memory.frame(&game, 0, &mut cursor);
        let other = memory.frame(&game, 1, &mut Cursor::default());
        let a = first["explored"]["cm"].as_array().unwrap();
        let b = other["explored"]["cm"].as_array().unwrap();
        assert!(!a.is_empty() && !b.is_empty());
        assert!(a.iter().all(|stamp| !b.contains(stamp)));
        memory.observe(&game);
        assert!(
            memory
                .frame(&game, 0, &mut cursor)
                .get("explored")
                .is_none()
        );
        game.command(0, Command::SetCamera { body_id: 1 }).unwrap();
        assert_eq!(
            memory.frame(&game, 0, &mut cursor)["explored"],
            json!({"reset":true,"cm":[]})
        );
        game.command(0, Command::SetCamera { body_id: 0 }).unwrap();
        assert_eq!(
            memory.frame(&game, 0, &mut cursor)["explored"],
            first["explored"]
        );
    }

    #[test]
    fn allies_share_sight_but_not_orders() {
        let mut snap = System::standard(42, 2, 0, 15).unwrap().snapshot();
        snap.players[1].team = snap.players[0].team;
        let game = System::restore(snap).unwrap();
        let mut memory = Exploration::default();
        memory.observe(&game);
        let a = memory.frame(&game, 0, &mut Cursor::default());
        let b = memory.frame(&game, 1, &mut Cursor::default());
        assert_eq!(a["explored"], b["explored"]);
        assert!(
            a["entities"]
                .as_array()
                .unwrap()
                .iter()
                .any(|e| e["owner"] == 1 && e["sight"].is_number() && e.get("order").is_none())
        );
    }

    #[test]
    #[ignore = "manual large-world exploration benchmark"]
    fn exploration_scale() {
        let mut snap = System::standard(42, 2, 0, 15).unwrap().snapshot();
        snap.bodies[0].radius = 12000.;
        let template = snap
            .entities
            .iter()
            .find(|e| e.kind == EntityKind::Villager && e.owner == Some(0))
            .unwrap()
            .clone();
        snap.entities = (0..2048)
            .map(|i| {
                let mut e = template.clone();
                e.id = i + 1;
                e.forward = [0., 1., 0.];
                e
            })
            .collect();
        snap.next_entity_id = 2049;
        let mut memory = Exploration::default();
        let mut times = Vec::new();
        for tick in 0..100 {
            for (i, e) in snap.entities.iter_mut().enumerate() {
                let angle = i as f64 * std::f64::consts::TAU / 2048. + tick as f64 * 0.36 / 12000.;
                e.up = [angle.cos(), 0., angle.sin()];
            }
            let game = System::restore(snap.clone()).unwrap();
            let start = std::time::Instant::now();
            memory.observe(&game);
            times.push(start.elapsed().as_micros());
        }
        times.sort();
        let map = &memory.maps[&(0, 0)];
        let bytes = map.stamps.capacity() * 16 + map.seen.capacity() * 16;
        println!(
            "samples={} median_us={} p95_us={} reserved_payload_bytes={} json_bytes={}",
            map.stamps.len(),
            times[49],
            times[94],
            bytes,
            serde_json::to_vec(&map.stamps).unwrap().len()
        );
    }
}
