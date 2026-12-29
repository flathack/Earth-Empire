//! Public HTTP and WebSocket endpoint. The game worker owns the authoritative
//! simulation and durable seats. Each connection has its own private IPC stream.
#[cfg(unix)]
#[path = "../gateway.rs"]
mod gateway;
#[cfg(unix)]
#[tokio::main]
async fn main() -> std::io::Result<()> {
    gateway::run().await
}
#[cfg(not(unix))]
fn main() {
    panic!("earth-web requires Unix sockets")
}
