use earth_sim::globe::system::{Command, RecordedCommand, System, VictoryState, replay};

fn resignation(tick: u64) -> RecordedCommand {
    RecordedCommand {
        tick,
        player: 1,
        command: Command::Resign,
    }
}

#[test]
fn victory_tick_is_reachable_but_time_cannot_advance_after_resignation() {
    let start = System::standard(42, 2, 0, 15).unwrap().snapshot();
    let orders = [resignation(3)];
    let before = replay(start.clone(), &orders, 2).unwrap();
    assert_eq!(before.victory(), VictoryState::Ongoing);
    let end = replay(start.clone(), &orders, 3).unwrap();
    assert_eq!(end.tick(), 3);
    assert_eq!(end.victory(), VictoryState::TeamWon(0));
    assert!(replay(start, &orders, 4).is_none());
    assert!(replay(end.snapshot(), &[], 4).is_none());
    assert_eq!(replay(end.snapshot(), &[], 3).unwrap(), end);
}

#[test]
fn reject_backwards_time_and_out_of_order_logs() {
    let mut game = System::standard(7, 2, 0, 15).unwrap();
    game.step();
    let start = game.snapshot();
    assert!(replay(start.clone(), &[], 0).is_none());
    assert!(replay(start.clone(), &[resignation(0)], 2).is_none());
    assert!(replay(start, &[resignation(4), resignation(2)], 3).is_none());
}
