use earth_protocol::order::{Action, Order};
use earth_sim::simulation::RULES;
use std::io::Write;
use std::process::{Command, Output, Stdio};

fn worker(roles: &str, peers: &[u8]) -> Output {
    let mut child = Command::new(env!("CARGO_BIN_EXE_earth-server"))
        .args(["4", "--fast", roles])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .unwrap();
    let mut batch = vec![peers.len() as u8];
    for &player in peers {
        batch.push(player);
        batch.extend(
            Order {
                rules: RULES,
                player,
                action: Action::Train,
                sequence: 1,
                tick: 0,
                building: 1 + 24 * u32::from(player),
            }
            .encode(),
        );
    }
    child.stdin.take().unwrap().write_all(&batch).unwrap();
    child.wait_with_output().unwrap()
}

#[test]
fn only_humans_can_submit_even_when_every_packet_is_valid() {
    let roles = "--roles=observer,human,computer,closed";
    let all = worker(roles, &[0, 1, 2, 3]);
    let human = worker(roles, &[1]);
    assert!(all.status.success() && human.status.success());
    assert_eq!(all.stdout, human.stdout);
    assert_ne!(human.stdout, worker(roles, &[]).stdout);
    assert!(human.stderr.is_empty());
    assert_eq!(
        String::from_utf8(all.stderr)
            .unwrap()
            .matches("reject=Player")
            .count(),
        3
    );
}
#[test]
fn reject_pending_or_truncated_rosters() {
    for arg in ["--roles=human,human", "--roles=human,open,human,closed"] {
        assert!(
            !Command::new(env!("CARGO_BIN_EXE_earth-server"))
                .args(["4", arg])
                .output()
                .unwrap()
                .status
                .success()
        );
    }
}
