import {warRaft} from '../web/navy.js'
import {kernel} from '../web/kernel.js'
import {boatPoint,hasWater} from '../web/terrain-rules.js'
import {sail,sameReach} from './fishing.js'

export function navalOrder(game,boats,target,hostile){
  if(game.navy!==1||boats.some(e=>!e.warRaft))return 'unit'
  if(target?.type!=='boat'||!target.hp||!hostile(game,boats[0].owner,target.owner))return 'target'
  if(!boats.every(e=>sameReach(e,target,game.settings)))return 'water'
  for(const boat of boats)boat.order={type:'attack',target:target.id}
  return null
}

export function navalStep(game,boat,byId,hostile){
  if(boat.cooldown)boat.cooldown--
  const order=boat.order
  if(!order)return
  if(order.type==='move'){
    if(sail(boat,order,0,game))boat.order=null
    return
  }
  const target=byId.get(order.target)
  const valid=order.type==='attack'&&target?.type==='boat'&&target.hp>0&&hostile(game,boat.owner,target.owner)
  const dx=target?.x-boat.x,dz=target?.z-boat.z
  const action=kernel.raft_action(dx,dz,valid,boat.cooldown)
  if(!action){boat.order=null;return}
  if(action===1){
    // Leave room for rounding on diagonal approaches. Firing still
    // requires an in-range result from Rust on the following tick.
    sail(boat,target,warRaft.range-1e-8,game)
    return
  }
  boat.facing=Math.atan2(dx,dz)
  if(action===3){
    boat.shot={tick:game.tick,target:target.id}
    boat.cooldown=warRaft.reload
    target.hp=kernel.raft_remaining(target.hp)
    if(!target.hp)boat.order=null
  }
}

export function validNavy(game){
  if(game.navy!==undefined&&(game.navy!==1||game.scenario||!game.fishing))return false
  for(const e of game.entities??[]){
    const enabled=game.navy===1&&game.players[e.owner]?.epoch>=warRaft.epoch
    if(e.warRaft!==undefined){
      if(!enabled||e.type!=='boat'||e.warRaft!==true||e.transport!==undefined||
        e.level!==undefined||e.passengers!==undefined||e.load||e.maxHp!==warRaft.hp||
        !(e.hp>0&&e.hp<=warRaft.hp)||!Number.isInteger(e.cooldown)||e.cooldown<0||
        e.cooldown>warRaft.reload||!boatPoint(game.settings,e.x,e.z))return false
      if(e.order&&!(e.order.type==='move'&&boatPoint(game.settings,e.order.x,e.order.z)||
        e.order.type==='attack'&&Number.isSafeInteger(e.order.target)&&e.order.target>0&&e.order.target!==e.id))return false
    }else if(e.type==='boat'&&e.order?.type==='attack')return false
    if(e.passengers!==undefined&&!Array.isArray(e.passengers))return false
    if(e.queue!==undefined&&!Array.isArray(e.queue))return false
    if(e.passengers?.some(u=>u?.warRaft!==undefined))return false
    for(const job of e.queue??[]){
      if(job.kind!=='warRaft')continue
      if(!enabled||!hasWater(game.settings)||e.type!=='dock'||e.buildLeft||job.unit!==undefined||
        job.total!==warRaft.ticks||!Number.isInteger(job.left)||job.left<1||job.left>job.total||
        job.paid?.wood!==warRaft.price.wood||job.paid.iron!==warRaft.price.iron||
        Object.keys(job.paid).length!==2)return false
    }
  }
  return true
}
