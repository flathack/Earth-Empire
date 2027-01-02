use axum::{
    Router,
    extract::{
        State, WebSocketUpgrade,
        ws::{CloseFrame, Message, WebSocket},
    },
    http::{HeaderMap, HeaderValue, StatusCode, Uri, header},
    response::{IntoResponse, Response},
    routing::get,
};
use serde::Deserialize;
use std::{io, sync::Arc, time::Duration};
use tokio::{
    io::{AsyncBufReadExt, AsyncWriteExt, BufReader},
    net::{TcpListener, UnixStream},
    time::timeout,
};
use tower_http::{services::ServeDir, set_header::SetResponseHeaderLayer};

#[derive(Deserialize)]
struct Request<'a> {
    #[serde(rename = "type")]
    kind: &'a str,
    scenario: Option<earth_sim::scenario::Scenario>,
    solo: Option<bool>,
    player: Option<u8>,
    tick: Option<u64>,
    seq: Option<u64>,
    #[serde(rename = "stateCodec")]
    codec: Option<&'a str>,
    rules: Option<&'a str>,
}
#[derive(Deserialize)]
struct Packet<'a> {
    #[serde(rename = "type")]
    kind: &'a str,
    player: Option<u8>,
    tick: Option<u64>,
    rules: Option<&'a str>,
    #[serde(rename = "lastSeq")]
    last: Option<u64>,
    game: Option<Snapshot>,
    lobby: Option<Lobby>,
}
#[derive(Deserialize)]
struct Snapshot {
    tick: u64,
    players: Vec<Option<serde::de::IgnoredAny>>,
}
#[derive(Deserialize)]
struct Lobby {
    teams: Vec<u8>,
    ready: Vec<bool>,
    roles: Vec<Seat>,
}
#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
enum Seat {
    Open,
    Human,
    Observer,
    Computer,
    Closed,
}

#[derive(Clone, Copy, PartialEq)]
enum Phase {
    AwaitingSnapshot,
    Waiting,
    Playing,
}
impl Snapshot {
    fn private_to(&self, seat: u8) -> bool {
        (2..=8).contains(&self.players.len())
            && self.players.get(seat as usize).is_some_and(Option::is_some)
            && self
                .players
                .iter()
                .enumerate()
                .all(|(i, p)| p.is_none() || i == seat as usize)
    }
}

#[derive(Default)]
enum Session {
    #[default]
    New,
    Joining(bool),
    Bound {
        gzip: bool,
        seat: u8,
        last: u64,
        rules: String,
        phase: Phase,
        tick: u64,
    },
}

