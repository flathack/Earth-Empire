//! Headless room worker. The trusted host supplies one batch per tick.
//! Peer bytes are transport metadata, never decoded from a player's order.
use earth_protocol::order::Order;
use earth_sim::lobby::{Role, lobby_controls};
use earth_sim::simulation::{Simulation, TICK_MS};
use std::io::{self, Read, Write};
use std::time::{Duration, Instant};

fn main() -> io::Result<()> {
    let mut args = std::env::args().skip(1);
    let usage =
        || io::Error::other("usage: earth-server PLAYERS [--fast] [--roles=human,observer,...]");
    let players = args.next().and_then(|v| v.parse().ok()).ok_or_else(usage)?;
    let mut room = Simulation::new(players).ok_or_else(usage)?;
    let mut roles = None;
    let mut fast = false;
    for arg in args {
        if arg == "--fast" && !fast {
            fast = true;
            continue;
        }
        let list = arg.strip_prefix("--roles=").ok_or_else(usage)?;
        let roster = list
            .split(',')
            .map(|name| match name {
                "human" => Ok(Role::Human),
                "observer" => Ok(Role::Observer),
                "computer" => Ok(Role::Computer),
                "closed" => Ok(Role::Closed),
                _ => Err(usage()),
            })
            .collect::<io::Result<Vec<_>>>()?;
        if roles.is_some() || roster.len() != players as usize {
            return Err(usage());
        }
        roles = Some(roster);
    }
    let roles = roles.unwrap_or_else(|| vec![Role::Human; players as usize]);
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
            if !roles
                .get(frame[0] as usize)
                .is_some_and(|role| lobby_controls(*role as u32, false))
            {
                eprintln!("tick={} index={i} reject=Player", room.tick());
                continue;
            }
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
