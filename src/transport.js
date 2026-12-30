import {automaticLanding,cargoSlots} from '../web/cargo.js'
import {kernel} from '../web/kernel.js'
import {near,landingPlaces,shoreStop} from '../web/landing.js'
import {sail} from './fishing.js'
import {boatPoint,isGenerated,terrainPath} from '../web/terrain-rules.js'
import {catalogue} from '../web/army.js'
export {near}

export function board(game,units,ship){
  if(!game.transport||!ship?.transport||!ship.hp||ship.owner!==units[0].owner)return 'target'
  if(ship.order||!kernel.transport_room(game.transport,cargoSlots(game,ship.passengers),cargoSlots(game,units)))return 'hold'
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
  if(!Number.isFinite(point.x)||!Number.isFinite(point.z))return 'beach'
  const places=landingPlaces(game,ship,point)
  if(!places)return 'beach'
  ship.passengers.forEach((unit,i)=>game.entities.push(Object.assign(unit,places[i])))
  ship.passengers=[]
  return null
}

// Transport revision 2 adds an explicit shore destination. Revision 1
// disembark orders (also used by the expedition AI) remain immediate.
export function orderLanding(game,ships,{x,z}){
  if(!automaticLanding(game.transport))return 'invalid'
  const [ship]=ships
  if(ships.length!==1||!ship.transport||!ship.hp||
    !kernel.transport_can_land(ship.passengers.length,!!ship.order))return 'hold'
  const s=game.settings
  if(!Number.isFinite(x)||!Number.isFinite(z)||!boatPoint(s,ship.x,ship.z))return 'beach'
  if(near(s,ship,{x,z}))return disembark(game,ships,{x,z})
  const approach=shoreStop(s,ship,{x,z})
  if(!approach)return 'beach'
  ship.order={type:'land',x,z,approach}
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
  if(!automaticLanding(game.transport)||!ship.transport||!ship.passengers?.length||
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
       !Array.isArray(ship.passengers)||ship.passengers.length>kernel.transport_limit(game.transport)||
       ship.load||ship.order&&ship.order.type!=='move'&&
       (ship.order.type!=='land'||!validLanding(game,ship)))return false
    for(const unit of ship.passengers){
      if(!unit||unit.owner!==ship.owner||unit.order!==null||unit.passengers||unit.transport||
         !Number.isSafeInteger(unit.id)||unit.id<=0||unit.id>=game.nextId||ids.has(unit.id)||
         !(unit.hp>0&&unit.hp<=unit.maxHp)||!['soldier','villager'].includes(unit.type)||
         unit.type==='soldier'&&!catalogue(game.settings.profile).byId.has(unit.unit))return false
      ids.add(unit.id)
    }
    if(cargoSlots(game,ship.passengers)>kernel.transport_limit(game.transport))return false
  }
  return true
}
