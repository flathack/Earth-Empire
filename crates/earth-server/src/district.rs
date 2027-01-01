//! A temporary district has one owner. A random fragment link grants only
//! the right to watch that owner's view until the owner disconnects.
use axum::extract::ws::{Message, WebSocket};
use earth_sim::globe::{
    Body,
    district::{
        District, Plot,
        logging::{Logging, Phase},
    },
};
use serde::Deserialize;
use std::{
    collections::HashMap,
    io::Read,
    sync::{LazyLock, Mutex},
};
use tokio::{
    sync::{Semaphore, watch},
    time::{Duration, MissedTickBehavior, interval, timeout},
};

#[derive(Deserialize, Clone, Copy, PartialEq)]
#[serde(deny_unknown_fields)]
struct Open {
    id: u32,
    radius: f64,
    seed: u32,
    seat: u32,
    #[serde(default)]
    live: bool,
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Watch {
    watch: String,
    config: Open,
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Build {
    at: [f64; 2],
    yaw: f64,
    airfield: bool,
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Harvest {
    id: u32,
    seat: u32,
    worker: u32,
    tree: usize,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Patrol {
    id: u32,
    seat: u32,
    worker: u32,
    patrol: [f64; 2],
}

#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
enum Destination {
    Land([f64; 3]),
    Recall,
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Travel {
    id: u32,
    seat: u32,
    worker: u32,
    destination: Destination,
}

type Rooms = HashMap<String, (Open, watch::Receiver<String>)>;
static ROOMS: LazyLock<Mutex<Rooms>> = LazyLock::new(|| Mutex::new(HashMap::new()));
struct Room(String, watch::Sender<String>);
impl Room {
    fn create(config: Open) -> Option<Self> {
        let mut key = [0u8; 24];
        std::fs::File::open("/dev/urandom")
            .ok()?
            .read_exact(&mut key)
            .ok()?;
        let key = base64::Engine::encode(&base64::engine::general_purpose::URL_SAFE_NO_PAD, key);
        let (tx, rx) = watch::channel(String::new());
        ROOMS.lock().ok()?.insert(key.clone(), (config, rx));
        Some(Self(key, tx))
    }
}
impl Drop for Room {
    fn drop(&mut self) {
        if let Ok(mut rooms) = ROOMS.lock() {
            rooms.remove(&self.0);
        }
    }
}

async fn send(ws: &mut WebSocket, text: String) -> bool {
    matches!(
        timeout(Duration::from_secs(5), ws.send(Message::Text(text.into()))).await,
        Ok(Ok(()))
    )
}
async fn observe(mut ws: WebSocket, join: Watch) {
    let Some((config, mut rx)) = ROOMS.lock().ok().and_then(|r| r.get(&join.watch).cloned()) else {
        return;
    };
    if config != join.config {
        return;
    }
    loop {
        let text = rx.borrow_and_update().clone();
        if !text.is_empty() && !send(&mut ws, text).await {
            return;
        }
        tokio::select! {
        result=rx.changed()=>if result.is_err(){return},
        msg=ws.recv()=>if !matches!(msg,Some(Ok(Message::Ping(_)|Message::Pong(_)))){return},
        }
    }
}

pub async fn run(mut ws: WebSocket) {
    static SLOTS: Semaphore = Semaphore::const_new(32);
    let Ok(_slot) = SLOTS.try_acquire() else {
        return;
    };
    let Ok(Some(Ok(Message::Text(raw)))) = timeout(Duration::from_secs(10), ws.recv()).await else {
        return;
    };
    if let Ok(join) = serde_json::from_str::<Watch>(&raw) {
        return observe(ws, join).await;
    }
    static OWNERS: Semaphore = Semaphore::const_new(16);
    let Ok(_owner) = OWNERS.try_acquire() else {
        return;
    };
    let Ok(open) = serde_json::from_str::<Open>(&raw) else {
        return;
    };
    let Some(body) = Body::new(open.id, open.radius) else {
        return;
    };
    let Ok(Some(layout)) =
        tokio::task::spawn_blocking(move || District::new(body, open.seed, open.seat)).await
    else {
        return;
    };
    let mut game = Logging::new(layout);
    let room = if open.live {
        let Some(room) = Room::create(open) else {
            return;
        };
        if !send(&mut ws, serde_json::json!({"invite":room.0}).to_string()).await {
            return;
        }
        Some(room)
    } else {
        if !send(&mut ws, "ready".into()).await {
            return;
        }
        None
    };
    let ms = if std::env::var("EARTH_PACE").is_ok_and(|s| s == "relaxed") {
        250
    } else {
        100
    };
    let mut timer = interval(Duration::from_millis(ms));
    timer.set_missed_tick_behavior(MissedTickBehavior::Skip);
    let mut remaining = 1024;
    loop {
        if let Some(room) = &room {
            let text = serde_json::json!({"worker":game.worker(),"plots":game.plots()}).to_string();
            room.1.send_replace(text.clone());
            if !send(&mut ws, text).await {
                return;
            }
        }
        if remaining == 0 {
            return;
        }
        let active = !matches!(
            game.worker().phase,
            Phase::Idle | Phase::Stationed | Phase::Blocked
        );
        let msg = tokio::select! {
        _=timer.tick(),if active=>{
        let Ok(updated)=tokio::task::spawn_blocking(move||{game.tick();game}).await else{return};
        game=updated;
        continue
        },
        result=timeout(Duration::from_secs(300),ws.recv())=>result,
        };
        remaining -= 1;
        let raw = match msg {
            Ok(Some(Ok(Message::Text(t)))) => t,
            Ok(Some(Ok(Message::Ping(_) | Message::Pong(_)))) => continue,
            _ => return,
        };
        if let Ok(job) = serde_json::from_str::<Travel>(&raw) {
            let mut accepted = false;
            if open.live && job.id == open.id && job.seat == open.seat && job.worker == 2 {
                let target = match job.destination {
                    Destination::Land(n) => Some(n),
                    Destination::Recall => None,
                };
                let Ok((updated, ok)) = tokio::task::spawn_blocking(move || {
                    let ok = game.travel(body, target);
                    (game, ok)
                })
                .await
                else {
                    return;
                };
                game = updated;
                accepted = ok;
            }
            if accepted {
                if !active {
                    timer.reset()
                }
            } else if !send(&mut ws, r#"{"rejected":true}"#.into()).await {
                return;
            }
            continue;
        }
        if let Ok(job) = serde_json::from_str::<Patrol>(&raw) {
            let mut accepted = false;
            if open.live && !active && job.id == open.id && job.seat == open.seat && job.worker == 2
            {
                let Ok((updated, ok)) = tokio::task::spawn_blocking(move || {
                    let ok = game.patrol(body, job.patrol);
                    (game, ok)
                })
                .await
                else {
                    return;
                };
                game = updated;
                accepted = ok;
            }
            if accepted {
                timer.reset()
            } else if !send(&mut ws, r#"{"rejected":true}"#.into()).await {
                return;
            }
            continue;
        }
        if let Ok(job) = serde_json::from_str::<Harvest>(&raw) {
            if !open.live
                || job.id != open.id
                || job.seat != open.seat
                || job.worker != 2
                || !game.start(body, job.tree)
            {
                if !send(&mut ws, r#"{"rejected":true}"#.into()).await {
                    return;
                }
            } else if !active {
                timer.reset()
            }
            continue;
        }
        let Ok(Build { at, yaw, airfield }) = serde_json::from_str::<Build>(&raw) else {
            return;
        };
        let Ok((updated, status)) = tokio::task::spawn_blocking(move || {
            let status = game
                .place(body, Plot { at, yaw, airfield })
                .err()
                .map_or(0, |e| e as u32);
            (game, status)
        })
        .await
        else {
            return;
        };
        game = updated;
        if !send(&mut ws, status.to_string()).await {
            return;
        }
    }
}
