import {kernel} from '../web/kernel.js'
import {footprint} from '../web/construction.js'
import {sail} from './fishing.js'
import {boatPoint,hasRiver,landPoint,isGenerated,worldSize,terrainPath} from '../web/terrain-rules.js'
import {catalogue} from '../web/army.js'

export function near(settings,ship,point){
  return kernel.shore_transfer(ship.x,ship.z,point.x,point.z,hasRiver(settings))&&
    landPoint(settings,point.x,point.z,.35)
}

export function board(game,units,ship){
  if(!game.transport||!ship?.transport||!ship.hp||ship.owner!==units[0].owner)return 'target'
  if(ship.order||!kernel.transport_room(ship.passengers.length,units.length))return 'hold'
  if(!units.every(unit=>unit.hp&&near(game.settings,ship,unit)))return 'beach'
  // Preserve identity, health, cooldown and any resources already carried.
  for(const unit of units){
    unit.order=null
    delete unit.shot
    ship.passengers.push(unit)
  }
  game.entities=game.entities.filter(e=>!units.includes(e))
  return null
}

export function disembark(game,ships,point){
  const [ship]=ships
  if(!game.transport||ships.length!==1||!ship.transport||!kernel.transport_can_land(ship.passengers.length,!!ship.order))return 'hold'
  if(!Number.isFinite(point.x)||!Number.isFinite(point.z)||!near(game.settings,ship,point))return 'beach'
  const dx=point.x-ship.x,dz=point.z-ship.z,length=Math.hypot(dx,dz)
  if(!length)return 'beach'
  // Validate the whole group before moving anyone out of the hold.
  const places=[]
  for(let i=0;i<13&&places.length<ship.passengers.length;i++){
    const offset=kernel.shore_offset(i)/length
    const x=point.x+dz*offset,z=point.z-dx*offset
    if(!near(game.settings,ship,{x,z}))continue
    if(game.entities.some(e=>e.hp&&!(e.planned&&e.owner!==ship.owner)&&
      Math.hypot(e.x-x,e.z-z)<footprint(e)+.36))continue
    places.push({x,z})
  }
  if(places.length!==ship.passengers.length)return 'beach'
  ship.passengers.forEach((unit,i)=>game.entities.push(Object.assign(unit,places[i])))
  ship.passengers=[]
  return null
}

// Transport revision 2 adds an explicit shore destination. Revision 1
// disembark orders (also used by the expedition AI) remain immediate.
export function orderLanding(game,ships,{x,z}){
  if(game.transport!==2)return 'invalid'
  const [ship]=ships
  if(ships.length!==1||!ship.transport||!ship.hp||
    !kernel.transport_can_land(ship.passengers.length,!!ship.order))return 'hold'
  const s=game.settings
  if(!Number.isFinite(x)||!Number.isFinite(z)||!boatPoint(s,ship.x,ship.z))return 'beach'
  if(near(s,ship,{x,z}))return disembark(game,ships,{x,z})
  worldSize(s)
  const ptr=kernel.transport_approach(ship.x,ship.z,x,z,isGenerated(s))
  const [u,v]=new Float64Array(kernel.memory.buffer,ptr,2)
  if(!Number.isFinite(u)||!Number.isFinite(v))return 'beach'
  // Only terrain enters route selection. Occupancy is checked on arrival.
  ship.order={type:'land',x,z,approach:{x:u,z:v}}
  return null
}

export function approachShore(game,ship){
  const order=ship.order
  if(!sail(ship,order.approach,0,game.settings))return
  ship.order=null
  disembark(game,[ship],order)
}

function validLanding(game,ship){
  const s=game.settings,{approach:to,x,z,portX,portZ,path}=ship.order
  if(game.transport!==2||!ship.transport||!ship.passengers?.length||
    !Number.isFinite(x)||!Number.isFinite(z)||!Number.isFinite(to?.x)||!Number.isFinite(to?.z)||
    !boatPoint(s,to.x,to.z)||!near(s,to,{x,z}))return false
  if(!isGenerated(s))return ship.x*to.x>0&&path===undefined&&portX===undefined&&portZ===undefined
  // Before the first step sail has no cached path. It will ask Rust for one.
  if(path===undefined)return portX===undefined&&portZ===undefined&&
    terrainPath(s,ship,to,true)!==null
  if(portX!==to.x||portZ!==to.z||!Array.isArray(path))return false
  let from=ship
  for(let i=path.length-1;i>=-1;i--){
    const dest=i<0?to:path[i]
    if(!Number.isFinite(dest?.x)||!Number.isFinite(dest?.z)||
      !kernel.terrain_segment(from.x,from.z,dest.x,dest.z,true))return false
    from=dest
  }
  return true
}

export function validHolds(game){
  const ids=new Set((game.entities??[]).map(e=>e.id))
  for(const ship of game.entities??[]){
    if(!game.transport&&ship.queue?.some(job=>job.kind==='transport'))return false
    if(ship.order?.type==='land'&&!ship.transport)return false
    if(ship.transport===undefined&&ship.passengers===undefined)continue
    if(!game.transport||!game.fishing||ship.type!=='boat'||ship.transport!==true||
       !game.players[ship.owner]||!boatPoint(game.settings,ship.x,ship.z)||
       !Array.isArray(ship.passengers)||ship.passengers.length>kernel.transport_capacity()||
       ship.load||ship.order&&ship.order.type!=='move'&&
       (ship.order.type!=='land'||!validLanding(game,ship)))return false
    for(const unit of ship.passengers){
      if(!unit||unit.owner!==ship.owner||unit.order!==null||unit.passengers||unit.transport||
         !Number.isSafeInteger(unit.id)||unit.id<=0||unit.id>=game.nextId||ids.has(unit.id)||
         !(unit.hp>0&&unit.hp<=unit.maxHp)||!['soldier','villager'].includes(unit.type)||
         unit.type==='soldier'&&!catalogue(game.settings.profile).byId.has(unit.unit))return false
      ids.add(unit.id)
    }
  }
  return true
}
