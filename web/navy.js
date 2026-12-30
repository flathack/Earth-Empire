import {kernel} from './kernel.js'

export const frigates=Array.from({length:kernel.frigate_count()},(_,level)=>{
  const cost=kernel.frigate_cost(level)
  return {
    object:kernel.frigate_object(level),
    price:{wood:kernel.raft_wood(),iron:kernel.raft_iron()},ticks:kernel.raft_ticks(),
    epoch:kernel.frigate_epoch(level),hp:kernel.frigate_hp(level),
    attack:kernel.frigate_attack(level),range:kernel.frigate_range(level),
    reload:kernel.frigate_reload(level),sight:kernel.frigate_sight(level),
    speed:kernel.frigate_speed(level),
    upgrade:level?{price:{wood:cost,iron:cost},ticks:kernel.frigate_ticks(level)}:null
  }
})
export const warRaft=frigates[0]

export function frigateUpgrade(game,owner){
  const p=game.players[owner]
  if(game.navy!==2||!p)return null
  return frigates[kernel.frigate_upgrade(p.epoch,game.settings.profile==='AoC',p.frigateLevel??0)].upgrade
}
