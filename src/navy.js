import {hunters} from '../web/submarine.js'
import {damage,targetFamily} from './damage.js'
import {concealed} from './emissaries.js'

import {thirdWord} from '../web/civilizations.js'
import {warRaft,frigates,frigateStatsFor,frigateUpgrade} from '../web/navy.js'
import {kernel} from '../web/kernel.js'
import {boatPoint,hasWater} from '../web/terrain-rules.js'
import {sail,sameReach} from './fishing.js'

function hullId(ship){
  if(ship.hunter)return hunters[ship.hunterLevel].object
  return ship.warRaft?frigates[ship.frigateLevel??0].object:108
}

export function navalOrder(game,boats,target,hostile){
  if(!game.navy||boats.some(e=>!e.warRaft&&!e.hunter))return 'unit'
  if(target?.type!=='boat'||!target.hp||target.hunter&&concealed(game,boats[0].owner,target)||!hostile(game,boats[0].owner,target.owner))return 'target'
  if(!boats.every(e=>sameReach(e,target,game.settings)))return 'water'
  for(const boat of boats)boat.order={type:'attack',target:target.id}
  return null
}

export {refitFleet} from './fleet.js'

export function navalStep(game,boat,byId,hostile){
  if(boat.cooldown)boat.cooldown--
  const order=boat.order
  if(!order)return
  if(order.type==='move'){
    if(sail(boat,order,0,game))boat.order=null
    return
  }
  const target=byId.get(order.target)
  const valid=order.type==='attack'&&target?.type==='boat'&&target.hp>0&&(!target.hunter||!concealed(game,boat.owner,target))&&hostile(game,boat.owner,target.owner)
  const dx=target?.x-boat.x,dz=target?.z-boat.z
  const p=game.players[boat.owner],level=boat.frigateLevel??0,stats=boat.hunter?hunters[boat.hunterLevel]:frigateStatsFor(p,level)
  const action=boat.hunter?
    kernel.hunter_action(boat.hunterLevel,dx,dz,valid,boat.cooldown,valid?targetFamily(hullId(target)):0):
    kernel.frigate_civ_action(level,dx,dz,valid,boat.cooldown,thirdWord(p.civilization?.mask))
  if(!action){boat.order=null;return}
  if(action===1){
    // Leave room for rounding on diagonal approaches. Firing still
    // requires an in-range result from Rust on the following tick.
    sail(boat,target,stats.range-1e-8,game)
    return
  }
  boat.facing=Math.atan2(dx,dz)
  if(action===3){
    boat.shot={tick:game.tick,target:target.id}
    boat.cooldown=stats.reload
    if(boat.hunter||target.hunter){
      const points=damage(game.settings.profile,stats.object,hullId(target),{attack:stats.attack})
      target.hp=Math.max(0,target.hp-points)
    }else target.hp=kernel.naval_remaining(game.navy,level,thirdWord(p.civilization?.mask),
      !!target.warRaft,target.frigateLevel??0,target.hp)
    if(!target.hp)boat.order=null
  }
}

export function validNavy(game){
  if(game.navy!==undefined&&(![1,2].includes(game.navy)||game.scenario||!game.fishing))return false
  const pending=new Set()
  for(const player of game.players??[]){
    const level=player?.frigateLevel
    if(level===undefined)continue
    if(game.navy!==2||!Number.isInteger(level)||level<1||level>=frigates.length||
      kernel.frigate_upgrade(player.epoch,game.settings.profile==='AoC',level-1)!==level)return false
  }
  for(const e of game.entities??[]){
    const p=game.players?.[e.owner]
    const enabled=game.navy&&p?.epoch>=warRaft.epoch
    if(!e.warRaft&&e.frigateLevel!==undefined)return false
    if(e.warRaft!==undefined){
      const stats=frigateStatsFor(p,p?.frigateLevel??0)
      if(!enabled||e.frigateLevel!==p.frigateLevel||e.type!=='boat'||e.warRaft!==true||e.transport!==undefined||
        e.level!==undefined||e.passengers!==undefined||e.load||e.maxHp!==stats.hp||
        !(e.hp>0&&e.hp<=stats.hp)||!Number.isInteger(e.cooldown)||e.cooldown<0||
        e.cooldown>warRaft.reload||!boatPoint(game.settings,e.x,e.z))return false
      if(e.order&&!(e.order.type==='move'&&boatPoint(game.settings,e.order.x,e.order.z)||
        e.order.type==='attack'&&Number.isSafeInteger(e.order.target)&&e.order.target>0&&e.order.target!==e.id))return false
    }else if(!e.hunter&&e.type==='boat'&&e.order?.type==='attack')return false
    if(e.passengers!==undefined&&!Array.isArray(e.passengers))return false
    if(e.queue!==undefined&&!Array.isArray(e.queue))return false
    if(e.passengers?.some(u=>u?.warRaft!==undefined||u?.frigateLevel!==undefined))return false
    for(const job of e.queue??[]){
      if(job.kind!=='warRaft'&&job.kind!=='frigateRefit')continue
      const refit=job.kind==='frigateRefit'
      const order=refit?frigateUpgrade(game,e.owner):frigateStatsFor(p,p?.frigateLevel??0)
      if(!order||refit&&pending.has(e.owner))return false
      if(refit)pending.add(e.owner)
      if(!enabled||!hasWater(game.settings)||e.type!=='dock'||e.buildLeft||job.unit!==undefined||
        job.total!==order.ticks||!Number.isInteger(job.left)||job.left<1||job.left>job.total||
        job.paid?.wood!==order.price.wood||job.paid.iron!==order.price.iron||
        Object.keys(job.paid).length!==2)return false
    }
  }
  return true
}
