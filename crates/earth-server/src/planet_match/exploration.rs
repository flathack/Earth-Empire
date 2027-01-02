//! Terrain memory is derived from the verified order log, never from a client.
//! The live room and replay both sample the initial state and every completed tick.
use super::{System, Value, json, view};
use std::collections::HashMap;

// Less than 140 KiB of exploration JSON even at 12 km radius.
const BATCH: usize = 4096;

#[derive(Default)]
pub(super) struct Exploration {
    maps: HashMap<(u8, u32), Map>,
    // Live notifications do not belong in saves or replay hashes.
    attacks: std::collections::BTreeMap<(u8, u32), Attack>,
}

#[derive(serde::Serialize)]
struct Attack {
    tick: u64,
    body_id: u32,
    unit_id: u32,
    up: [f64; 3],
    forward: [f64; 3],
}

#[derive(Default)]
struct Map {
    // One metre buckets suppress repeated samples from idle and passing units.
    // Keep the actual centre in centimetres, and append only improved radii.
    seen: HashMap<[i32; 3], i32>,
    stamps: Vec<[i32; 4]>,
    // Index stationary sources separately. A smaller circle is redundant
    // only when the whole spherical cap is inside an existing one.
    buildings: HashMap<[i32; 3], Vec<[i32; 4]>>,
}

#[derive(Default)]
pub(super) struct Cursor {
    catalogue: Option<(u8, usize)>,
    offsets: HashMap<(u8, u32), usize>,
}

impl Map {
    fn record(&mut self, cell: [i32; 3], stamp: [i32; 4], building: bool, radius: f64) {
        let sight = stamp[3];
        if self.seen.get(&cell).is_some_and(|&old| old >= sight) {
            return;
        }
        let bucket = cell.map(|n| n.div_euclid(16));
        if building {
            // Most sources reach ten metres further than a unit at the most.
            // Index them in adjacent buckets to keep each lookup local. A
            // lighthouse merely skips fewer redundant samples at its rim.
            for x in -1..=1 {
                for y in -1..=1 {
                    for z in -1..=1 {
                        self.buildings
                            .entry([bucket[0] + x, bucket[1] + y, bucket[2] + z])
                            .or_default()
                            .push(stamp);
                    }
                }
            }
        } else if self.buildings.get(&bucket).is_some_and(|near| {
            near.iter().any(|large| {
                let margin = f64::from(large[3] - sight);
                let diameter = radius * 200.;
                // Convert arc length to chord, allowing for centimetre rounding.
                let chord = diameter * (margin / diameter).sin() - 2.;
                chord > 0.
                    && (0..3)
                        .map(|i| f64::from(stamp[i] - large[i]).powi(2))
                        .sum::<f64>()
                        <= chord * chord
            })
        }) {
            return;
        }
        self.seen.insert(cell, sight);
        self.stamps.push(stamp);
    }

    fn batch(&self, offset: usize) -> &[[i32; 4]] {
        &self.stamps[offset..self.stamps.len().min(offset + BATCH)]
    }
}

impl Exploration {
    pub(super) fn step(&mut self, game: &mut System) {
        let tick = game.tick() + 1;
        game.step_with_hits(|victim| {
            if let Some(owner) = victim.owner {
                self.attacks.insert(
                    (owner, victim.body_id),
                    Attack {
                        tick,
                        body_id: victim.body_id,
                        unit_id: victim.id,
                        up: victim.up,
                        forward: victim.forward,
                    },
                );
            }
        });
        // At ten ticks per second, each unvisited world stays flagged for
        // twelve seconds after the last blow. Visiting clears the alert.
        self.attacks.retain(|&(seat, body), event| {
            tick - event.tick < 120 && game.players()[usize::from(seat)].viewed_body != body
        });
        self.observe(game);
    }

    pub(super) fn observe(&mut self, game: &System) {
        for e in game.entities() {
            let Some(owner) = e.owner else { continue };
            if e.hp <= 0 || game.sight(e) <= 0.0 {
                continue;
            }
            let team = game.players()[usize::from(owner)].team;
            let Some(body) = game.body(e.body_id) else {
                continue;
            };
            let radius = body.radius();
            let map = self.maps.entry((team, e.body_id)).or_default();
            let cell = e.up.map(|n| (n * radius).round() as i32);
            let sight = (game.sight(e) * 100.0).round() as i32;
            let [x, y, z] = e.up.map(|n| (n * radius * 100.0).round() as i32);
            map.record(cell, [x, y, z, sight], e.kind.is_building(), radius);
        }
    }

