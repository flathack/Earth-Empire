import {siteLimit} from '../web/mining.js'
import {haulSites} from './haul.js'
import {kernel} from '../web/kernel.js'
import {harvestCost} from '../web/research.js'
import {seesContact} from './visibility.js'

export const yields={deer:'food',carcass:'food',farm:'food',tree:'wood',berries:'food',stone:'stone',gold:'gold',iron:'iron'}

export function mineOpen(game,site,ids,owner){
  if(!['stone','iron','gold','berries'].includes(site.type))return true
  const limit=siteLimit(game,owner,site.type==='berries')
  let assigned=0
  for(const other of game.entities){
    if(other.order?.type==='gather'&&other.order.target===site.id&&!ids.has(other.id))assigned++
  }
  return kernel.mine_open(assigned,ids.size,limit)
}

export function gather(game,worker,target,player){
  const order=worker.order,load=worker.load??0
  worker.resource=yields[target.type]
  const ptr=kernel.harvest_tick(order.effort??0,load,target.hp,harvestCost(player,target.type,game.footPace),
    target.type==='farm',!player.tech)
  const [effort,next,stock,returning]=new Float64Array(kernel.memory.buffer,ptr,4)
  order.effort=effort
  if(next===load)return
  if(game.entities.some(site=>site.owner===worker.owner&&site.staff!==undefined)){
    if(!load)worker.source=target.id
    else if(worker.source!==target.id)worker.source=null
  }
  worker.load=next
  target.hp=stock
  if(returning)order.returning=true
}

// Resolve in stable worker order before the exhausted entities disappear.
// A worker may only choose sources it can see. Keep any load on the way home.
export function replaceDepleted(game,byId,reachable){
  for(const worker of game.entities){
    const order=worker.order
    if(worker.type==='boat'||!worker.hp||order?.type!=='gather')continue
    const old=byId.get(order.target)
    if(!old||old.hp||old.owner!==-1)continue
    const ids=new Set([worker.id])
    const sites=game.entities.filter(e=>e.hp>0&&e.owner===-1&&e.type===old.type&&
      seesContact(worker,e,0,game.settings,game.forts,game.contactVision))
    const data=haulSites(sites)
    const count=kernel.haul_sources(old.x,old.z)
    // Route searches may grow WASM memory. Resolve IDs before the first search.
    const next=Array.from({length:count},(_,i)=>byId.get(data[3*i+2]))
      .find(e=>mineOpen(game,e,ids,worker.owner)&&reachable(worker,e))
    if(next){
      worker.order={type:'gather',target:next.id}
      if(worker.load)worker.order.returning=true
    }else if(!worker.load)worker.order=null
  }
}
