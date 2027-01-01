//! One temporary atlas layout per connection. Never accept client obstacle
//! lists or write practice layouts to the match store.
use axum::extract::ws::{Message, WebSocket};
use earth_sim::globe::{
    Body,
    district::{District, Plot},
};
use serde::Deserialize;
use tokio::{
    sync::Semaphore,
    time::{Duration, timeout},
};

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Open {
    id: u32,
    radius: f64,
    seed: u32,
    seat: u32,
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Build {
    at: [f64; 2],
    yaw: f64,
    airfield: bool,
}

pub async fn run(mut ws: WebSocket) {
    static SLOTS: Semaphore = Semaphore::const_new(16);
    let Ok(_slot) = SLOTS.try_acquire() else {
        return;
    };
    let Ok(Some(Ok(Message::Text(raw)))) = timeout(Duration::from_secs(10), ws.recv()).await else {
        return;
    };
    let Ok(open) = serde_json::from_str::<Open>(&raw) else {
        return;
    };
    let Some(body) = Body::new(open.id, open.radius) else {
        return;
    };
    let Ok(Some(mut layout)) =
        tokio::task::spawn_blocking(move || District::new(body, open.seed, open.seat)).await
    else {
        return;
    };
    if ws.send(Message::Text("ready".into())).await.is_err() {
        return;
    }
    for _ in 0..1024 {
        let Ok(Some(Ok(msg))) = timeout(Duration::from_secs(300), ws.recv()).await else {
            return;
        };
        let raw = match msg {
            Message::Text(t) => t,
            Message::Ping(_) | Message::Pong(_) => continue,
            _ => return,
        };
        let Ok(Build { at, yaw, airfield }) = serde_json::from_str::<Build>(&raw) else {
            return;
        };
        let Ok((updated, status)) = tokio::task::spawn_blocking(move || {
            let status = layout
                .place(body, Plot { at, yaw, airfield })
                .err()
                .map_or(0, |e| e as u32);
            (layout, status)
        })
        .await
        else {
            return;
        };
        layout = updated;
        if ws
            .send(Message::Text(status.to_string().into()))
            .await
            .is_err()
        {
            return;
        }
    }
}
