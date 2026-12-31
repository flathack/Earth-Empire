import {thirdWord} from './civilizations.js'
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
  if(![2,3].includes(game.navy)||!p)return null
  return frigates[kernel.frigate_upgrade(p.epoch,game.settings.profile==='AoC',p.frigateLevel??0)].upgrade
}

// Only six bits affect this hull. Share the immutable quote between the
// dock, combat and save checks without recalculating it on every tick.
const quotes=new Map()
export function frigateStatsFor(player,level){
  const base=frigates[level]
  const bits=thirdWord(player?.civilization?.mask)&(63<<8)
  if(!bits||!base)return base
  const key=bits+level
  if(!quotes.has(key)){
    const value=(slot,n)=>kernel.civ_frigate(bits,slot,n)
    quotes.set(key,Object.freeze({...base,
      ticks:value(0,base.ticks),
      price:Object.freeze({wood:value(1,base.price.wood),iron:value(1,base.price.iron)}),
      speed:value(2,base.speed),attack:value(3,base.attack),
      range:value(4,base.range),hp:value(5,base.hp)}))
  }
  return quotes.get(key)
}
