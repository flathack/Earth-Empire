//! Axum owns the public listener, room directory and simulation child.
#[cfg(unix)]
#[path = "../district.rs"]
mod district;
#[cfg(unix)]
#[path = "../gateway.rs"]
mod gateway;
#[cfg(unix)]
#[path = "../host.rs"]
mod host;
#[cfg(unix)]
#[path = "../planet_match.rs"]
mod planet_match;
#[cfg(unix)]
#[path = "../rooms.rs"]
mod rooms;
#[cfg(unix)]
#[tokio::main(worker_threads = 2)]
async fn main() -> std::io::Result<()> {
    if std::env::args().nth(1).as_deref() == Some("--audit-store") {
        let scratch = tempfile::tempdir()?;
        return rooms::serve(
            earth_store::Directory::new(scratch.path().into()),
            std::io::stdin().lock(),
            std::io::stdout().lock(),
        );
    }
    host::run().await
}
#[cfg(not(unix))]
fn main() {
    panic!("earth-web requires Unix sockets")
}

fn match_tick_ms(speed: f64) -> u64 {
    let relaxed = std::env::var("EARTH_PACE").is_ok_and(|s| s == "relaxed");
    u64::from(earth_sim::settings::live_interval_ms(relaxed, speed))
        / if speed == 2. { 2 } else { 1 }
}
