import {kernel} from './kernel.js'

export const warRaft={
  price:{wood:kernel.raft_wood(),iron:kernel.raft_iron()},
  ticks:kernel.raft_ticks(),epoch:kernel.raft_epoch(),hp:kernel.raft_hp(),
  attack:kernel.raft_attack(),range:kernel.raft_range(),reload:kernel.raft_reload(),
  sight:kernel.raft_sight(),speed:kernel.raft_speed()
}
