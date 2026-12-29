import {kernel} from '../web/kernel.js'
import {medicalRank} from '../web/medicine.js'
import {scaledHealth} from '../web/building-stats.js'

export function citizenHealth(player){
  return kernel.medical_hp(65,medicalRank(player,'citizenCombat'))
}

export function strengthen(game,owner){
  const rank=medicalRank(game.players[owner],'citizenCombat')
  function apply(unit){
    if(unit.hp<=0||!(unit.type==='villager'||unit.type==='dog'))return
    const next=unit.type==='dog'?kernel.medical_hp(unit.maxHp,1):kernel.medical_hp(65,rank)
    unit.hp=scaledHealth(unit.hp,unit.maxHp,next)
    unit.maxHp=next
  }
  for(const e of game.entities){
    if(e.owner!==owner)continue
    apply(e)
    for(const passenger of e.passengers??[])apply(passenger)
  }
}

export function heal(game){
  const centres=game.entities.filter(e=>e.type==='hospital'&&e.hp>0&&!e.buildLeft&&!e.planned)
  if(!centres.length)return
  const ranks=game.players.map(p=>medicalRank(p,'healing'))
  for(const e of game.entities){
    if(e.owner<0||e.hp<=0||e.hp>=e.maxHp||!['villager','soldier','priest','prophet','dog'].includes(e.type))continue
    for(const site of centres){
      if(site.owner!==e.owner)continue
      const hp=kernel.medical_restore(ranks[e.owner],e.hp,e.maxHp,e.x-site.x,e.z-site.z)
      if(hp>e.hp){
        e.hp=hp
        break // The same patient can only receive one pulse per second.
      }
    }
  }
}
