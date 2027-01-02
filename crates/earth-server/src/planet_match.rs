//! Persistent two-seat multi-body match over `/planet-match` (#489).
//! Each room owns its authoritative `System`, persists versioned snapshots with
//! replay logs and SHA-256 checksums under `SAVE_DIR/planet-matches/`, and
//! supports seat-authenticated reconnect both live and across server restarts.
#[path = "planet_match/exploration.rs"]
mod exploration;
use axum::extract::ws::{Message, WebSocket};
use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use earth_sim::globe::system::{
    BOARDING_RANGE, Command, EntityKind, EntityOrder, EpochProfile, LAUNCH_COST, MAX_PASSENGERS,
    MoraleMode, RecordedCommand, Setup, System, SystemSnapshot, VictoryState, WONDERS, WonderRule,
    replay_observed,
};
use exploration::{Cursor, Exploration};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{
    collections::HashMap,
    env,
    fs::{self, File},
    io::{self, Read, Write},
    path::{Path, PathBuf},
    sync::{LazyLock, Mutex},
};
use tempfile::NamedTempFile;
use tokio::{
    sync::{OwnedSemaphorePermit, Semaphore, mpsc, oneshot},
    task,
    time::{Duration, Instant, sleep_until, timeout},
};

const SAVE_VERSION: u32 = 1;
const RECRUITS: [EntityKind; 2] = [EntityKind::Villager, EntityKind::Soldier];
const IDLE_TIMEOUT: Duration = Duration::from_secs(120);
const PERIODIC_SAVE_TICKS: u64 = 20;
const MAX_REPLAY_ORDERS: usize = 100_000;

static ROOMS: LazyLock<std::sync::Arc<Semaphore>> =
    LazyLock::new(|| std::sync::Arc::new(Semaphore::new(32)));
static SLOTS: Semaphore = Semaphore::const_new(64);
static WAITING: LazyLock<Mutex<HashMap<String, oneshot::Sender<WebSocket>>>> =
    LazyLock::new(Default::default);