impl Session {
    // Only the worker may bind a connection. A failed join can be retried.
    fn worker(&mut self, raw: &str) -> bool {
        let Ok(packet) = serde_json::from_str::<Packet>(raw) else {
            return false;
        };
        match (&mut *self, packet.kind) {
            (Self::Joining(gzip), "welcome") => {
                let (Some(seat @ 0..=7), Some(last), Some(rules), Some(tick)) =
                    (packet.player, packet.last, packet.rules, packet.tick)
                else {
                    return false;
                };
                *self = Self::Bound {
                    gzip: *gzip,
                    seat,
                    last,
                    rules: rules.to_owned(),
                    phase: Phase::AwaitingSnapshot,
                    tick,
                };
            }
            (Self::Joining(_), "error") => *self = Self::New,
            (
                Self::Bound {
                    tick, seat, phase, ..
                },
                "state",
            ) => {
                let Some(snapshot) = packet.game else {
                    return false;
                };
                if !snapshot.private_to(*seat) || snapshot.tick < *tick {
                    return false;
                }
                *phase = if let Some(roster) = packet.lobby {
                    let n = snapshot.players.len();
                    if *phase == Phase::Playing
                        || snapshot.tick != 0
                        || roster.teams.len() != n
                        || roster.ready.len() != n
                        || roster.roles.len() != n
                        || roster.teams.iter().any(|&v| v as usize >= n)
                        || !matches!(roster.roles[*seat as usize], Seat::Human | Seat::Observer)
                    {
                        return false;
                    }
                    Phase::Waiting
                } else {
                    Phase::Playing
                };
                *tick = snapshot.tick;
            }
            (Self::Bound { seat, .. }, "playback") => {
                return packet.game.is_none_or(|g| g.private_to(*seat));
            }
            (Self::Bound { .. }, "welcome") => return false,
            (Self::Bound { .. }, _) => (),
            _ => return false,
        }
        true
    }
    // Called only after worker() validates the seat and private snapshot.
    // Never mix dictionaries between clients, frames or message types.
    fn encode(&self, raw: String) -> io::Result<Message> {
        if raw.len() >= 64 * 1024
            && matches!(self, Self::Bound { gzip: true, .. })
            && raw.starts_with(r#"{"type":"state","#)
        {
            use std::io::Write;
            let mut encoder =
                flate2::write::GzEncoder::new(Vec::new(), flate2::Compression::fast());
            encoder.write_all(raw.as_bytes())?;
            let packed = encoder.finish()?;
            if packed.len() < raw.len() {
                return Ok(Message::Binary(packed.into()));
            }
        }
        Ok(Message::Text(raw.into()))
    }

    fn client(&mut self, raw: &str) -> Result<(), &'static str> {
        let p = serde_json::from_str::<Request>(raw).map_err(|_| "Ungültige Nachricht")?;
        if let Some(script) = p.scenario
            && (p.kind != "join" || p.solo != Some(true) || script.check().is_err())
        {
            return Err("Ungültiges Szenario");
        }
        match (&mut *self, p.kind) {
            (Self::New, "join") => *self = Self::Joining(p.codec == Some("gzip-1")),
            (Self::New | Self::Joining(_), _) | (_, "join") => return Err("Ungültige Raumdaten"),
            (
                Self::Bound {
                    seat,
                    last,
                    rules,
                    phase,
                    tick,
                    ..
                },
                "command",
            ) => {
                if *phase != Phase::Playing {
                    return Err("lobby");
                }
                let reject = "Ungültiger Befehl oder Sequenz";
                let seq = p.seq.ok_or(reject)?;
                if p.player != Some(*seat)
                    || seq <= *last
                    || seq - *last > 1024
                    || seq > 9_007_199_254_740_991
                {
                    return Err(reject);
                }
                if p.rules != Some(rules.as_str()) {
                    return Err("Abweichende Regelversion. Bitte Seite neu laden.");
                }
                if p.tick
                    .is_none_or(|t| t < tick.saturating_sub(50) || t > *tick)
                {
                    return Err("Ungültiger oder veralteter Spielstand. Befehl wiederholen.");
                }
                // The worker repeats validation against its current tick.
                *last = seq;
            }
            (Self::Bound { .. }, _) => (),
        }
        Ok(())
    }
}

// Count rejected application frames as well as messages sent to the worker.
struct Budget {
    since: std::time::Instant,
    left: u32,
}
impl Budget {
    fn allow(&mut self) -> bool {
        let intervals = self.since.elapsed().as_millis() / 100;
        if intervals > 0 {
            self.left = (self.left + 3 * intervals.min(20) as u32).min(60);
            self.since += Duration::from_millis((intervals * 100) as u64);
        }
        if self.left == 0 {
            return false;
        }
        self.left -= 1;
        true
    }
}

