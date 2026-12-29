//! Headless room worker. The trusted host supplies one batch per tick.
//! Peer bytes are transport metadata, never decoded from a player's order.
use earth_protocol::order::Order;
use earth_sim::simulation::{Simulation, TICK_MS};
use std::io::{self, Read, Write};
use std::time::{Duration, Instant};

fn main() -> io::Result<()> {
    let mut args = std::env::args().skip(1);
    let mut room = args
        .next()
        .and_then(|v| v.parse().ok())
        .and_then(Simulation::new)
        .ok_or_else(|| io::Error::other("usage: earth-server PLAYERS [--fast]"))?;
    let fast = match args.next().as_deref() {
        Some("--fast") => true,
        None => false,
        _ => return Err(io::Error::other("unknown mode")),
    };
    let mut input = io::stdin().lock();
    let mut output = io::stdout().lock();
    let mut count = [0];
    let mut deadline = Instant::now();
    while input.read(&mut count)? != 0 {
        let mut batch = vec![0; usize::from(count[0]) * (Order::LEN + 1)];
        input.read_exact(&mut batch)?;
        if !fast {
            deadline += Duration::from_millis(TICK_MS.into());
            std::thread::sleep(deadline.saturating_duration_since(Instant::now()));
        }
        for (i, frame) in batch.as_chunks::<{ Order::LEN + 1 }>().0.iter().enumerate() {
            if let Err(reason) = room.submit(frame[0], &frame[1..]) {
                eprintln!("tick={} index={i} reject={reason:?}", room.tick());
            }
        }
        room.step();
        writeln!(output, "{} {:016x}", room.tick(), room.checksum())?;
        output.flush()?;
    }
    Ok(())
}