static ACTIVE: LazyLock<Mutex<HashMap<String, mpsc::Sender<RoomEvent>>>> =
    LazyLock::new(Default::default);

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Open {
    v: u8,
    seed: Option<u32>,
    radius: Option<u32>,
    epoch: Option<u8>,
    profile: Option<EpochProfile>,
    setup: Option<Setup>,
    #[serde(default)]
    scenario: Vec<[i32; 3]>,
    world_limit: Option<u32>,
    end_epoch: Option<u8>,
    morale_mode: Option<MoraleMode>,
    wonders: Option<WonderRule>,
    #[serde(default)]
    solo: bool,
    join: Option<String>,
    room: Option<String>,
    token: Option<String>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct SaveRequest {
    #[serde(rename = "Save")]
    save: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
struct MatchPayload {
    version: u32,
    room: String,
    seed: u32,
    seats: u8,
    ai_mask: u8,
    epoch: u8,
    seat_digests: [String; 2],
    snapshot: SystemSnapshot,
    replay: Vec<RecordedCommand>,
    sim_hash: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
struct SavedMatch {
    payload: MatchPayload,
    checksum: String,
}

fn tick_ms(game: &System) -> u64 {
    crate::match_tick_ms(game.speed_factor())
}

struct LoadedMatch {
    exploration: Exploration,
    room: String,
    seat_digests: [String; 2],
    game: System,
    replay: Vec<RecordedCommand>,
}

struct RoomState {
    exploration: Exploration,
    cursors: [Cursor; 2],
    dir: PathBuf,
    room: String,
    seat_digests: [String; 2],
    game: System,
    orders: Vec<RecordedCommand>,
}

enum RoomEvent {
    Attach { token: String, ws: Box<WebSocket> },
    Shutdown(oneshot::Sender<()>),
}

fn save_dir() -> PathBuf {
    let root = env::var_os("SAVE_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|| "local/saves".into());
    root.join("planet-matches")
}

fn valid_room_name(name: &str) -> bool {
    (1..=48).contains(&name.len())
        && name
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'-' | b'_'))
}

fn match_path(dir: &Path, room: &str) -> io::Result<PathBuf> {
    if !valid_room_name(room) {
        return Err(io::ErrorKind::InvalidInput.into());
    }
    Ok(dir.join(format!("{room}.json")))
}

fn sha256_hex(bytes: &[u8]) -> String {
    format!("{:x}", Sha256::digest(bytes))
}

fn random_key(len: usize) -> Option<String> {
    let mut bytes = vec![0u8; len];
    File::open("/dev/urandom")
        .and_then(|mut f| f.read_exact(&mut bytes))
        .ok()?;
    Some(URL_SAFE_NO_PAD.encode(bytes))
}

fn authenticate(game: &System, digests: &[String; 2], token: &str) -> Option<usize> {
    if token.is_empty() || token.len() > 128 {
        return None;
    }
    let digest = sha256_hex(token.as_bytes());
    digests
        .iter()
        .position(|d| d == &digest)
        .filter(|&seat| !game.players()[seat].ai)
}

fn save_match(
    dir: &Path,
    room: &str,
    seat_digests: &[String; 2],
    game: &System,
    orders: &[RecordedCommand],
) -> io::Result<String> {
    let file = match_path(dir, room)?;
    fs::create_dir_all(dir)?;
    let sim_hash = format!("{:016x}", game.sim_hash());
    let payload = MatchPayload {
        version: SAVE_VERSION,
        room: room.to_owned(),
        seed: game.seed(),
        seats: 2,
        ai_mask: if game.players()[1].ai { 2 } else { 0 },
        epoch: game.players()[0].start_epoch.unwrap_or(15),
        seat_digests: seat_digests.clone(),
        snapshot: game.snapshot(),
        replay: orders.to_vec(),
        sim_hash: sim_hash.clone(),
    };
    let payload_bytes =
        serde_json::to_vec(&payload).map_err(|e| io::Error::new(io::ErrorKind::InvalidData, e))?;
    let checksum = sha256_hex(&payload_bytes);
    let saved = SavedMatch { payload, checksum };
    let text =
        serde_json::to_vec(&saved).map_err(|e| io::Error::new(io::ErrorKind::InvalidData, e))?;
    let mut tmp = NamedTempFile::new_in(dir)?;
    tmp.write_all(&text)?;
    tmp.as_file().sync_all()?;
    tmp.persist(&file).map_err(|e| e.error)?;
    if let Ok(folder) = File::open(dir) {
        let _ = folder.sync_all();
    }
    Ok(sim_hash)
}

fn load_match(dir: &Path, room: &str) -> io::Result<LoadedMatch> {
    let file = match_path(dir, room)?;
    let meta = fs::symlink_metadata(&file)?;
    if !meta.is_file() {
        return Err(io::ErrorKind::InvalidData.into());
    }
    let raw = fs::read_to_string(&file)?;
    let saved: SavedMatch =
        serde_json::from_str(&raw).map_err(|_| io::Error::from(io::ErrorKind::InvalidData))?;
    let p = &saved.payload;
    if p.version != SAVE_VERSION
        || p.room != room
        || p.seats != 2
        || !matches!(p.ai_mask, 0 | 2)
        || p.replay
            .iter()
            .any(|entry| entry.player > 1 || (entry.player == 1 && p.ai_mask == 2))
        || !(1..=15).contains(&p.epoch)
        || (p.epoch < 15) != (p.snapshot.version >= 3)
        || p.replay.len() > MAX_REPLAY_ORDERS
        || p.replay
            .last()
            .is_some_and(|entry| entry.tick > p.snapshot.tick)
    {
        return Err(io::ErrorKind::InvalidData.into());
    }
    let payload_bytes =
        serde_json::to_vec(p).map_err(|_| io::Error::from(io::ErrorKind::InvalidData))?;
    if saved.checksum != sha256_hex(&payload_bytes) {
        return Err(io::ErrorKind::InvalidData.into());
    }
    let game = System::restore(p.snapshot.clone())
        .ok_or_else(|| io::Error::from(io::ErrorKind::InvalidData))?;
    if format!("{:016x}", game.sim_hash()) != p.sim_hash {
        return Err(io::ErrorKind::InvalidData.into());
    }
    // The original snapshot already carries the complete body specs.
    // Reconstruct from the home radius, then compare every body below.
    let radius = game.bodies()[0].radius as u32;
    let mut initial = System::with_landscape(
        p.seed,
        p.seats,
        p.ai_mask,
        p.epoch,
        radius,
        game.players()[0].profile,
        p.snapshot.scenario.clone(),
        p.snapshot.landscape,
    )
    .and_then(|system| system.with_shared_sites(p.snapshot.shared_sites))
    .and_then(|system| system.with_infantry(game.players()[0].infantry.is_some()))
    .and_then(|system| system.with_arsenal(game.arsenal()))
    .and_then(|system| system.with_economy(game.players()[0].economy.is_some()))
    .and_then(|system| system.with_medicine(game.medicine()))
    .and_then(|system| system.with_workshop(game.workshop()))
    .and_then(|system| system.with_university(game.university()))
    .and_then(|system| system.with_clergy(game.clergy()))
    .and_then(|system| system.with_prophets(game.prophets()))
    .and_then(|system| system.with_wonders(game.wonder_rule()))
    .and_then(|system| system.with_setup(p.snapshot.setup))
    .ok_or_else(|| io::Error::from(io::ErrorKind::InvalidData))?
    .snapshot();
    initial.version = p.snapshot.version;
    initial.navigation = p.snapshot.navigation;
    initial.shared_economy = p.snapshot.shared_economy;
    initial.limited_workplaces = p.snapshot.limited_workplaces;
    initial.continuous_gather = p.snapshot.continuous_gather;
    initial.morale_mode = p.snapshot.morale_mode;
    initial.end_epoch = p.snapshot.end_epoch;
    initial.world_limit = p.snapshot.world_limit;
    initial.brisk_walk = p.snapshot.brisk_walk;
    initial.revised_tempo = p.snapshot.revised_tempo;
    initial.quick_walk = p.snapshot.quick_walk;
    initial.expedition_ai = p.snapshot.expedition_ai;
    initial.second_planet_ai = p.snapshot.second_planet_ai;
    let mut exploration = Exploration::default();
    let replayed = replay_observed(initial, &p.replay, game.tick(), |state| {
        exploration.observe(state)
    })
    .ok_or_else(|| io::Error::from(io::ErrorKind::InvalidData))?;
    // Include pending orders, passengers and camera state in the check.
    if replayed.snapshot() != p.snapshot {
        return Err(io::ErrorKind::InvalidData.into());
    }
    Ok(LoadedMatch {
        exploration,
        room: saved.payload.room,
        seat_digests: saved.payload.seat_digests,
        game: replayed,
        replay: saved.payload.replay,
    })
}

async fn persist_async(
    dir: PathBuf,
    room: String,
    seat_digests: [String; 2],
    game: System,
    orders: Vec<RecordedCommand>,
) -> io::Result<String> {
    task::spawn_blocking(move || save_match(&dir, &room, &seat_digests, &game, &orders))
        .await
        .map_err(io::Error::other)?
}

async fn send(ws: &mut WebSocket, value: Value) -> bool {
    matches!(
        timeout(
            Duration::from_secs(2),
            ws.send(Message::Text(value.to_string().into()))
        )
        .await,
        Ok(Ok(()))
    )
}

fn landings(game: &System, seat: usize) -> Vec<Option<Value>> {
    game.bodies()
        .iter()
        .map(|b| {
            game.dry_landing_pose(b.id, seat)
                .map(|p| json!({"landing_up":p.up(),"landing_forward":p.forward()}))
        })
        .collect()
}

/// Recruits of the temple, in the order of the catalogue and of every batch.
fn clerics(game: &System) -> impl Iterator<Item = EntityKind> {
    [
        (game.clergy(), EntityKind::Priest),
        (game.prophets(), EntityKind::Prophet),
    ]
    .into_iter()
    .filter_map(|(known, kind)| known.then_some(kind))
}

fn training(game: &System, seat: usize) -> Vec<Value> {
    let player = &game.players()[seat];
    let mut list:Vec<_>=RECRUITS.into_iter().filter(|&kind|kind!=EntityKind::Soldier||player.infantry.is_none()).map(|kind|json!({
        "kind":kind,"cost":kind.cost(),"ticks":game.training_ticks(kind),
        "sites":([EntityKind::TownCentre,EntityKind::Barracks].into_iter().filter(|&site|game.can_train(site,kind)).collect::<Vec<_>>())
    })).collect();
    for offer in player.offers() {
        let mut row = json!(offer);
        row["kind"] = json!(if offer.upgrade { "Upgrade" } else { "Soldier" });
        row["sites"] = json!([offer.site]);
        list.push(row);
    }
    for kind in clerics(game) {
        list.push(json!({"kind":kind,"cost":kind.cost(),"ticks":game.training_ticks(kind),"sites":[EntityKind::Temple]}));
    }
    list
}

fn config_packet(
    game: &System,
    room: &str,
    seat: usize,
    token: Option<&str>,
    reconnected: bool,
) -> Value {
    let mut msg = json!({
        "v": 1,
        "seed": game.seed(),
        "room": room,
        "profile":game.players()[seat].profile,"endEpoch":game.end_epoch(),"moraleMode":game.morale_mode(),
        "bodies": game.bodies(),
        "landscape":game.landscape(),
        "landings": landings(game, seat),
        "formationLimit":game.formation_limit(),
        "canStop":game.can_stop(),
        "tickMs":tick_ms(game),
        "boarding":{"capacity":MAX_PASSENGERS,"range":BOARDING_RANGE,"cost":LAUNCH_COST},
        "plotReach":earth_sim::workforce::plot_reach(true,true),
        "buildings":([EntityKind::TownCentre,EntityKind::Barracks,EntityKind::Launchpad,EntityKind::House,EntityKind::Granary,EntityKind::Farm,EntityKind::Archery,EntityKind::Stable,EntityKind::Hospital,EntityKind::Workshop,EntityKind::University,EntityKind::Temple].into_iter().filter(|&kind|game.clergy()||kind!=EntityKind::Temple).filter(|&kind|game.university()||kind!=EntityKind::University).chain(WONDERS).filter(|&kind|!kind.is_wonder()||game.wonder_age(seat as u8).is_some()).filter(|&kind|game.workshop()||kind!=EntityKind::Workshop).filter(|&kind|game.medicine()||kind!=EntityKind::Hospital).filter(|kind|game.arsenal()||!matches!(kind,EntityKind::Archery|EntityKind::Stable)).filter(|kind|game.farming_enabled()||!matches!(kind,EntityKind::Granary|EntityKind::Farm)).filter(|&kind|kind!=EntityKind::House||game.morale_mode().is_some())
            .filter(|&kind|kind!=EntityKind::Barracks||game.can_build_barracks()).map(|kind|{
                let (cost,ticks)=game.site_quote(kind);
                let (mut from,to)=earth_sim::globe::system::site_ages(kind);
                if kind.is_wonder() && let Some(age)=game.wonder_age(seat as u8){from=age;}
                json!({"kind":kind,"cost":cost,"ticks":ticks,"from":from,"to":to})
            }).collect::<Vec<_>>()),
        "training":training(game,seat),
        "techs":earth_sim::globe::system::economy_catalogue().into_iter().filter(|tech|game.players()[seat].teaches(tech)).collect::<Vec<_>>(),
        "wonders":game.wonder_rule(),
        "seat": seat,
        "solo":game.players()[1].ai,
    });
    if let Some(tok) = token {
        msg["token"] = json!(tok);
    }
    if reconnected {
        msg["reconnected"] = json!(true);
    }
    msg
}

fn view(game: &System, seat: u8) -> Value {
    let player = &game.players()[seat as usize];
    let morale = game.morale_levels();
    let population = game.population(seat);
    let free = population.map_or(usize::MAX, |p| p.free);
    let ids = game.visible_entities(seat, player.viewed_body);
    let boarding = game.boarding_sites(seat);
    let offers = player.offers();
    let objects: Vec<_> = ids
        .iter()
        .filter_map(|&id| game.entity(id))
        .map(|e| {
            let mut row = json!({
                "id": e.id, "owner": e.owner, "kind": e.kind, "up": e.up,
                "forward": e.forward, "hp": e.hp, "max_hp": e.max_hp
            });
            if let Some(id)=e.troop {
                row["troop"]=json!(id);
                // Everyone in sight sees the recoil and the slow reload.
                if e.cooldown>0&&earth_sim::globe::system::troop_home(id)==EntityKind::Workshop{row["reload"]=json!(e.cooldown);}
            }
            if let Some(illness) = e.affliction {
                row["affliction"] = json!(illness.spell);
            }
            if e.burning.is_some() {
                row["burning"] = json!(true);
            }
            if e.owner
                .and_then(|owner| game.players().get(usize::from(owner)))
                .is_some_and(|ally| ally.team == player.team)
            {
                row["sight"] = json!(game.sight(e));
            }
            // Only already visible buildings disclose their broad visual era.
            // Never send another player's epoch, research or training queue.
            if matches!(e.kind, EntityKind::TownCentre | EntityKind::Barracks | EntityKind::House | EntityKind::Granary | EntityKind::Farm | EntityKind::Archery | EntityKind::Stable | EntityKind::Hospital | EntityKind::University | EntityKind::Temple | EntityKind::Workshop | EntityKind::Babel | EntityKind::Ishtar | EntityKind::Zeus | EntityKind::Alexandria | EntityKind::Pharos | EntityKind::Colosseum)
                && let Some(owner) = e.owner
                && owner != seat
            {
                row["building_style"] = json!(match game.players()[usize::from(owner)].epoch {
                    1..=5 => 0,
                    6..=8 => 1,
                    9..=11 => 2,
                    _ => 3,
                });
            }
            if e.owner == Some(seat) {
                if e.kind==EntityKind::Granary{row["plots"]=json!(game.plot_count(e.id));}
                if e.kind==EntityKind::Farm{row["granary"]=json!(e.granary.filter(|_|game.active_field(e,Some(seat))));}
                if let Some(level)=morale.get(&e.id){row["morale"]=json!(level);}
                if let Some(pad) = boarding.get(&e.id) {
                    row["pad"] = json!(pad);
                }
                if matches!(e.kind, EntityKind::TownCentre | EntityKind::Barracks | EntityKind::Archery | EntityKind::Stable | EntityKind::Workshop | EntityKind::Temple) {
                    // Same order as the training catalogue in the private configuration.
                    let mut batch = RECRUITS.map(|kind| {
                        if !game.can_train(e.kind, kind) {
                            return 0;
                        }
                        player
                            .stock
                            .training_purchase(kind.cost(), e.queue.len() as u32, true,free)
                            .0
                    }).to_vec();
                    if player.infantry.is_some() {
                        batch.truncate(1);
                        batch.extend(offers.iter().map(|offer|if e.kind!=offer.site||offer.upgrade{0}else{player.stock.training_purchase(offer.cost,e.queue.len() as u32,true,free/offer.population).0}));
                    }
                    for kind in clerics(game) {
                        batch.push(if e.kind == EntityKind::Temple {
                            player.stock.training_purchase(kind.cost(), e.queue.len() as u32, true, free).0
                        } else {
                            0
                        });
                    }
                    row["batch"] = json!(batch);
                }
                // Keep pursuit coordinates internal. A target can cross the
                // sight boundary later in the same tick, before this packet.
                let show_path = if let EntityOrder::Attack { target_id, .. } = e.order {
                    let seen = ids.contains(&target_id);
                    row["order"] = if seen {
                        json!({"Attack":{"target_id":target_id}})
                    } else {
                        json!("Idle")
                    };
                    seen
                } else {
                    row["order"] = json!(e.order);
                    true
                };
                if show_path && !e.waypoints.is_empty() {
                    row["via"] = json!(e.waypoints.iter().rev().collect::<Vec<_>>());
                }
                row["queue"] = json!(e.queue);
                for (i,job) in e.queue.iter().enumerate(){
                    if let Some(id)=job.troop && let Some((cost,_))=player.job_quote(job) {
                        row["queue"][i]["cost"]=json!(cost);
                        row["queue"][i]["object"]=json!(if matches!(job.kind,earth_sim::globe::system::JobKind::Upgrade|earth_sim::globe::system::JobKind::Research){id}else{player.equipped(id)});
                    }
                }
                if matches!(e.kind, EntityKind::Priest | EntityKind::Prophet) {
                    row["cooldown"] = json!(e.cooldown);
                }
                if let Some(power) = e.power {
                    row["power"] = json!(power);
                }
                row["carry"] = json!(e.carry);
                if e.carry > 0 {
                    row["material"] = json!(match e.cargo.map(|c| c.0) {
                        Some(EntityKind::Tree) => "wood",
                        Some(EntityKind::Berries|EntityKind::Farm) => "food",
                        Some(EntityKind::Gold) => "gold",
                        Some(EntityKind::Stone) => "stone",
                        None if e.carry_wood => "wood",
                        _ => "iron",
                    });
                }
                if let Some(refund) = game.construction_refund(e)
                    && let EntityOrder::FoundBuilding { kind, ticks_left,.. } = e.order
                {
                    row["construction"] = json!({"refund":refund,"total":game.site_quote(kind).1,"remaining":game.site_remaining(kind,ticks_left)});
                }
            }
            row
        })
        .collect();
    let flights: Vec<_> = game
        .transfers()
        .iter()
        .filter(|f| f.owner == seat)
        .map(|f| {
            json!({"to":f.to_body,"ticks":f.ticks_left,
            "elapsed":f.total_ticks.saturating_sub(f.ticks_left),
            "pads":game.launch_sites(f.id),
            // Only the owner's requested approach, never predicted free sites.
            "passenger":f.passengers[0].id,"count":f.passengers.len(), "up":f.landing_up,"forward":f.landing_forward})
        })
        .collect();
    let calamities: Vec<_> = game
        .visible_calamities(seat, player.viewed_body)
        .into_iter()
        .map(|f| {
            json!({"spell":f.spell,"up":f.up,"impact":game.impact(f),"radius":f.spell.radius(),
                "left":f.left,"next":f.next.saturating_sub(game.tick())})
        })
        .collect();
    json!({"v":1,"tick":game.tick(),"player":player,"population":population,"advance":game.advancement(seat),"techs":game.research_offers(seat).iter().map(|tech|json!({"id":tech.id,"key":tech.key,"de":tech.de,"en":tech.en,"site":tech.site,"cost":tech.cost(),"ticks":tech.ticks,"percent":tech.percent,"resource":tech.resource})).collect::<Vec<_>>(),"care":player.care(),"sermon":player.sermon(),"prophecy":player.prophecy(),"calamities":calamities,"countdowns":game.countdowns(),"entities":objects,"flights":flights,"victory":game.victory()})
}

// Frames are sent before stepping. A completion changes the length checked
// in Rust simulation, but a subsequent purchase can restore the same length
// and kind. Reject edits based on the old frame even in that case.
fn current_queue(cmd: &Command, orders: &[RecordedCommand]) -> bool {
    if let Command::CancelBuilding {
        builder_id,
        seen_tick,
        ..
    } = cmd
    {
        return !orders.iter().rev().take_while(|entry|entry.tick>*seen_tick).any(|entry|
            matches!(&entry.command,Command::FoundBuilding{builder_id:id,..} if id==builder_id));
    }
    let Command::CancelJob {
        building_id,
        seen_tick,
        ..
    } = cmd
    else {
        return true;
    };
    // A regular frame already includes all orders recorded at its own tick.
    !orders
        .iter()
        .rev()
        .take_while(|entry| entry.tick > *seen_tick)
        .any(|entry| match &entry.command {
            Command::Infantry {
                building_id: id, ..
            }
            | Command::Train {
                building_id: id, ..
            }
            | Command::TrainFive {
                building_id: id, ..
            }
            | Command::Advance { building_id: id }
            | Command::Research {
                building_id: id, ..
            }
            | Command::CancelJob {
                building_id: id, ..
            } => id == building_id,
            _ => false,
        })
}

fn submit(game: &mut System, seat: u8, cmd: Command) -> bool {
    let body = game.players()[seat as usize].viewed_body;
    let ids = game.visible_entities(seat, body);
    let own =
        |id: &u32| ids.contains(id) && game.entity(*id).is_some_and(|e| e.owner == Some(seat));
    let allowed = match &cmd {
        Command::Cheat(_) => seat == 0 && game.players()[1].ai,
        Command::SetCamera { .. } | Command::Resign => true,
        Command::Deliver {
            unit_ids,
            body_id,
            depot_id,
        } => {
            *body_id == body
                && depot_id.as_ref().is_none_or(own)
                && unit_ids.len() <= game.formation_limit()
                && unit_ids.iter().all(own)
        }
        Command::Stop { unit_ids, body_id }
        | Command::MoveGroup {
            unit_ids, body_id, ..
        } => {
            *body_id == body && unit_ids.len() <= game.formation_limit() && unit_ids.iter().all(own)
        }
        Command::Move {
            unit_id, body_id, ..
        } => *body_id == body && own(unit_id),
        Command::GatherGroup {
            unit_ids,
            resource_id,
        } => {
            unit_ids.len() <= game.formation_limit()
                && ids.contains(resource_id)
                && unit_ids.iter().all(own)
        }
        Command::AttackGroup {
            unit_ids,
            target_id,
        } => {
            unit_ids.len() <= game.formation_limit()
                && ids.contains(target_id)
                && unit_ids.iter().all(own)
        }
        Command::Attack { unit_id, target_id } | Command::Convert { unit_id, target_id } => {
            own(unit_id) && ids.contains(target_id)
        }
        Command::Invoke {
            unit_id, target_id, ..
        } => own(unit_id) && target_id.as_ref().is_none_or(|id| ids.contains(id)),
        Command::Gather {
            unit_id,
            resource_id,
        } => own(unit_id) && ids.contains(resource_id),
        Command::CancelBuilding { builder_id, .. } => own(builder_id),
        Command::FoundBuilding {
            body_id,
            builder_id,
            ..
        } => *body_id == body && own(builder_id),
        Command::SetRally {
            building_id,
            body_id,
            ..
        } => *body_id == body && own(building_id),
        Command::Advance { building_id }
        | Command::Infantry { building_id, .. }
        | Command::Train { building_id, .. }
        | Command::TrainFive { building_id, .. }
        | Command::CancelJob { building_id, .. }
        | Command::Research { building_id, .. } => own(building_id),
        Command::LaunchTransfer {
            passenger_ids,
            from_body,
            ..
        } => *from_body == body && passenger_ids.iter().all(own),
    };
    allowed && game.command(seat, cmd).is_ok()
}

/// Regular steps with a little credit for orders (#643). An accepted order
/// runs the next step at once, later steps make up for the borrowed time.
struct Pace {
    last: Instant,
    next: Instant,
    interval: f64,
    debt: f64,
    hold: f64,
}

impl Pace {
    fn new(interval: u64, now: Instant) -> Self {
        Self {
            last: now,
            next: now,
            interval: interval as f64,
            debt: 0.,
            hold: interval as f64,
        }
    }

    fn schedule(&mut self, from: Instant, now: Instant) {
        let extra = earth_sim::settings::step_repayment(self.interval, self.debt);
        self.debt -= extra;
        self.last = now;
        self.next = from + Duration::from_secs_f64((self.interval + extra) / 1000.);
        self.hold = (self.next - now).as_secs_f64() * 1000.;
    }

    /// A regular step. Missed steps are skipped, not caught up.
    fn regular(&mut self, now: Instant) {
        let late = now.saturating_duration_since(self.next).as_secs_f64() * 1000.;
        let from = if late < self.interval { self.next } else { now };
        self.schedule(from, now);
    }

    fn early(&mut self, now: Instant) -> bool {
        let gap = Duration::from_secs_f64(earth_sim::settings::step_distance() / 1000.);
        let at = now.max(self.last + gap);
        let until = self.next.saturating_duration_since(at).as_secs_f64() * 1000.;
        if !earth_sim::settings::early_step(until, self.interval, self.debt) {
            return false;
        }
        self.debt += until;
        if at > now {
            // Just after a step: bring the next one forward instead.
            self.next = at;
            return false;
        }
        self.schedule(now, now);
        true
    }
}

/// Send the current state to both seats, with the time until the next step.
async fn publish(
    sockets: &mut [Option<WebSocket>; 2],
    exploration: &Exploration,
    cursors: &mut [Cursor; 2],
    game: &System,
    hold: f64,
) -> bool {
    let mut complete = true;
    for (seat, slot) in sockets.iter_mut().enumerate() {
        if let Some(ws) = slot {
            let mut frame = exploration.frame(game, seat as u8, &mut cursors[seat]);
            frame["hold"] = json!(hold.round());
            if !send(ws, frame).await {
                *slot = None;
                complete = false;
            }
        }
    }
    complete
}

async fn recv_seat(slot: &mut Option<WebSocket>) -> Option<Result<Message, axum::Error>> {
    match slot {
        Some(ws) => ws.recv().await,
        None => std::future::pending().await,
    }
}

async fn run_room(
    _permit: OwnedSemaphorePermit,
    state: RoomState,
    mut sockets: [Option<WebSocket>; 2],
    mut events: mpsc::Receiver<RoomEvent>,
) {
    let RoomState {
        mut exploration,
        mut cursors,
        dir,
        room,
        seat_digests,
        mut game,
        mut orders,
    } = state;
    let mut pace = Pace::new(tick_ms(&game), Instant::now());
    let mut counts = [0u32; 2];
    let mut last_saved_tick = game.tick();
    let mut dirty = false;
    let mut idle_since: Option<Instant> = None;

    loop {
        let (s0, s1) = sockets.split_at_mut(1);
        enum Step {
            Tick,
            Event(Option<RoomEvent>),
            Msg(usize, Option<Result<Message, axum::Error>>),
        }
        let step = tokio::select! {
            _ = sleep_until(pace.next) => Step::Tick,
            ev = events.recv() => Step::Event(ev),
            m = recv_seat(&mut s0[0]) => Step::Msg(0, m),
            m = recv_seat(&mut s1[0]) => Step::Msg(1, m),
        };
        match step {
            Step::Tick => {
                counts = [0; 2];
                pace.regular(Instant::now());
                // Step first, then send. The other order shows every move
                // one whole interval late.
                if sockets.iter().any(Option::is_some) && game.victory() == VictoryState::Ongoing {
                    exploration.step(&mut game);
                    dirty = true;
                }
                if !publish(&mut sockets, &exploration, &mut cursors, &game, pace.hold).await {
                    dirty = true;
                }
                if game.victory() != VictoryState::Ongoing {
                    let _ = persist_async(
                        dir.clone(),
                        room.clone(),
                        seat_digests.clone(),
                        game.clone(),
                        orders.clone(),
                    )
                    .await;
                    break;
                }
                if sockets.iter().all(Option::is_none) {
                    if dirty
                        && persist_async(
                            dir.clone(),
                            room.clone(),
                            seat_digests.clone(),
                            game.clone(),
                            orders.clone(),
                        )
                        .await
                        .is_ok()
                    {
                        last_saved_tick = game.tick();
                        dirty = false;
                    }
                    let since = *idle_since.get_or_insert_with(Instant::now);
                    if since.elapsed() >= IDLE_TIMEOUT {
                        break;
                    }
                    continue;
                }
                idle_since = None;
                if game.tick().saturating_sub(last_saved_tick) >= PERIODIC_SAVE_TICKS
                    && persist_async(
                        dir.clone(),
                        room.clone(),
                        seat_digests.clone(),
                        game.clone(),
                        orders.clone(),
                    )
                    .await
                    .is_ok()
                {
                    last_saved_tick = game.tick();
                    dirty = false;
                }
            }
            Step::Event(Some(RoomEvent::Attach { token, mut ws })) => {
                let Some(seat) = authenticate(&game, &seat_digests, &token) else {
                    continue;
                };
                let mut cursor = Cursor::default();
                let ok = send(&mut ws, config_packet(&game, &room, seat, None, true)).await
                    && send(&mut ws, exploration.frame(&game, seat as u8, &mut cursor)).await;
                if ok {
                    cursors[seat] = cursor;
                    sockets[seat] = Some(*ws);
                    idle_since = None;
                }
            }
            Step::Event(Some(RoomEvent::Shutdown(done))) => {
                let _ = persist_async(
                    dir.clone(),
                    room.clone(),
                    seat_digests.clone(),
                    game.clone(),
                    orders.clone(),
                )
                .await;
                let _ = done.send(());
                break;
            }
            Step::Event(None) => break,
            Step::Msg(seat, msg) => {
                let Some(Ok(frame)) = msg else {
                    sockets[seat] = None;
                    if persist_async(
                        dir.clone(),
                        room.clone(),
                        seat_digests.clone(),
                        game.clone(),
                        orders.clone(),
                    )
                    .await
                    .is_ok()
                    {
                        last_saved_tick = game.tick();
                        dirty = false;
                    } else {
                        dirty = true;
                    }
                    continue;
                };
                counts[seat] += 1;
                if counts[seat] > 16 {
                    sockets[seat] = None;
                    continue;
                }
                match frame {
                    Message::Text(s) => {
                        if s.len() > 1024 {
                            sockets[seat] = None;
                            continue;
                        }
                        if let Ok(SaveRequest { save: true }) = serde_json::from_str(&s) {
                            let reply = match persist_async(
                                dir.clone(),
                                room.clone(),
                                seat_digests.clone(),
                                game.clone(),
                                orders.clone(),
                            )
                            .await
                            {
                                Ok(sim_hash) => {
                                    last_saved_tick = game.tick();
                                    dirty = false;
                                    json!({
                                        "v": 1,
                                        "saved": true,
                                        "tick": game.tick(),
                                        "sim_hash": sim_hash,
                                        "replay_orders": orders.len(),
                                    })
                                }
                                Err(_) => json!({"v": 1, "rejected": true}),
                            };
                            if let Some(ws) = sockets[seat].as_mut()
                                && !send(ws, reply).await
                            {
                                sockets[seat] = None;
                            }
                            continue;
                        }
                        let parsed = serde_json::from_str::<Command>(&s).ok();
                        let movement = matches!(
                            parsed,
                            Some(Command::Move { .. } | Command::MoveGroup { .. })
                        );
                        let ok = match parsed {
                            Some(cmd) if orders.len() < MAX_REPLAY_ORDERS => {
                                let tick = game.tick();
                                let is_camera = matches!(cmd, Command::SetCamera { .. });
                                if current_queue(&cmd, &orders)
                                    && submit(&mut game, seat as u8, cmd.clone())
                                {
                                    orders.push(RecordedCommand {
                                        tick,
                                        player: seat as u8,
                                        command: cmd,
                                    });
                                    dirty = true;
                                    if !is_camera
                                        && game.victory() == VictoryState::Ongoing
                                        && pace.early(Instant::now())
                                    {
                                        exploration.step(&mut game);
                                        publish(
                                            &mut sockets,
                                            &exploration,
                                            &mut cursors,
                                            &game,
                                            pace.hold,
                                        )
                                        .await;
                                    }
                                    if !is_camera
                                        && persist_async(
                                            dir.clone(),
                                            room.clone(),
                                            seat_digests.clone(),
                                            game.clone(),
                                            orders.clone(),
                                        )
                                        .await
                                        .is_ok()
                                    {
                                        last_saved_tick = game.tick();
                                        dirty = false;
                                    }
                                    true
                                } else {
                                    false
                                }
                            }
                            _ => false,
                        };
                        if !ok
                            && let Some(ws) = sockets[seat].as_mut()
                            && !send(ws, json!({"v":1,"rejected":true,"move":movement})).await
                        {
                            sockets[seat] = None;
                        }
                    }
                    Message::Ping(_) | Message::Pong(_) => (),
                    _ => {
                        sockets[seat] = None;
                        dirty = true;
                    }
                }
            }
        }
    }

    ACTIVE.lock().unwrap().remove(&room);
}

pub async fn shutdown() {
    let senders: Vec<_> = ACTIVE.lock().unwrap().values().cloned().collect();
    for tx in senders {
        let (done_tx, done_rx) = oneshot::channel();
        if tx.send(RoomEvent::Shutdown(done_tx)).await.is_ok() {
            let _ = timeout(Duration::from_secs(3), done_rx).await;
        }
    }
}

pub async fn run(mut host: WebSocket) {
    let Ok(_slot) = SLOTS.try_acquire() else {
        return;
    };
    let Ok(Some(Ok(Message::Text(raw)))) = timeout(Duration::from_secs(8), host.recv()).await
    else {
        return;
    };
    let Ok(Open {
        v: 1,
        seed,
        radius,
        epoch,
        profile,
        setup,
        scenario,
        world_limit,
        end_epoch,
        morale_mode,
        wonders,
        solo,
        join,
        room,
        token,
    }) = serde_json::from_str(&raw)
    else {
        return;
    };

    if !scenario.is_empty() && (!solo || scenario.len() > 66) {
        return;
    }
    if world_limit.is_some_and(|n| seed.is_none() || !earth_sim::settings::valid_world_limit(n)) {
        return;
    }
    if setup.is_some_and(|s| seed.is_none() || !s.valid(solo)) {
        return;
    }
    if radius.is_some_and(|r| seed.is_none() || !System::playable_radius(r)) {
        return;
    }
    if solo && (seed.is_none() || room.is_some() || token.is_some() || join.is_some()) {
        return;
    }
    if seed.is_none() && (profile.is_some() || epoch.is_some()) {
        return;
    }
    let profile = profile.unwrap_or_default();
    let epoch = epoch.unwrap_or(profile.last());
    if (end_epoch.is_some() || morale_mode.is_some() || wonders.is_some()) && seed.is_none() {
        return;
    }
    if wonders.is_some_and(|rule| !rule.valid()) {
        return;
    }
    let last = end_epoch.unwrap_or(profile.last());
    if !(1..=profile.last()).contains(&epoch) || !(epoch..=profile.last()).contains(&last) {
        return;
    }
    // Only the server chooses the resource layout for a new room.
    let setup = setup.map(|mut options| {
        options.extra_groves = !options.deathmatch && epoch < 15;
        options
    });
    // Reconnect to a live or persisted room using seat token.
    if let (None, None, Some(room_id), Some(tok)) = (seed, &join, room, token) {
        if !valid_room_name(&room_id) || tok.is_empty() || tok.len() > 128 {
            return;
        }
        let live = ACTIVE.lock().unwrap().get(&room_id).cloned();
        if let Some(tx) = live {
            let _ = tx
                .send(RoomEvent::Attach {
                    token: tok,
                    ws: Box::new(host),
                })
                .await;
            return;
        }
        let dir = save_dir();
        let room_copy = room_id.clone();
        let dir_copy = dir.clone();
        let Ok(Ok(loaded)) = task::spawn_blocking(move || load_match(&dir_copy, &room_copy)).await
        else {
            return;
        };
        let Some(seat) = authenticate(&loaded.game, &loaded.seat_digests, &tok) else {
            return;
        };
        let mut cursors: [Cursor; 2] = Default::default();
        if loaded.game.victory() != VictoryState::Ongoing {
            let _ = send(
                &mut host,
                config_packet(&loaded.game, &loaded.room, seat, None, true),
            )
            .await;
            let _ = send(
                &mut host,
                loaded
                    .exploration
                    .frame(&loaded.game, seat as u8, &mut cursors[seat]),
            )
            .await;
            return;
        }
        let Ok(permit) = ROOMS.clone().try_acquire_owned() else {
            return;
        };
        let (tx, rx) = mpsc::channel(16);
        let existing = {
            let mut active = ACTIVE.lock().unwrap();
            if let Some(other) = active.get(&room_id) {
                Some(other.clone())
            } else {
                active.insert(room_id.clone(), tx);
                None
            }
        };
        if let Some(other) = existing {
            drop(permit);
            let _ = other
                .send(RoomEvent::Attach {
                    token: tok,
                    ws: Box::new(host),
                })
                .await;
            return;
        }
        let ok = send(
            &mut host,
            config_packet(&loaded.game, &loaded.room, seat, None, true),
        )
        .await
            && send(
                &mut host,
                loaded
                    .exploration
                    .frame(&loaded.game, seat as u8, &mut cursors[seat]),
            )
            .await;
        if !ok {
            ACTIVE.lock().unwrap().remove(&room_id);
            return;
        }
        let mut sockets: [Option<WebSocket>; 2] = [None, None];
        sockets[seat] = Some(host);
        tokio::spawn(run_room(
            permit,
            RoomState {
                exploration: loaded.exploration,
                cursors,
                dir,
                room: loaded.room,
                seat_digests: loaded.seat_digests,
                game: loaded.game,
                orders: loaded.replay,
            },
            sockets,
            rx,
        ));
        return;
    }

    // One-use invite join for seat 1.
    if let (None, Some(key)) = (seed, &join) {
        if let Some(tx) = WAITING.lock().unwrap().remove(key) {
            let _ = tx.send(host);
        }
        return;
    }

    let (Some(seed), None) = (seed, join) else {
        return;
    };
    let Ok(permit) = ROOMS.clone().try_acquire_owned() else {
        return;
    };
    let mut guest = if solo {
        None
    } else {
        let Some(key) = random_key(24) else {
            return;
        };
        let (tx, rx) = oneshot::channel();
        WAITING.lock().unwrap().insert(key.clone(), tx);
        let guest = if send(&mut host, json!({"v":1,"invite":key})).await {
            tokio::select! {
                result = timeout(Duration::from_secs(300), rx) => result.ok().and_then(Result::ok),
                _ = host.recv() => None,
            }
        } else {
            None
        };
        WAITING.lock().unwrap().remove(&key);
        let Some(guest) = guest else { return };
        Some(guest)
    };
    let Ok(Some(game)) = task::spawn_blocking(move || {
        let landscape = u8::from(scenario.is_empty());
        System::with_landscape(
            seed,
            2,
            if solo { 2 } else { 0 },
            epoch,
            radius.unwrap_or(2048),
            profile,
            scenario,
            landscape,
        )
        .and_then(|system| system.with_shared_sites(true))
        .and_then(|system| system.with_infantry(true))
        .and_then(|system| system.with_arsenal(true))
        .and_then(|system| system.with_setup(setup))
        .and_then(|s| s.with_morale(morale_mode.unwrap_or_default()))
        .and_then(|s| s.with_end_epoch(last))
        .and_then(|s| s.with_world_limit(world_limit.unwrap_or_default()))
        .map(System::continuous_harvest)
        .map(|s| s.with_reference_tempo(crate::clock_mode() == 2))
        .map(|s| s.with_quick_walk(crate::clock_mode() == 2))
        .and_then(|s| s.with_economy(true))
        .and_then(|s| s.with_medicine(true))
        .and_then(|s| s.with_workshop(true))
        .and_then(|s| s.with_university(true))
        .and_then(|s| s.with_clergy(true))
        .and_then(|s| s.with_prophets(true))
        .and_then(|s| s.with_wonders(Some(wonders.unwrap_or_default())))
    })
    .await
    else {
        return;
    };
    let (Some(room_id), Some(tok0), Some(tok1)) = (random_key(16), random_key(24), random_key(24))
    else {
        return;
    };
    let seat_digests = [sha256_hex(tok0.as_bytes()), sha256_hex(tok1.as_bytes())];
    let dir = save_dir();
    if persist_async(
        dir.clone(),
        room_id.clone(),
        seat_digests.clone(),
        game.clone(),
        Vec::new(),
    )
    .await
    .is_err()
    {
        return;
    }
    for (seat, (ws, tok)) in [
        (Some(&mut host), tok0.as_str()),
        (guest.as_mut(), tok1.as_str()),
    ]
    .into_iter()
    .enumerate()
    {
        let Some(ws) = ws else { continue };
        if !send(ws, config_packet(&game, &room_id, seat, Some(tok), false)).await {
            return;
        }
    }
    let mut exploration = Exploration::default();
    exploration.observe(&game);
    let (ev_tx, ev_rx) = mpsc::channel(16);
    ACTIVE.lock().unwrap().insert(room_id.clone(), ev_tx);
    tokio::spawn(run_room(
        permit,
        RoomState {
            exploration,
            cursors: Default::default(),
            dir,
            room: room_id,
            seat_digests,
            game,
            orders: Vec::new(),
        },
        [Some(host), guest],
        ev_rx,
    ));
}

#[cfg(test)]
mod tests {
    use super::*;
    use earth_sim::globe::system::EntityKind;
    use std::os::unix::fs::PermissionsExt;
    use tempfile::tempdir;

    #[test]
    fn orders_step_at_once_without_speeding_up_the_match() {
        let start = Instant::now();
        let at = |ms: u64| start + Duration::from_millis(ms);
        let mut pace = Pace::new(500, start);
        pace.regular(start);
        let (mut steps, mut early) = (1u32, 0u32);
        // An order every 90 ms for one minute, then only regular steps.
        for ms in 1..=80_000u64 {
            if at(ms) >= pace.next {
                pace.regular(at(ms));
                steps += 1;
            } else if ms < 60_000 && ms % 90 == 0 && pace.early(at(ms)) {
                steps += 1;
                early += 1;
            }
            assert!(pace.hold <= 1125.5 && pace.debt <= 1000.);
        }
        assert!(early > 20);
        assert!((160..=162).contains(&steps), "{steps}");

        // The quick clock of development servers has no early steps.
        let mut quick = Pace::new(100, start);
        quick.regular(start);
        assert!(!quick.early(at(60)));
    }

    #[test]
    fn stale_cancel_cannot_hit_a_new_foundation() {
        let cancel = |seen_tick| Command::CancelBuilding {
            builder_id: 7,
            kind: EntityKind::TownCentre,
            seen_tick,
        };
        let log = [RecordedCommand {
            tick: 4,
            player: 0,
            command: Command::FoundBuilding {
                builder_id: 7,
                kind: EntityKind::TownCentre,
                body_id: 0,
                target_up: [1., 0., 0.],
                target_forward: [0., 1., 0.],
            },
        }];
        assert!(!current_queue(&cancel(3), &log));
        assert!(current_queue(&cancel(4), &log));
    }

    #[test]
    fn stale_cancel_cannot_hit_an_identical_replacement() {
        let cancel = |seen_tick| Command::CancelJob {
            building_id: 4,
            index: 0,
            length: 1,
            kind: earth_sim::globe::system::JobKind::Soldier,
            seen_tick,
        };
        let purchase = |building_id, tick| RecordedCommand {
            tick,
            player: 0,
            command: Command::Train {
                building_id,
                kind: EntityKind::Soldier,
            },
        };
        let log = [purchase(4, 8), purchase(7, 10)];
        assert!(!current_queue(&cancel(7), &log));
        assert!(current_queue(&cancel(8), &log));
        assert!(current_queue(&cancel(9), &log));
        let batch = RecordedCommand {
            tick: 10,
            player: 0,
            command: Command::TrainFive {
                building_id: 4,
                kind: EntityKind::Soldier,
            },
        };
        assert!(!current_queue(&cancel(9), &[batch]));
    }

    #[test]
    fn foreign_building_styles_follow_contact_without_leaking_research() {
        let game = System::standard(42, 2, 0, 1).unwrap();
        let town = game
            .entities()
            .iter()
            .find(|e| e.owner == Some(1) && e.kind == EntityKind::TownCentre)
            .unwrap();
        let barracks = game
            .entities()
            .iter()
            .find(|e| e.owner == Some(1) && e.kind == EntityKind::Barracks)
            .unwrap();
        let scout = game
            .entities()
            .iter()
            .find(|e| e.owner == Some(0) && e.kind == EntityKind::Soldier)
            .unwrap();
        let mut snapshot = game.snapshot();
        snapshot
            .entities
            .retain(|e| e.owner != Some(0) || e.id == scout.id);
        snapshot.players[0].epoch = 7;
        let mut packets = vec![];
        for (tick, (epoch, seen, style)) in [
            (5, true, 0),
            (6, true, 1),
            (8, true, 1),
            (9, true, 2),
            (11, false, 2),
            (12, false, 3),
            (15, true, 3),
        ]
        .into_iter()
        .enumerate()
        {
            snapshot.tick = tick as u64;
            snapshot.players[1].epoch = epoch;
            snapshot.players[1].space_flight = epoch == 15;
            let unit = snapshot
                .entities
                .iter_mut()
                .find(|e| e.id == scout.id)
                .unwrap();
            let point = if seen {
                town.pose(game.body(0).unwrap())
                    .unwrap()
                    .advance(6.)
                    .unwrap()
            } else {
                scout.pose(game.body(0).unwrap()).unwrap()
            };
            unit.up = point.up();
            unit.forward = point.forward();
            let state = System::restore(snapshot.clone()).unwrap();
            let packet = view(&state, 0);
            let rows = packet["entities"].as_array().unwrap();
            assert_eq!(packet["player"]["epoch"], 7);
            assert!(packet.get("players").is_none());
            for id in [town.id, barracks.id] {
                let contact = rows.iter().find(|row| row["id"] == id);
                assert_eq!(contact.is_some(), seen);
                if let Some(row) = contact {
                    assert_eq!(row["building_style"], style);
                    for key in ["epoch", "queue", "order", "batch", "sight"] {
                        assert!(row.get(key).is_none());
                    }
                }
            }
            assert!(
                rows.iter()
                    .filter(|row| row["id"] != town.id && row["id"] != barracks.id)
                    .all(|row| row.get("building_style").is_none())
            );
            packets.push(packet);
        }
        // Optional capture for the browser test. No production fixture endpoint.
        if let Some(path) = std::env::var_os("EARTH_STYLE_FIXTURE") {
            let config = config_packet(&game, "", 0, None, false);
            std::fs::write(
                path,
                serde_json::to_vec(&json!({"config":config,"frames":packets})).unwrap(),
            )
            .unwrap();
        }
    }

    #[test]
    fn pursuit_does_not_send_hidden_contacts_or_private_aim() {
        let mut snapshot = System::standard(42, 2, 0, 15).unwrap().snapshot();
        let other = snapshot
            .entities
            .iter()
            .find(|e| e.owner == Some(1))
            .unwrap()
            .clone();
        let soldier = snapshot
            .entities
            .iter_mut()
            .find(|e| e.owner == Some(0) && e.kind == EntityKind::Soldier)
            .unwrap();
        let id = soldier.id;
        let here = soldier.up;
        soldier.order = EntityOrder::Attack {
            target_id: other.id,
            aim_up: Some(other.up),
        };
        soldier.waypoints.push(here);
        let row = |state| {
            let packet = view(&System::restore(state).unwrap(), 0);
            packet["entities"]
                .as_array()
                .unwrap()
                .iter()
                .find(|e| e["id"] == id)
                .unwrap()
                .clone()
        };
        let hidden = row(snapshot.clone());
        assert_eq!(hidden["order"], "Idle");
        assert!(hidden.get("via").is_none());
        let target = snapshot
            .entities
            .iter_mut()
            .find(|e| e.id == other.id)
            .unwrap();
        target.up = here;
        let visible = row(snapshot);
        assert_eq!(visible["order"], json!({"Attack":{"target_id":other.id}}));
        assert_eq!(visible["via"], json!([here]));
    }

    #[test]
    fn remote_attack_warns_only_victim_and_expires() {
        let game = System::standard(42, 2, 0, 15).unwrap();
        let mut snapshot = game.snapshot();
        let victim = snapshot
            .entities
            .iter_mut()
            .find(|e| e.owner == Some(0) && e.kind == EntityKind::Villager)
            .unwrap();
        victim.hp = 1;
        let target_id = victim.id;
        let pose = victim
            .pose(game.body(0).unwrap())
            .unwrap()
            .advance(1.)
            .unwrap();
        let attacker = snapshot
            .entities
            .iter_mut()
            .find(|e| e.owner == Some(1) && e.kind == EntityKind::Soldier)
            .unwrap();
        attacker.up = pose.up();
        attacker.forward = pose.forward();
        let unit_id = attacker.id;
        let mut state = System::restore(snapshot.clone()).unwrap();
        let mut memory = Exploration::default();
        memory.observe(&state);
        assert!(submit(&mut state, 0, Command::SetCamera { body_id: 1 }));
        assert!(submit(
            &mut state,
            1,
            Command::Attack { unit_id, target_id }
        ));
        let mut cursor = Cursor::default();
        let before = memory.frame(&state, 0, &mut cursor);
        assert!(before.get("attacks").is_none());
        memory.step(&mut state);
        assert!(state.entity(target_id).is_none());
        let alert = memory.frame(&state, 0, &mut cursor);
        let hit = &alert["attacks"]["0"];
        assert_eq!(hit["unit_id"], target_id);
        assert_eq!(hit["body_id"], 0);
        assert_eq!(hit.as_object().unwrap().len(), 5);
        assert_eq!(alert["entities"], json!([]));
        assert!(submit(&mut state, 1, Command::SetCamera { body_id: 2 }));
        assert!(
            memory
                .frame(&state, 1, &mut Cursor::default())
                .get("attacks")
                .is_none()
        );
        let mut returning = System::restore(state.snapshot()).unwrap();
        assert!(submit(&mut returning, 0, Command::SetCamera { body_id: 0 }));
        let home = memory.frame(&returning, 0, &mut cursor);
        assert!(home.get("attacks").is_none());
        if let Some(path) = std::env::var_os("EARTH_ALERT_FIXTURE") {
            let config = config_packet(&game, "", 0, None, false);
            std::fs::write(
                path,
                serde_json::to_vec(
                    &json!({"config":config,"before":before,"alert":alert,"home":home}),
                )
                .unwrap(),
            )
            .unwrap();
        }
        for _ in 0..120 {
            memory.step(&mut state);
        }
        assert!(
            memory
                .frame(&state, 0, &mut cursor)
                .get("attacks")
                .is_none()
        );
    }

    #[test]
    fn visible_group_target_uses_one_command() {
        let game = System::standard(42, 2, 0, 15).unwrap();
        let mut snapshot = game.snapshot();
        let soldiers: Vec<_> = game
            .entities()
            .iter()
            .filter(|e| e.owner == Some(0) && e.kind == EntityKind::Soldier)
            .collect();
        let dest = soldiers[0]
            .pose(game.body(0).unwrap())
            .unwrap()
            .advance(10.)
            .unwrap();
        let target = snapshot
            .entities
            .iter_mut()
            .find(|e| e.owner == Some(1) && e.kind == EntityKind::Soldier)
            .unwrap();
        target.up = dest.up();
        target.forward = dest.forward();
        let target_id = target.id;
        let mut state = System::restore(snapshot).unwrap();
        let before = view(&state, 0);
        let unit_ids: Vec<_> = soldiers.iter().map(|e| e.id).collect();
        let command = Command::AttackGroup {
            unit_ids: unit_ids.clone(),
            target_id,
        };
        assert!(submit(&mut state, 0, command.clone()));
        let after = view(&state, 0);
        for id in unit_ids {
            let row = after["entities"]
                .as_array()
                .unwrap()
                .iter()
                .find(|row| row["id"] == id)
                .unwrap();
            assert_eq!(row["order"], json!({"Attack":{"target_id":target_id}}));
        }
        if let Some(path) = std::env::var_os("EARTH_ATTACK_FIXTURE") {
            let config = config_packet(&game, "", 0, None, false);
            std::fs::write(
                path,
                serde_json::to_vec(
                    &json!({"config":config,"before":before,"after":after,"command":command}),
                )
                .unwrap(),
            )
            .unwrap();
        }
    }

    #[test]
    fn delivery_keeps_material_private_and_checks_target_and_view() {
        let mut initial = System::standard(42, 2, 0, 14).unwrap().snapshot();
        let town = initial
            .entities
            .iter()
            .find(|e| e.owner == Some(0) && e.kind == EntityKind::TownCentre)
            .unwrap()
            .clone();
        let worker = initial
            .entities
            .iter_mut()
            .find(|e| e.owner == Some(0) && e.kind == EntityKind::Villager)
            .unwrap();
        let id = worker.id;
        worker.carry = 4;
        worker.cargo = Some((EntityKind::Gold, 0));
        worker.carry_wood = false;
        worker.up = town.up;
        worker.forward = town.forward;
        let other = initial
            .entities
            .iter_mut()
            .find(|e| e.owner == Some(1) && e.kind == EntityKind::TownCentre)
            .unwrap();
        other.up = town.up;
        other.forward = town.forward;
        let foreign = other.id;
        let mut game = System::restore(initial).unwrap();
        let row = |seat| {
            view(&game, seat)["entities"]
                .as_array()
                .unwrap()
                .iter()
                .find(|e| e["id"] == id)
                .unwrap()
                .clone()
        };
        assert_eq!(row(0)["material"], "gold");
        assert!(row(1).get("material").is_none());
        assert!(row(1).get("carry").is_none());
        let deliver = |depot_id| Command::Deliver {
            unit_ids: vec![id],
            body_id: 0,
            depot_id: Some(depot_id),
        };
        assert!(!submit(&mut game, 0, deliver(foreign)));
        assert!(!submit(&mut game, 1, deliver(foreign)));
        assert!(submit(&mut game, 0, Command::SetCamera { body_id: 1 }));
        assert!(!submit(&mut game, 0, deliver(town.id)));
        assert!(submit(&mut game, 0, Command::SetCamera { body_id: 0 }));
        assert!(submit(&mut game, 0, deliver(town.id)));
        let gold = game.players()[0].stock.gold;
        game.step();
        assert_eq!(game.players()[0].stock.gold, gold + 4);
    }

    #[test]
    fn only_observed_targets_and_same_body_orders() {
        let mut game = System::standard(42, 2, 0, 15).unwrap();
        let villager = game
            .entities()
            .iter()
            .find(|e| e.owner == Some(0) && e.kind == EntityKind::Villager)
            .unwrap();
        let unit_id = villager.id;
        let target_up = villager.up;
        let stop = Command::Stop {
            unit_ids: vec![unit_id],
            body_id: 0,
        };
        assert!(submit(&mut game, 0, stop.clone()));
        assert!(submit(&mut game, 0, Command::SetCamera { body_id: 1 }));
        assert!(!submit(&mut game, 0, stop));
        assert!(submit(&mut game, 0, Command::SetCamera { body_id: 0 }));
        let other = game
            .entities()
            .iter()
            .find(|e| e.owner == Some(1))
            .unwrap()
            .id;
        let hidden = game
            .entities()
            .iter()
            .find(|e| {
                e.kind.is_resource()
                    && e.body_id == 0
                    && !game.visible_entities(0, 0).contains(&e.id)
            })
            .unwrap()
            .id;
        let frame = view(&game, 0);
        let rows = frame["entities"].as_array().unwrap();
        assert!(
            rows.iter()
                .any(|row| row["id"] == unit_id && row["sight"] == EntityKind::Villager.sight())
        );
        assert!(
            rows.iter()
                .all(|row| row["id"] != other && row["id"] != hidden)
        );
        assert!(
            rows.iter()
                .filter(|row| row["owner"].is_null())
                .all(|row| row.get("sight").is_none())
        );
        let unit_ids = game
            .entities()
            .iter()
            .filter(|e| e.owner == Some(0) && e.kind == EntityKind::Villager)
            .take(2)
            .map(|e| e.id)
            .collect::<Vec<_>>();
        assert_eq!(unit_ids.len(), 2);
        assert!(!submit(
            &mut game,
            0,
            Command::GatherGroup {
                unit_ids: unit_ids.clone(),
                resource_id: hidden
            }
        ));
        assert!(!submit(
            &mut game,
            0,
            Command::AttackGroup {
                unit_ids,
                target_id: other
            }
        ));
        let before = game.snapshot();
        assert!(!submit(
            &mut game,
            0,
            Command::Gather {
                unit_id,
                resource_id: hidden
            }
        ));
        assert!(!submit(
            &mut game,
            0,
            Command::Attack {
                unit_id,
                target_id: other
            }
        ));
        assert_eq!(before, game.snapshot());
        assert!(submit(&mut game, 0, Command::SetCamera { body_id: 1 }));
        assert!(!submit(
            &mut game,
            0,
            Command::Move {
                unit_id,
                body_id: 0,
                target_up
            }
        ));
        assert_eq!(view(&game, 0)["entities"], json!([]));
        assert_eq!(view(&game, 1)["player"]["viewed_body"], 0);
    }

    #[test]
    fn base_profile_caps_ai_and_replays_without_space_flight() {
        use EpochProfile::Base;
        assert!(System::with_profile(42, 2, 2, 15, 4096, Base).is_none());
        let keys = [sha256_hex(b"host"), sha256_hex(b"guest")];
        let dir = tempdir().unwrap();
        let mut capped = System::with_profile(42, 2, 0, 14, 4096, Base).unwrap();
        let building_id = capped
            .entities()
            .iter()
            .find(|e| e.owner == Some(0) && e.kind == EntityKind::TownCentre)
            .unwrap()
            .id;
        assert!(!submit(&mut capped, 0, Command::Advance { building_id }));
        assert_eq!(
            config_packet(&capped, "base", 0, None, false)["profile"],
            "EE"
        );
        assert_eq!(view(&capped, 0)["advance"], Value::Null);
        for ai in [0, 2] {
            let mut game = System::with_profile(42, 2, ai, 13, 4096, Base).unwrap();
            assert_ne!(
                game.sim_hash(),
                System::with_radius(42, 2, ai, 13, 4096).unwrap().sim_hash()
            );
            assert_eq!(game.advancement(0).unwrap().target, 14);
            let mut invalid = game.snapshot();
            invalid.players[1].profile = EpochProfile::Expansion;
            assert!(System::restore(invalid).is_none());
            if ai == 2 {
                for _ in 0..8000 {
                    game.step();
                    if game.players()[1].epoch == 14 {
                        break;
                    }
                }
                assert_eq!(game.players()[1].epoch, 14);
                assert!(!game.players()[1].space_flight);
                assert!(game.advancement(1).is_none());
            }
            save_match(dir.path(), "base", &keys, &game, &[]).unwrap();
            let loaded = load_match(dir.path(), "base").unwrap();
            assert_eq!(loaded.game.snapshot(), game.snapshot());
        }
    }

    #[test]
    fn planet_size_roundtrips_with_replay() {
        let dir = tempdir().unwrap();
        let keys = [sha256_hex(b"host"), sha256_hex(b"guest")];
        for radius in [2048, 4096, 12000] {
            for (ai, epoch) in [(0, 15), (2, 14)] {
                let mut game = System::with_radius(42, 2, ai, epoch, radius).unwrap();
                let r = f64::from(radius);
                assert_eq!(
                    game.bodies().iter().map(|b| b.radius).collect::<Vec<_>>(),
                    [r, 384., r]
                );
                let standard = System::standard(42, 2, ai, epoch).unwrap();
                assert_eq!(game.sim_hash() == standard.sim_hash(), radius == 2048);
                let cmd = Command::SetCamera { body_id: 2 };
                assert!(submit(&mut game, 0, cmd.clone()));
                let order = RecordedCommand {
                    tick: 0,
                    player: 0,
                    command: cmd,
                };
                for _ in 0..50 {
                    game.step();
                }
                save_match(dir.path(), "size", &keys, &game, &[order]).unwrap();
                let loaded = load_match(dir.path(), "size").unwrap();
                assert_eq!(loaded.game.snapshot(), game.snapshot());
            }
        }
        for r in [0, 384, 2049, 12001, u32::MAX] {
            assert!(System::with_radius(42, 2, 0, 15, r).is_none());
        }
    }

    #[test]
    fn cheats_require_solo_and_survive_replay() {
        use earth_sim::globe::system::Cheat;
        let mut duel = System::standard(42, 2, 0, 15).unwrap();
        let mut game = System::standard(42, 2, 2, 15).unwrap();
        let mut orders = Vec::new();
        let stock = game.players()[0].stock.food;
        for action in [Cheat::FastBuild, Cheat::Resources] {
            let cmd = Command::Cheat(action);
            assert!(!submit(&mut duel, 0, cmd.clone()));
            assert!(!submit(&mut game, 1, cmd.clone()));
            assert!(submit(&mut game, 0, cmd.clone()));
            orders.push(RecordedCommand {
                tick: game.tick(),
                player: 0,
                command: cmd,
            });
            game.step();
        }
        assert_eq!(game.players()[0].stock.food, stock + 5000);
        assert_eq!(game.players()[0].fast_build, Some(true));
        let dir = tempdir().unwrap();
        let keys = [sha256_hex(b"host"), sha256_hex(b"computer")];
        save_match(dir.path(), "cheats", &keys, &game, &orders).unwrap();
        let loaded = load_match(dir.path(), "cheats").unwrap();
        assert_eq!(loaded.game.snapshot(), game.snapshot());
    }

    #[test]
    fn editor_layout_survives_disk_replay() {
        let dir = tempdir().unwrap();
        let keys = [sha256_hex(b"host"), sha256_hex(b"computer")];
        let layout = vec![
            [0, 180_000_000, 0],
            [1, 0, 90_000_000],
            [7, -179_000_000, 0],
            [5, 178_000_000, 0],
        ];
        let start = |mask| {
            System::with_layout(
                12,
                2,
                mask,
                3,
                2048,
                EpochProfile::Expansion,
                layout.clone(),
            )
        };
        assert!(start(0).is_none());
        let mut game = start(2)
            .unwrap()
            .with_shared_sites(true)
            .unwrap()
            .with_infantry(true)
            .unwrap()
            .with_setup(Some(Setup {
                deathmatch: false,
                speed: 1.,
                extra_groves: true,
            }))
            .unwrap()
            .with_morale(MoraleMode::default())
            .unwrap()
            .continuous_harvest();
        let house = game
            .entities()
            .iter()
            .find(|e| e.kind == EntityKind::House)
            .unwrap();
        assert_eq!(house.owner, Some(0));
        assert!(house.up[2] < -0.999 && house.up[0] < 0.);
        for _ in 0..65 {
            game.step();
        }
        save_match(dir.path(), "editor", &keys, &game, &[]).unwrap();
        let loaded = load_match(dir.path(), "editor").unwrap().game;
        assert_eq!(loaded.snapshot(), game.snapshot());
    }

    #[test]
    fn economy_setup_and_legacy_rules_survive_disk_replay() {
        let dir = tempdir().unwrap();
        let keys = [sha256_hex(b"host"), sha256_hex(b"computer")];
        for (deathmatch, speed) in [(false, 0.5), (true, 2.), (false, 1.)] {
            let setup = Setup {
                deathmatch,
                speed,
                extra_groves: speed == 0.5,
            };
            assert_eq!(setup.valid(false), speed == 1.);
            let mut initial = System::standard(42, 2, 2, 1)
                .unwrap()
                .with_setup((speed != 1.).then_some(setup))
                .unwrap()
                .snapshot();
            initial.shared_economy = speed != 1.;
            let mut game = System::restore(initial).unwrap();
            for _ in 0..65 {
                game.step();
            }
            save_match(dir.path(), "pace", &keys, &game, &[]).unwrap();
            let loaded = load_match(dir.path(), "pace").unwrap().game;
            assert_eq!(loaded.snapshot(), game.snapshot());
            assert_eq!(loaded.speed_factor(), speed);
            assert_eq!(
                loaded.training_ticks(EntityKind::Villager),
                if speed == 1. { 10 } else { 56 }
            );
        }
    }

    #[test]
    fn last_age_logging_resumes_after_disk_reload_only_for_new_matches() {
        let dir = tempdir().unwrap();
        let keys = [sha256_hex(b"host"), sha256_hex(b"guest")];
        for enabled in [false, true] {
            let mut game = System::standard(42, 2, 0, 15)
                .unwrap()
                .with_shared_sites(true)
                .unwrap()
                .with_infantry(true)
                .unwrap();
            if enabled {
                game = game.continuous_harvest()
            }
            let worker = game
                .entities()
                .iter()
                .find(|e| e.owner == Some(0) && e.kind == EntityKind::Villager)
                .unwrap()
                .id;
            let source = game
                .visible_entities(0, 0)
                .into_iter()
                .find(|&id| game.entity(id).unwrap().kind == EntityKind::Tree)
                .unwrap();
            let command = Command::Gather {
                unit_id: worker,
                resource_id: source,
            };
            let before = game.players()[0].stock.wood;
            assert!(submit(&mut game, 0, command.clone()));
            let log = [RecordedCommand {
                tick: 0,
                player: 0,
                command,
            }];
            for _ in 0..400 {
                game.step();
                if game.entity(worker).unwrap().carry == 10 {
                    break;
                }
            }
            assert_eq!(game.entity(worker).unwrap().carry, 10);
            save_match(dir.path(), "lumber", &keys, &game, &log).unwrap();
            let mut loaded = load_match(dir.path(), "lumber").unwrap().game;
            assert_eq!(loaded.snapshot(), game.snapshot());
            for _ in 0..600 {
                loaded.step();
                if loaded.players()[0].stock.wood >= before + 20 {
                    break;
                }
            }
            assert_eq!(
                loaded.players()[0].stock.wood,
                before + if enabled { 20 } else { 10 }
            );
        }
    }

    #[test]
    fn infantry_and_ai_research_survive_disk_replay() {
        let dir = tempdir().unwrap();
        let keys = [sha256_hex(b"host"), sha256_hex(b"computer")];
        let mut game = System::standard(42, 2, 2, 2)
            .unwrap()
            .with_end_epoch(3)
            .unwrap()
            .with_world_limit(100)
            .unwrap()
            .with_shared_sites(true)
            .unwrap()
            .with_morale(MoraleMode::Standard)
            .unwrap()
            .with_infantry(true)
            .unwrap();
        let site = game
            .entities()
            .iter()
            .find(|e| e.owner == Some(0) && e.kind == EntityKind::Barracks)
            .unwrap()
            .id;
        let command = Command::Infantry {
            building_id: site,
            object: 20,
            batch: true,
            upgrade: false,
        };
        game.command(0, command.clone()).unwrap();
        let log = [RecordedCommand {
            tick: 0,
            player: 0,
            command,
        }];
        for _ in 0..2500 {
            game.step();
            if game.players()[1].equipped(20) == 21 {
                break;
            }
        }
        assert_eq!(game.players()[1].equipped(20), 21);
        save_match(dir.path(), "infantry", &keys, &game, &log).unwrap();
        let loaded = load_match(dir.path(), "infantry").unwrap().game;
        assert_eq!(loaded.snapshot(), game.snapshot());
    }

    #[test]
    fn wonder_clock_survives_disk_replay() {
        let dir = tempdir().unwrap();
        let keys = [sha256_hex(b"host"), sha256_hex(b"guest")];
        for rule in [
            None,
            Some(WonderRule {
                required: 1,
                seconds: 180,
            }),
        ] {
            let mut game = System::standard(42, 2, 0, 15)
                .and_then(|s| s.with_shared_sites(true))
                .and_then(|s| s.with_infantry(true))
                .and_then(|s| s.with_arsenal(true))
                .and_then(|s| {
                    s.with_setup(Some(Setup {
                        deathmatch: true,
                        extra_groves: false,
                        speed: 1.,
                    }))
                })
                .and_then(|s| s.with_economy(true))
                .and_then(|s| s.with_wonders(rule))
                .unwrap();
            let config = config_packet(&game, "hold", 0, None, false);
            assert_eq!(
                config["buildings"].to_string().contains("Pharos"),
                rule.is_some()
            );
            let builder = game
                .entities()
                .iter()
                .find(|e| e.owner == Some(0) && e.kind == EntityKind::Villager)
                .unwrap();
            let (builder_id, home) = (builder.id, builder.pose(game.body(0).unwrap()).unwrap());
            let mut log = Vec::new();
            for i in 0..96 {
                let site = home
                    .turn(f64::from(i % 16) * 0.39)
                    .and_then(|p| p.advance(20. + f64::from(i / 16) * 5.))
                    .unwrap();
                let command = Command::FoundBuilding {
                    builder_id,
                    kind: EntityKind::Pharos,
                    body_id: 0,
                    target_up: site.up(),
                    target_forward: site.forward(),
                };
                if game.command(0, command.clone()).is_ok() {
                    log.push(RecordedCommand {
                        tick: 0,
                        player: 0,
                        command,
                    });
                    break;
                }
            }
            assert_eq!(!log.is_empty(), rule.is_some());
            for _ in 0..2100 {
                game.step();
            }
            // Both seats read the clock, only the owner sees the lighthouse.
            for seat in [0, 1] {
                let frame = view(&game, seat);
                assert_eq!(
                    frame["countdowns"].as_array().unwrap().len(),
                    usize::from(rule.is_some())
                );
                assert_eq!(
                    frame["entities"].to_string().contains("Pharos"),
                    rule.is_some() && seat == 0
                );
            }
            save_match(dir.path(), "hold", &keys, &game, &log).unwrap();
            let loaded = load_match(dir.path(), "hold").unwrap().game;
            assert_eq!(loaded.wonder_rule(), rule);
            assert_eq!(loaded.snapshot(), game.snapshot());
        }
    }

    #[test]
    fn hall_research_survives_disk_replay() {
        let dir = tempdir().unwrap();
        let keys = [sha256_hex(b"host"), sha256_hex(b"guest")];
        for site in [
            None,
            Some(EntityKind::Hospital),
            Some(EntityKind::University),
            Some(EntityKind::Temple),
        ] {
            let medicine = site.is_some();
            let wanted = site.unwrap_or(EntityKind::Hospital);
            // Each has something left to study in the age they start in.
            let age = if wanted == EntityKind::University {
                4
            } else {
                5
            };
            let mut game = System::standard(42, 2, 0, age)
                .and_then(|s| s.with_shared_sites(true))
                .and_then(|s| s.with_infantry(true))
                .and_then(|s| s.with_arsenal(true))
                .and_then(|s| s.with_economy(true))
                .and_then(|s| s.with_medicine(medicine))
                .and_then(|s| s.with_workshop(medicine))
                .and_then(|s| {
                    s.with_university(matches!(
                        site,
                        Some(EntityKind::University | EntityKind::Temple)
                    ))
                })
                .and_then(|s| s.with_clergy(site == Some(EntityKind::Temple)))
                .and_then(|s| s.with_prophets(site == Some(EntityKind::Temple)))
                .unwrap();
            assert_eq!(view(&game, 0)["care"].is_null(), !medicine);
            let kinds = config_packet(&game, "ward", 0, None, false)["buildings"].to_string();
            assert_eq!(kinds.contains("Hospital"), medicine);
            assert_eq!(
                kinds.contains("University"),
                matches!(wanted, EntityKind::University | EntityKind::Temple)
            );
            let builder_id = game
                .entities()
                .iter()
                .find(|e| e.owner == Some(0) && e.kind == EntityKind::Villager)
                .unwrap()
                .id;
            let town = game
                .entities()
                .iter()
                .find(|e| e.owner == Some(0) && e.kind == EntityKind::TownCentre)
                .and_then(|e| e.pose(game.body(0)?))
                .unwrap();
            let mut log = Vec::new();
            for i in 0..16 {
                let place = town
                    .turn(f64::from(i) * 0.39)
                    .unwrap()
                    .advance(20.)
                    .unwrap();
                let command = Command::FoundBuilding {
                    builder_id,
                    kind: wanted,
                    body_id: 0,
                    target_up: place.up(),
                    target_forward: place.forward(),
                };
                if game.command(0, command.clone()).is_ok() {
                    log.push(RecordedCommand {
                        tick: 0,
                        player: 0,
                        command,
                    });
                    break;
                }
            }
            assert_eq!(!log.is_empty(), medicine);
            for _ in 0..400 {
                game.step();
            }
            let ward = game
                .entities()
                .iter()
                .find(|e| e.kind == wanted)
                .map(|e| e.id);
            assert_eq!(ward.is_some(), medicine);
            if let Some(building_id) = ward {
                let tech = game
                    .research_offers(0)
                    .into_iter()
                    .find(|t| t.site == wanted)
                    .unwrap()
                    .id;
                let command = Command::Research { building_id, tech };
                game.command(0, command.clone()).unwrap();
                log.push(RecordedCommand {
                    tick: game.tick(),
                    player: 0,
                    command,
                });
            }
            for _ in 0..30 {
                game.step();
            }
            save_match(dir.path(), "ward", &keys, &game, &log).unwrap();
            let loaded = load_match(dir.path(), "ward").unwrap().game;
            assert_eq!(loaded.medicine(), medicine);
            assert_eq!(loaded.university(), game.university());
            assert_eq!(loaded.clergy(), game.clergy());
            assert_eq!(loaded.prophets(), game.prophets());
            assert_eq!(loaded.snapshot(), game.snapshot());
        }
    }

    #[test]
    fn new_garrisons_survive_disk_replay_and_defend_both_colonies() {
        let dir = tempdir().unwrap();
        let keys = [sha256_hex(b"host"), sha256_hex(b"computer")];
        let mut game = System::standard(42, 2, 2, 15)
            .unwrap()
            .with_shared_sites(true)
            .unwrap()
            .with_setup(Some(Setup {
                deathmatch: false,
                extra_groves: false,
                speed: 1.,
            }))
            .unwrap();
        for _ in 0..300 {
            game.step();
        }
        save_match(dir.path(), "barracks", &keys, &game, &[]).unwrap();
        let mut loaded = load_match(dir.path(), "barracks").unwrap().game;
        assert_eq!(loaded.snapshot(), game.snapshot());
        for _ in 0..2200 {
            loaded.step();
        }
        for body in [0, 1, 2] {
            for kind in [
                EntityKind::Barracks,
                EntityKind::TownCentre,
                EntityKind::Soldier,
            ] {
                assert!(
                    loaded
                        .entities()
                        .iter()
                        .any(|e| e.owner == Some(1) && e.body_id == body && e.kind == kind),
                    "{body} {kind:?}"
                );
            }
        }
    }

    #[test]
    fn second_expedition_survives_disk_reload_and_legacy_rules() {
        let dir = tempdir().unwrap();
        let keys = [sha256_hex(b"host"), sha256_hex(b"computer")];
        for enabled in [false, true] {
            let mut initial = System::standard(42, 2, 2, 15).unwrap().snapshot();
            initial.second_planet_ai = enabled;
            let mut game = System::restore(initial).unwrap();
            for _ in 0..600 {
                game.step();
                if game.transfers().iter().any(|t| t.to_body == 2) {
                    break;
                }
            }
            assert_eq!(game.transfers().len(), usize::from(enabled));
            save_match(dir.path(), "expedition", &keys, &game, &[]).unwrap();
            let mut loaded = load_match(dir.path(), "expedition").unwrap().game;
            assert_eq!(loaded.snapshot(), game.snapshot());
            for _ in 0..400 {
                game.step();
                loaded.step();
            }
            assert_eq!(loaded.snapshot(), game.snapshot());
            for body in [0, 1, 2] {
                let towns = game
                    .entities()
                    .iter()
                    .filter(|e| {
                        e.owner == Some(1) && e.kind == EntityKind::TownCentre && e.body_id == body
                    })
                    .count();
                assert_eq!(towns, usize::from(body != 2 || enabled));
            }
        }
    }

    #[test]
    fn solo_ai_replays_without_a_human_socket_or_external_orders() {
        let dir = tempdir().unwrap();
        let keys = [sha256_hex(b"host"), sha256_hex(b"computer")];
        for epoch in [1, 14, 15] {
            let mut game = System::standard(42, 2, 2, epoch).unwrap();
            let defenders = |g: &System| {
                g.entities()
                    .iter()
                    .filter(|e| e.owner == Some(1) && e.kind == EntityKind::Soldier)
                    .count()
            };
            let before = defenders(&game);
            for _ in 0..200 {
                game.step();
            }
            assert!(defenders(&game) > before);
            save_match(dir.path(), "solo", &keys, &game, &[]).unwrap();
            let loaded = load_match(dir.path(), "solo").unwrap();
            assert_eq!(loaded.game.snapshot(), game.snapshot());
            assert_eq!(authenticate(&loaded.game, &keys, "host"), Some(0));
            assert_eq!(authenticate(&loaded.game, &keys, "computer"), None);

            // Even a replay consistent with its snapshot must not drive the AI seat.
            let order = RecordedCommand {
                tick: game.tick(),
                player: 1,
                command: Command::SetCamera { body_id: 1 },
            };
            game.command(1, order.command.clone()).unwrap();
            save_match(dir.path(), "solo", &keys, &game, &[order]).unwrap();
            assert!(load_match(dir.path(), "solo").is_err());
        }
    }

    #[test]
    fn persist_and_reload_mid_transfer_verifies_replay_and_tokens() {
        let dir = tempdir().unwrap();
        let mut game = System::standard(42, 2, 0, 15).unwrap();
        let mut orders = Vec::new();

        let villager = game
            .entities()
            .iter()
            .find(|e| e.owner == Some(0) && e.kind == EntityKind::Villager)
            .unwrap()
            .clone();
        let body0 = game.body(0).unwrap();
        let base_pose = villager.pose(body0).unwrap();
        let mut placed = false;
        for step in 0..12 {
            let angle = (step as f64) * std::f64::consts::TAU / 12.0;
            let pose = base_pose.turn(angle).unwrap().advance(10.0).unwrap();
            let cmd = Command::FoundBuilding {
                builder_id: villager.id,
                kind: EntityKind::Launchpad,
                body_id: 0,
                target_up: pose.up(),
                target_forward: pose.forward(),
            };
            let tick = game.tick();
            if submit(&mut game, 0, cmd.clone()) {
                orders.push(RecordedCommand {
                    tick,
                    player: 0,
                    command: cmd,
                });
                placed = true;
                break;
            }
        }
        assert!(placed);
        for _ in 0..60 {
            game.step();
            if game
                .entities()
                .iter()
                .any(|e| e.owner == Some(0) && e.kind == EntityKind::Launchpad)
            {
                break;
            }
        }
        assert!(
            game.entities()
                .iter()
                .any(|e| e.owner == Some(0) && e.kind == EntityKind::Launchpad)
        );

        let landing = game.dry_landing_pose(1, 0).unwrap();
        let launch_cmd = Command::LaunchTransfer {
            passenger_ids: vec![villager.id],
            from_body: 0,
            to_body: 1,
            landing_up: landing.up(),
            landing_forward: landing.forward(),
        };
        let pad = game
            .entities()
            .iter()
            .find(|e| e.owner == Some(0) && e.kind == EntityKind::Launchpad)
            .unwrap()
            .id;
        let frame = view(&game, 0);
        let unit = frame["entities"]
            .as_array()
            .unwrap()
            .iter()
            .find(|row| row["id"] == villager.id)
            .unwrap();
        assert_eq!(unit["pad"], pad);
        assert!(
            view(&game, 1)["entities"]
                .as_array()
                .unwrap()
                .iter()
                .all(|row| row.get("pad").is_none())
        );
        let launch_tick = game.tick();
        assert!(submit(&mut game, 0, launch_cmd.clone()));
        orders.push(RecordedCommand {
            tick: launch_tick,
            player: 0,
            command: launch_cmd,
        });
        // Advance partway through the flight, then persist mid-transfer.
        for _ in 0..10 {
            game.step();
        }
        assert_eq!(game.transfers().len(), 1);
        assert!(game.transfers()[0].ticks_left > 5);

        let digests = [sha256_hex(b"secret-seat-0"), sha256_hex(b"secret-seat-1")];
        let hash = save_match(dir.path(), "match_42", &digests, &game, &orders).unwrap();
        let path = dir.path().join("match_42.json");
        assert_eq!(fs::metadata(&path).unwrap().permissions().mode() & 0o077, 0);
        let raw = fs::read_to_string(&path).unwrap();
        assert!(!raw.contains("secret-seat-0"));
        assert!(!raw.contains("secret-seat-1"));

        let mut loaded = load_match(dir.path(), "match_42").unwrap();
        assert_eq!(format!("{:016x}", loaded.game.sim_hash()), hash);
        assert_eq!(loaded.game.transfers().len(), 1);
        let f = &view(&loaded.game, 0)["flights"][0];
        assert_eq!(f["pads"], json!([pad]));
        assert_eq!(f["elapsed"], 10);
        assert_eq!(f["passenger"], villager.id);
        assert_eq!(f["up"], json!(loaded.game.transfers()[0].landing_up));
        assert_eq!(
            f["forward"],
            json!(loaded.game.transfers()[0].landing_forward)
        );
        assert_eq!(view(&loaded.game, 1)["flights"], json!([]));
        let mut observer = loaded.game.clone();
        assert!(submit(&mut observer, 0, Command::SetCamera { body_id: 1 }));
        let approach = view(&observer, 0);
        assert_eq!(approach["entities"], json!([]));
        assert_eq!(approach["flights"][0], *f);
        let transfer = loaded.game.transfers()[0].id;
        assert_eq!(
            authenticate(&loaded.game, &loaded.seat_digests, "secret-seat-0"),
            Some(0)
        );
        assert_eq!(
            authenticate(&loaded.game, &loaded.seat_digests, "secret-seat-1"),
            Some(1)
        );
        assert_eq!(
            authenticate(&loaded.game, &loaded.seat_digests, "wrong-token"),
            None
        );

        // Continue simulation after reload until landing on Moon and verify parity.
        while !loaded.game.transfers().is_empty() {
            loaded.game.step();
            game.step();
        }
        assert!(loaded.game.launch_sites(transfer).is_none());
        assert_eq!(loaded.game.sim_hash(), game.sim_hash());
        assert!(
            loaded
                .game
                .entities()
                .iter()
                .any(|e| e.id == villager.id && e.body_id == 1)
        );
    }

    #[test]
    fn replay_uses_saved_rules_and_checks_unhashed_fields_and_future_orders() {
        let dir = tempdir().unwrap();
        let digests = [sha256_hex(b"a"), sha256_hex(b"b")];
        let mut initial = System::standard(7, 2, 0, 15).unwrap().snapshot();
        initial.version = 1;
        initial.navigation = None;
        let mut game = System::restore(initial).unwrap();
        game.step();
        save_match(dir.path(), "legacy", &digests, &game, &[]).unwrap();
        let legacy = load_match(dir.path(), "legacy").unwrap();
        assert_eq!(legacy.game.snapshot(), game.snapshot());
        let restored = legacy
            .exploration
            .frame(&legacy.game, 0, &mut Cursor::default());
        assert!(!restored["explored"]["cm"].as_array().unwrap().is_empty());
        let camera = RecordedCommand {
            tick: 2,
            player: 0,
            command: Command::SetCamera { body_id: 1 },
        };
        save_match(
            dir.path(),
            "future",
            &digests,
            &game,
            std::slice::from_ref(&camera),
        )
        .unwrap();
        assert!(load_match(dir.path(), "future").is_err());
        game.command(0, camera.command).unwrap();
        save_match(dir.path(), "missing", &digests, &game, &[]).unwrap();
        assert!(load_match(dir.path(), "missing").is_err());
    }

    #[test]
    fn reject_tampered_checksum_replay_mismatch_and_invalid_room_names() {
        let dir = tempdir().unwrap();
        let game = System::standard(7, 2, 0, 15).unwrap();
        let digests = [sha256_hex(b"a"), sha256_hex(b"b")];
        save_match(dir.path(), "clean-room", &digests, &game, &[]).unwrap();

        for bad in ["", "../escape", "a/b", "room.json", "space name"] {
            assert!(load_match(dir.path(), bad).is_err());
        }
        std::os::unix::fs::symlink("clean-room.json", dir.path().join("alias.json")).unwrap();
        assert!(load_match(dir.path(), "alias").is_err());

        let path = dir.path().join("clean-room.json");
        let original = fs::read_to_string(&path).unwrap();
        let tampered = original.replace("\"seed\":7", "\"seed\":8");
        fs::write(&path, &tampered).unwrap();
        assert!(load_match(dir.path(), "clean-room").is_err());

        // Even with a recomputed checksum, a snapshot diverging from replay must fail.
        let mut parsed: SavedMatch = serde_json::from_str(&original).unwrap();
        parsed.payload.snapshot.players[0].stock.wood += 999;
        parsed.checksum = sha256_hex(&serde_json::to_vec(&parsed.payload).unwrap());
        fs::write(&path, serde_json::to_vec(&parsed).unwrap()).unwrap();
        assert!(load_match(dir.path(), "clean-room").is_err());
    }
}