async fn session(mut ws: WebSocket, path: Arc<str>) -> io::Result<()> {
    let (read, mut write) = UnixStream::connect(&*path).await?.into_split();
    let mut lines = BufReader::new(read).lines();
    let measure = std::env::var("EARTH_TICK_METRICS").as_deref() == Ok("1");
    let mut state = Session::default();
    let mut budget = Budget {
        since: std::time::Instant::now(),
        left: 60,
    };
    loop {
        let mut sample = None;
        let outgoing = tokio::select! {
            line=lines.next_line()=>{
                let Some(raw)=line? else{break};
                if raw=="!ping"{Message::Ping(Default::default())}
                else if let Some(code)=raw.strip_prefix("!close "){
                    Message::Close(Some(CloseFrame{code:code.parse().unwrap_or(1011),reason:Default::default()}))
                }else{
                    let start = (measure && raw.starts_with(r#"{"type":"state","#)).then(std::time::Instant::now);
                    if !state.worker(&raw){break}
                    let checked = start.map(|_| std::time::Instant::now());
                    let packet = state.encode(raw)?;
                    if let (Some(start), Some(checked), Session::Bound{tick,phase:Phase::Playing,..}) = (start,checked,&state){
                        sample = Some((*tick,start,checked,std::time::Instant::now()));
                    }
                    packet
                }
            }
            incoming=ws.recv()=>{
                let Some(Ok(message))=incoming else{break};
                match message{
                    Message::Close(_)=>break,
                    Message::Ping(_)=>continue,
                    Message::Pong(_)=>{write.write_all(b"!pong\n").await?;continue}
                    Message::Binary(_)=>Message::Close(Some(CloseFrame{code:1003,reason:Default::default()})),
                    Message::Text(_) if !budget.allow()=>Message::Close(Some(CloseFrame{code:1008,reason:"Rate limit".into()})),
                    Message::Text(raw)=>match state.client(&raw){
                        Ok(())=>{
                            // Quote the original input so pretty-printed JSON and
                            // decimal world coordinates survive framing verbatim.
                            let mut line=serde_json::to_vec(raw.as_str())?;
                            line.push(b'\n');
                            write.write_all(&line).await?;
                            continue
                        }
                        Err(message)=>Message::Text(serde_json::json!({"type":"error","message":message}).to_string().into())
                    }
                }
            }
        };
        let closing = matches!(outgoing, Message::Close(_));
        if !matches!(
            timeout(Duration::from_secs(10), ws.send(outgoing)).await,
            Ok(Ok(()))
        ) || closing
        {
            break;
        }
        if let Some((tick, start, checked, encoded)) = sample {
            // The async send can overlap the worker and other connections.
            let send = encoded.elapsed().as_micros();
            let check = (checked - start).as_micros();
            let encode = (encoded - checked).as_micros();
            println!(
                r#"EARTH_WS {{"tick":{tick},"checkUs":{check},"encodeUs":{encode},"sendUs":{send}}}"#
            );
        }
    }
    Ok(())
}

async fn upgrade(
    State(path): State<Arc<str>>,
    uri: Uri,
    headers: HeaderMap,
    ws: WebSocketUpgrade,
) -> Response {
    if uri.query().is_some()
        || headers.get_all(header::ORIGIN).iter().any(|origin| {
            let Some(url) = origin.to_str().ok().and_then(|s| s.parse::<Uri>().ok()) else {
                return true;
            };
            !matches!(url.scheme_str(), Some("http" | "https"))
                || url.authority().map(|a| a.as_str())
                    != headers.get(header::HOST).and_then(|h| h.to_str().ok())
        })
    {
        return StatusCode::FORBIDDEN.into_response();
    }
    if uri.path() == "/planet-match" {
        return ws
            .max_message_size(4096)
            .max_frame_size(4096)
            .on_upgrade(crate::planet_match::run);
    }
    if uri.path() == "/district" {
        return ws
            .max_message_size(512)
            .max_frame_size(512)
            .on_upgrade(crate::district::run);
    }
    ws.max_message_size(8192)
        .max_frame_size(8192)
        .on_upgrade(move |socket| async move {
            let _ = session(socket, path).await;
        })
}

pub async fn run(path: String, integrity: String) -> io::Result<()> {
    let port = std::env::var("PORT").unwrap_or_else(|_| "8080".into());
    let app = Router::new()
        .route(
            "/health",
            get(move || async move {
                (
                    [
                        ("content-type", "application/json".to_owned()),
                        ("x-earth-transport", "rust-1".to_owned()),
                        ("x-earth-store", "rust-1".to_owned()),
                        ("x-kernel-integrity", integrity),
                    ],
                    r#"{"ok":true}"#,
                )
            }),
        )
        .route("/ws", get(upgrade))
        .route("/planet-match", get(upgrade))
        .route("/district", get(upgrade))
        .nest_service(
            "/vendor/three/build",
            ServeDir::new("node_modules/three/build"),
        )
        .nest_service(
            "/vendor/three/examples/jsm",
            ServeDir::new("node_modules/three/examples/jsm"),
        )
        .fallback_service(ServeDir::new("web"))
        .layer(SetResponseHeaderLayer::overriding(
            header::X_CONTENT_TYPE_OPTIONS,
            HeaderValue::from_static("nosniff"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            header::CACHE_CONTROL,
            HeaderValue::from_static("no-cache"),
        ))
        .with_state(Arc::<str>::from(path));
    let listener = TcpListener::bind(format!("0.0.0.0:{port}")).await?;
    println!("Dawn to Orbit Rust listening on {}", listener.local_addr()?);
    axum::serve(listener, app).await
}

#[cfg(test)]
mod tests {
    use super::*;
    const JOIN: &str = r#"{"type":"join","room":"river","lobby":true}"#;
    const WELCOME: &str = r#"{"type":"welcome","player":1,"lastSeq":4,"rules":"river-1","tick":0}"#;
    const WAIT: &str = r#"{"type":"state","game":{"tick":0,"players":[null,{}]},"lobby":{"teams":[0,1],"roles":["human","human"],"ready":[false,false]}}"#;
    const PLAY: &str = r#"{"type":"state","game":{"tick":100,"players":[null,{}]}}"#;

    #[test]
    fn large_snapshots_require_opt_in_and_roundtrip_verbatim() {
        use std::io::Read;
        let mut s = Session::default();
        let big = PLAY.replace(
            "{}",
            &format!(
                r#"{{"text":"{}","x":-1.0123456789012345}}"#,
                "ü".repeat(40000)
            ),
        );
        s.client(r#"{"type":"join","stateCodec":"gzip-1"}"#)
            .unwrap();
        assert!(s.worker(r#"{"type":"error"}"#));
        s.client(JOIN).unwrap();
        assert!(s.worker(WELCOME) && s.worker(&big));
        assert!(matches!(s.encode(big.clone()).unwrap(), Message::Text(_)));
        let mut s = Session::default();
        s.client(r#"{"type":"join","stateCodec":"gzip-1"}"#)
            .unwrap();
        assert!(s.worker(WELCOME) && s.worker(&big));
        assert!(matches!(s.encode(PLAY.into()).unwrap(), Message::Text(_)));
        assert!(matches!(
            s.encode(big.replace("state", "chat")).unwrap(),
            Message::Text(_)
        ));
        let Message::Binary(bytes) = s.encode(big.clone()).unwrap() else {
            panic!()
        };
        let mut text = String::new();
        flate2::read::GzDecoder::new(bytes.as_ref())
            .read_to_string(&mut text)
            .unwrap();
        assert_eq!(text, big);
    }

    #[test]
    fn rejoin_checks_authoritative_sequence_tick_and_seat() {
        let mut s = Session::default();
        let order = |seat: u8, tick: u32, seq: u32| {
            serde_json::json!({"type":"command","player":seat,"rules":"river-1","tick":tick,"seq":seq,"cmd":{"type":"resign"}}).to_string()
        };
        assert!(s.client(&order(1, 0, 5)).is_err());
        s.client(JOIN).unwrap();
        assert!(s.client(JOIN).is_err());
        assert!(s.worker(r#"{"type":"error","message":"full"}"#));
        s.client(JOIN).unwrap();
        assert!(s.worker(WELCOME));
        assert!(s.worker(WAIT));
        assert!(s.client(&order(1, 0, 5)).is_err());
        assert!(s.worker(PLAY));
        for (seat, tick, seq) in [
            (0, 100, 5),
            (1, 100, 4),
            (1, 101, 5),
            (1, 49, 5),
            (1, 100, 1029),
        ] {
            assert!(s.client(&order(seat, tick, seq)).is_err());
        }
        s.client(&order(1, 50, 5)).unwrap();
        assert!(s.client(&order(1, 100, 5)).is_err());
        assert!(!s.worker(WAIT));
        assert!(!s.worker(WELCOME));
    }

    #[test]
    fn never_forward_another_seats_private_stock_including_playback() {
        let mut s = Session::default();
        s.client(JOIN).unwrap();
        assert!(s.worker(WELCOME));
        for kind in ["state", "playback"] {
            for players in [
                serde_json::json!([{}, null]),
                serde_json::json!([{}, {}]),
                serde_json::json!([null]),
            ] {
                assert!(
                    !s.worker(
                        &serde_json::json!({"type":kind,"game":{"tick":1,"players":players}})
                            .to_string()
                    )
                );
            }
        }
        assert!(s.worker(PLAY));
        assert!(s.worker(r#"{"type":"playback","game":{"tick":0,"players":[null,{}]}}"#));
    }
}