    pub(super) fn frame(&self, game: &System, seat: u8, cursor: &mut Cursor) -> Value {
        let mut frame = view(game, seat);
        let player = &game.players()[usize::from(seat)];
        if let Some(list) = &player.infantry {
            let key = (player.epoch, list.len());
            if cursor
                .catalogue
                .replace(key)
                .is_some_and(|last| last != key)
            {
                frame["catalogue"] = json!(super::training(game, seat as usize));
            }
            frame["research"] = json!(
                game.entities()
                    .iter()
                    .filter(|e| e.owner == Some(seat))
                    .flat_map(|e| &e.queue)
                    .filter(|job| job.kind == earth_sim::globe::system::JobKind::Upgrade)
                    .filter_map(|job| job.troop)
                    .collect::<Vec<_>>()
            );
        }
        let key = (player.team, player.viewed_body);
        for (&(owner, body), event) in &self.attacks {
            if owner == seat && body != player.viewed_body {
                frame["attacks"][body.to_string()] = json!(event);
            }
        }
        let reset = !cursor.offsets.contains_key(&key);
        let offset = cursor.offsets.entry(key).or_default();
        let stamps = self
            .maps
            .get(&key)
            .map_or(&[][..], |map| map.batch(*offset));
        if reset || !stamps.is_empty() {
            frame["explored"] = json!({"reset":reset,"cm":stamps});
            *offset += stamps.len();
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
        assert!(
            memory
                .frame(&game, 0, &mut cursor)
                .get("explored")
                .is_none()
        );
        assert_eq!(
            memory.frame(&game, 0, &mut Cursor::default())["explored"],
            first["explored"]
        );
    }

    #[test]
    fn contained_caps_are_skipped_but_edges_still_extend_the_map() {
        let mut map = Map::default();
        map.record([0, 0, 2048], [0, 0, 204800, 2400], true, 2048.);
        map.record([-9, 0, 2048], [-900, 0, 204798, 1400], false, 2048.);
        assert_eq!(map.stamps.len(), 1);
        map.record([-10, 0, 2048], [-1001, 0, 204798, 1400], false, 2048.);
        assert_eq!(map.stamps.len(), 2);
    }

    #[test]
    fn batches_resume_across_a_camera_switch() {
        let mut game = System::standard(42, 2, 0, 15).unwrap();
        let mut memory = Exploration::default();
        let team = game.players()[0].team;
        let stamps = &mut memory.maps.entry((team, 0)).or_default().stamps;
        stamps.resize(BATCH, [-1200000, -1200000, -1200000, 2400]);
        stamps.push([0, 1, 2, 3]);
        let mut cursor = Cursor::default();
        let initial = memory.frame(&game, 0, &mut cursor);
        assert_eq!(initial["explored"]["cm"].as_array().unwrap().len(), BATCH);
        assert!(initial["explored"].to_string().len() < 140 * 1024);
        game.command(0, Command::SetCamera { body_id: 1 }).unwrap();
        assert_eq!(
            memory.frame(&game, 0, &mut cursor)["explored"]["cm"],
            json!([])
        );
        game.command(0, Command::SetCamera { body_id: 0 }).unwrap();
        assert_eq!(
            memory.frame(&game, 0, &mut cursor)["explored"],
            json!({"reset":false,"cm":[[0,1,2,3]]})
        );
        assert!(
            memory
                .frame(&game, 0, &mut cursor)
                .get("explored")
                .is_none()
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
        let ticks = std::env::var("EXPLORE_TICKS")
            .ok()
            .and_then(|v| v.parse::<usize>().ok())
            .unwrap_or(100);
        for tick in 0..ticks {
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
        let peak = map
            .stamps
            .chunks(BATCH)
            .map(|batch| serde_json::to_vec(batch).unwrap().len())
            .max()
            .unwrap();
        println!("max_batch_bytes={peak}");
        let bytes = map.stamps.capacity() * 16 + map.seen.capacity() * 16;
        println!(
            "ticks={ticks} samples={} median_us={} p95_us={} reserved_payload_bytes={} json_bytes={}",
            map.stamps.len(),
            times[(ticks - 1) / 2],
            times[ticks * 95 / 100 - 1],
            bytes,
            serde_json::to_vec(&map.stamps).unwrap().len()
        );
    }
}
