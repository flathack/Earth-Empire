import {concealed} from './emissaries.js'
import {thirdWord} from '../web/civilizations.js'
import {warRaft,frigates,frigateStatsFor,frigateUpgrade} from '../web/navy.js'
import {kernel} from '../web/kernel.js'
import {boatPoint,hasWater} from '../web/terrain-rules.js'
import {validCourse} from './transport.js'
import {sail,sameReach} from './fishing.js'

export function navalOrder(game,boats,target,hostile){
  if(!game.navy||boats.some(e=>!e.warRaft&&!e.hunter))return 'unit'
  if(target?.type!=='boat'||!target.hp||target.hunter&&concealed(game,boats[0].owner,target)||!hostile(game,boats[0].owner,target.owner))return 'target'
  if(!boats.every(e=>sameReach(e,target,game.settings)))return 'water'
  for(const boat of boats)boat.order={type:'attack',target:target.id}
  return null
}

export {refitFleet} from './fleet.js'

export function navalStep(game,boat,byId,hostile){
  const order=boat.order
  if(!order&&!boat.cooldown)return
  const candidate=order?.type==='attack'?byId.get(order.target):null
  const target=candidate?.type==='boat'&&candidate.hp>0&&hostile(game,boat.owner,candidate.owner)&&
    (!candidate.hunter||!concealed(game,boat.owner,candidate))?candidate:null
  // Only live contacts cross the boundary. The kernel advances reload even
  // when the ship is idle or has a movement order instead of a target.
  const kind=!target?0:target.hunter?3:target.warRaft?2:1
  const dx=target?target.x-boat.x:0,dz=target?target.z-boat.z:0
  const ptr=kernel.naval_tick(game.navy,!!boat.hunter,boat.hunterLevel??boat.frigateLevel??0,
    thirdWord(game.players[boat.owner].civilization?.mask),boat.cooldown,kind,
    target?.hunterLevel??target?.frigateLevel??0,dx,dz,target?.hp??0)
  const [cooldown,action,value]=new Float64Array(kernel.memory.buffer,ptr,3)
  boat.cooldown=cooldown
  if(!order)return
  if(order.type==='move'){
    if(sail(boat,order,0,game))boat.order=null
    return
  }
  if(action===0){boat.order=null;return}
  if(action===1){sail(boat,target,value,game);return}
  // Preserve the host bearing in replay hashes. Reloading ships still turn.
  boat.facing=Math.atan2(dx,dz)
  if(action===2)return
  boat.shot={tick:game.tick,target:target.id}
  target.hp=value
  if(action===4)boat.order=null
}

export function validNavy(game){
  if(game.navy!==undefined&&(![1,2,3].includes(game.navy)||game.scenario||!game.fishing))return false
  const pending=new Set()
  for(const player of game.players??[]){
    const level=player?.frigateLevel
    if(level===undefined)continue
    if(![2,3].includes(game.navy)||!Number.isInteger(level)||level<1||level>=frigates.length||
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
      if(game.navy===3&&e.order){
        const {portX,portZ,path,type}=e.order
        if(type==='move'||path!==undefined){
          if(!validCourse(game,e,type==='move'?e.order:{x:portX,z:portZ},true))return false
        }else if(portX!==undefined||portZ!==undefined)return false
      }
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
