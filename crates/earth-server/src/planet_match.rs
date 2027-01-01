//! Temporary two-seat game. The host task owns both sockets and the only clock.
use axum::extract::ws::{Message, WebSocket};
use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use earth_sim::globe::system::{Command, System, VictoryState};
use serde::Deserialize;
use serde_json::{Value, json};
use std::{
    collections::HashMap,
    io::Read,
    sync::{LazyLock, Mutex},
};
use tokio::{
    sync::{Semaphore, oneshot},
    time::{Duration, MissedTickBehavior, interval, timeout},
};

static ROOMS: Semaphore = Semaphore::const_new(32);
static SLOTS: Semaphore = Semaphore::const_new(64);
static WAITING: LazyLock<Mutex<HashMap<String, oneshot::Sender<WebSocket>>>> =
    LazyLock::new(Default::default);

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Open {
    v: u8,
    seed: Option<u32>,
    join: Option<String>,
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

fn view(game: &System, seat: u8) -> Value {
    let player = &game.players()[seat as usize];
    let ids = game.visible_entities(seat, player.viewed_body);
    let objects: Vec<_> = ids
        .iter()
        .filter_map(|&id| game.entity(id))
        .map(|e| {
            let mut row = json!({
                "id": e.id, "owner": e.owner, "kind": e.kind, "up": e.up,
                "forward": e.forward, "hp": e.hp, "max_hp": e.max_hp
            });
            if e.owner == Some(seat) {
                row["order"] = json!(e.order);
                row["queue"] = json!(e.queue);
                row["carry"] = json!(e.carry);
            }
            row
        })
        .collect();
    let flights: Vec<_> = game
        .transfers()
        .iter()
        .filter(|f| f.owner == seat)
        .map(|f| json!({"to":f.to_body,"ticks":f.ticks_left}))
        .collect();
    json!({"v":1,"tick":game.tick(),"player":player,"entities":objects,"flights":flights,"victory":game.victory()})
}

fn submit(game: &mut System, seat: u8, cmd: Command) -> bool {
    let body = game.players()[seat as usize].viewed_body;
    let ids = game.visible_entities(seat, body);
    let own =
        |id: &u32| ids.contains(id) && game.entity(*id).is_some_and(|e| e.owner == Some(seat));
    let allowed = match &cmd {
        Command::SetCamera { .. } | Command::Resign => true,
        Command::Move {
            unit_id, body_id, ..
        } => *body_id == body && own(unit_id),
        Command::Attack { unit_id, target_id } => own(unit_id) && ids.contains(target_id),
        Command::Gather {
            unit_id,
            resource_id,
        } => own(unit_id) && ids.contains(resource_id),
        Command::FoundBuilding {
            body_id,
            builder_id,
            ..
        } => *body_id == body && own(builder_id),
        Command::Train { building_id, .. } => own(building_id),
        Command::LaunchTransfer {
            passenger_ids,
            from_body,
            ..
        } => *from_body == body && passenger_ids.iter().all(own),
    };
    allowed && game.command(seat, cmd).is_ok()
}

pub async fn run(mut host: WebSocket) {
    let Ok(_slot) = SLOTS.try_acquire() else {
        return;
    };
    let Ok(Some(Ok(Message::Text(raw)))) = timeout(Duration::from_secs(8), host.recv()).await
    else {
        return;
    };
    let Ok(Open { v: 1, seed, join }) = serde_json::from_str(&raw) else {
        return;
    };
    if let (None, Some(key)) = (seed, &join) {
        if let Some(tx) = WAITING.lock().unwrap().remove(key) {
            let _ = tx.send(host);
        }
        return;
    }
    let (Some(seed), None) = (seed, join) else {
        return;
    };
    let Ok(_room) = ROOMS.try_acquire() else {
        return;
    };
    let mut bytes = [0; 24];
    if std::fs::File::open("/dev/urandom")
        .and_then(|mut f| f.read_exact(&mut bytes))
        .is_err()
    {
        return;
    }
    let key = URL_SAFE_NO_PAD.encode(bytes);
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
    let Some(mut guest) = guest else { return };
    let Ok(Some(mut game)) =
        tokio::task::spawn_blocking(move || System::standard(seed, 2, 0, 15)).await
    else {
        return;
    };
    for (seat, ws) in [&mut host, &mut guest].into_iter().enumerate() {
        let landings: Vec<_> = game
            .bodies()
            .iter()
            .map(|b| {
                game.dry_landing_pose(b.id, seat)
                    .map(|p| json!({"landing_up":p.up(),"landing_forward":p.forward()}))
            })
            .collect();
        if !send(
            ws,
            json!({"v":1,"seed":seed,"bodies":game.bodies(),"landings":landings,"seat":seat}),
        )
        .await
        {
            return;
        }
    }
    let mut clock = interval(Duration::from_millis(100));
    clock.set_missed_tick_behavior(MissedTickBehavior::Skip);
    let mut counts = [0; 2];
    loop {
        let (seat, msg) = tokio::select! {
            _ = clock.tick() => {
                counts = [0; 2];
                let (a, b) = tokio::join!(
                    send(&mut host, view(&game, 0)),
                    send(&mut guest, view(&game, 1))
                );
                if !a || !b || game.victory() != VictoryState::Ongoing {
                    return;
                }
                game.step();
                continue;
            },
            m = host.recv() => (0, m),
            m = guest.recv() => (1, m),
        };
        let Some(Ok(frame)) = msg else { return };
        counts[seat] += 1;
        if counts[seat] > 16 {
            return;
        }
        match frame {
            Message::Text(s) => {
                let ok =
                    serde_json::from_str(&s).is_ok_and(|cmd| submit(&mut game, seat as u8, cmd));
                if !ok
                    && !send(
                        if seat == 0 { &mut host } else { &mut guest },
                        json!({"v":1,"rejected":true}),
                    )
                    .await
                {
                    return;
                }
            }
            Message::Ping(_) | Message::Pong(_) => (),
            _ => return,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use earth_sim::globe::system::EntityKind;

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
}
