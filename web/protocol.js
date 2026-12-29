// Version of the simulation rules understood by this client and its replay log.
export const rules = 'river-1'
export const maxCommandAge = 50

export function orderPacket(player, tick, seq, cmd) {
  return {type:'command', rules, player, tick, seq, cmd}
}
