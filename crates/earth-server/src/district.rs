//! A temporary district has one owner. A random fragment link grants only
//! the right to watch that owner's view until the owner disconnects.
use axum::extract::ws::{Message, WebSocket};
use earth_sim::globe::{
    Body,
    district::{
        District, Plot,
        logging::{Logging, Planning},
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
    tree: HarvestTarget,
}
#[derive(Deserialize)]
#[serde(untagged)]
enum HarvestTarget {
    Tree(usize),
    Stop(Stop),
}
#[derive(Deserialize)]
enum Stop {
    #[serde(rename = "stop")]
    AfterDelivery,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Walk {
    id: u32,
    seat: u32,
    worker: u32,
    walk: [f64; 2],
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
    // A planning clock is independent of movement speed. Never catch up
    // missed slices in a burst, even after many queued destination changes.
    let mut clock = interval(Duration::from_millis(8));
    clock.set_missed_tick_behavior(MissedTickBehavior::Delay);
    let mut pending: Option<Planning> = None;
    let mut planning_worker = None;
    let mut building = false;
    let mut announced = false;
    let mut remaining = 1024;
    let mut camp_update = false;
    loop {
        if (pending.is_none() || camp_update)
            && let Some(room) = &room
        {
            let mut packet = serde_json::json!({"worker":game.worker(),"workers":game.workers(),"plots":game.plots()});
            if camp_update {
                packet["campUpdate"] = true.into();
            }
            let text = packet.to_string();
            room.1.send_replace(text.clone());
            if !send(&mut ws, text).await {
                return;
            }
        }
        camp_update = false;
        if remaining == 0 {
            return;
        }
        let active = game.active();
        enum Event {
            Plan,
            Tick,
            Input(Message),
        }
        let event = tokio::select! {
            _=clock.tick(),if pending.is_some()=>Event::Plan,
            _=timer.tick(),if active && (pending.is_none() || game.camp_active())=>Event::Tick,
            result=timeout(Duration::from_secs(300),ws.recv()),if !building=>match result {
                Ok(Some(Ok(message)))=>Event::Input(message),
                _=>return,
            },
        };
        let msg = match event {
            Event::Tick => {
                camp_update = pending.is_some();
                let Ok((updated, search)) = tokio::task::spawn_blocking(move || {
                    if let Some(plan) = &pending {
                        plan.tick_camp(&mut game);
                    } else {
                        game.tick();
                    }
                    (game, pending)
                })
                .await
                else {
                    return;
                };
                game = updated;
                pending = search;
                continue;
            }
            Event::Plan => {
                let mut plan = pending.take().unwrap();
                let Ok((updated, plan, result)) = tokio::task::spawn_blocking(move || {
                    let result = plan.advance_live(&mut game);
                    (game, plan, result)
                })
                .await
                else {
                    return;
                };
                game = updated;
                match result {
                    std::task::Poll::Pending => {
                        pending = Some(plan);
                        if !announced && !building {
                            if !send(&mut ws, r#"{"planning":true}"#.into()).await {
                                return;
                            }
                            announced = true;
                        }
                    }
                    std::task::Poll::Ready(status) => {
                        announced = false;
                        planning_worker = None;
                        if building {
                            building = false;
                            if !send(&mut ws, status.err().map_or(0, |e| e as u32).to_string())
                                .await
                            {
                                return;
                            }
                        } else if status.is_err()
                            && !send(&mut ws, r#"{"rejected":true}"#.into()).await
                        {
                            return;
                        }
                        if !active && status.is_ok() {
                            timer.reset()
                        }
                    }
                }
                continue;
            }
            Event::Input(message) => message,
        };
        remaining -= 1;
        let raw = match msg {
            Message::Text(t) => t,
            Message::Ping(_) | Message::Pong(_) => continue,
            _ => return,
        };
        if let Ok(job) = serde_json::from_str::<Travel>(&raw) {
            if open.live
                && job.id == open.id
                && job.seat == open.seat
                && (2..=5).contains(&job.worker)
                && planning_worker.is_none_or(|id| id == job.worker)
            {
                let target = match job.destination {
                    Destination::Land(n) => Some(n),
                    Destination::Recall => None,
                };
                // Replace a pending search, never a committed journey. All
                // candidates start at the last published simulation step.
                planning_worker = Some(job.worker);
                pending = Some(Planning::travel_for(game.clone(), body, job.worker, target));
            } else if !send(&mut ws, r#"{"rejected":true}"#.into()).await {
                return;
            }
            continue;
        }
        if pending.is_some() {
            // Do not interleave changes to obstacles or the worker with a route.
            let reply = if serde_json::from_str::<Build>(&raw).is_ok() {
                (earth_sim::globe::district::Failure::Access as u32).to_string()
            } else {
                r#"{"rejected":true}"#.into()
            };
            if !send(&mut ws, reply).await {
                return;
            }
            continue;
        }
        if let Ok(job) = serde_json::from_str::<Walk>(&raw) {
            let mut accepted = false;
            if open.live && job.id == open.id && job.seat == open.seat {
                let Ok((updated, ok)) = tokio::task::spawn_blocking(move || {
                    let ok = game.walk(body, job.worker, job.walk);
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
            if open.live && job.id == open.id && job.seat == open.seat {
                let Ok((updated, ok)) = tokio::task::spawn_blocking(move || {
                    let ok = game.patrol_for(body, job.worker, job.patrol);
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
        if let Ok(job) = serde_json::from_str::<Harvest>(&raw) {
            if !open.live
                || job.id != open.id
                || job.seat != open.seat
                || !game.assign(
                    body,
                    job.worker,
                    match job.tree {
                        HarvestTarget::Tree(i) => Some(i),
                        HarvestTarget::Stop(_) => None,
                    },
                )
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
        building = true;
        pending = Some(Planning::place(
            game.clone(),
            body,
            Plot { at, yaw, airfield },
        ));
    }
}
