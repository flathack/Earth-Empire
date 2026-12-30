import {isTower,towerCapacity,towerPassenger,towerNear,towerPlaces} from '../web/tower-cargo.js'
import {automaticLanding,cargoSlots,ferryStats,ferryUpgrade,hasRefits} from '../web/cargo.js'
import {kernel} from '../web/kernel.js'
import {near,landingPlaces,shoreStop} from '../web/landing.js'
import {sail} from './fishing.js'
import {boatPoint,isGenerated,terrainPath} from '../web/terrain-rules.js'
import {catalogue} from '../web/army.js'
export {near}

export function board(game,units,ship){
  if(units.some(unit=>unit.affliction))return 'afflicted'
  if(isTower(ship)){
    if(game.siege!==5||!ship.hp||ship.owner!==units[0].owner)return 'target'
    if(ship.order||ship.passengers.length+units.length>towerCapacity(ship))return 'hold'
    if(!units.every(u=>towerPassenger(game,u)))return 'unit'
    if(!units.every(u=>towerNear(game,ship,u)))return 'towerReach'
    return embark(game,units,ship)
  }
  if(units.some(u=>isTower(u)&&u.passengers.length))return 'hold'
  if(!game.transport||!ship?.transport||!ship.hp||ship.owner!==units[0].owner)return 'target'
  const aboard=cargoSlots(game,ship.passengers),boarding=cargoSlots(game,units)
  if(ship.order||!(hasRefits(game.transport)?kernel.ferry_room(game.players[ship.owner].ferryLevel??0,aboard,boarding):
    kernel.transport_room(game.transport,aboard,boarding)))return 'hold'
  if(!units.every(unit=>unit.hp&&near(game.settings,ship,unit)))return 'beach'
  return embark(game,units,ship)
}

function embark(game,units,ship){
  // Preserve identity, health, cooldown and any resources already carried.
  for(const unit of units){
    unit.order=null
    delete unit.cover
    delete unit.shot
    ship.passengers.push(unit)
  }
  game.entities=game.entities.filter(e=>!units.includes(e))
  return null
}

export function disembark(game,ships,point){
  const [ship]=ships
  if(isTower(ship)){
    if(game.siege!==5||ships.length!==1||!ship.hp||!ship.passengers.length||ship.order)return 'hold'
    const places=towerPlaces(game,ship,point)
    if(!places)return 'towerReach'
    ship.facing=Math.atan2(point.x-ship.x,point.z-ship.z)
    return release(game,ship,places)
  }
  if(!game.transport||ships.length!==1||!ship.transport||!kernel.transport_can_land(ship.passengers.length,!!ship.order))return 'hold'
  if(!Number.isFinite(point.x)||!Number.isFinite(point.z))return 'beach'
  const places=landingPlaces(game,ship,point)
  if(!places)return 'beach'
  return release(game,ship,places)
}

function release(game,ship,places){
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
  if(!sail(ship,order.approach,0,game))return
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
  for(const p of game.players??[]){
    if(p.ferryLevel!==undefined&&(!hasRefits(game.transport)||!Number.isInteger(p.ferryLevel)||p.ferryLevel<1||
      p.ferryLevel>=kernel.ferry_count()||!kernel.ferry_upgrade(p.epoch,game.settings.profile==='AoC',p.ferryLevel-1)))return false
  }
  const upgrades=new Set()
  const ids=new Set((game.entities??[]).map(e=>e.id))
  for(const ship of game.entities??[]){
    // The per-ship field exists only in filtered views, never in saves.
    if(ship.ferryLevel!==undefined)return false
    for(const job of ship.queue??[]){
      if(job.kind==='transport'&&hasRefits(game.transport)){
        if(ship.type!=='dock'||ship.buildLeft||ship.planned||!game.players[ship.owner]||job.unit!==undefined)return false
        const quote=ferryStats(game,ship.owner)
        if(job.total!==quote.ticks||!Number.isInteger(job.left)||job.left<1||job.left>job.total||
          job.paid?.wood!==quote.wood||Object.keys(job.paid).length!==1)return false
      }
      if(job.kind!=='ferryRefit')continue
      if(ship.type!=='dock'||ship.buildLeft||!game.players[ship.owner]||upgrades.has(ship.owner))return false
      const next=ferryUpgrade(game,ship.owner)
      if(!next||job.total!==next.ticks||job.paid?.wood!==next.wood||Object.keys(job.paid).length!==1||
         !Number.isInteger(job.left)||job.left<1||job.left>job.total)return false
      upgrades.add(ship.owner)
    }
    if(!game.transport&&ship.queue?.some(job=>job.kind==='transport'))return false
    if(ship.order?.type==='land'&&!ship.transport)return false
    const tower=isTower(ship)
    if(tower){
      if(game.siege!==5||ship.transport!==undefined||!Array.isArray(ship.passengers)||
        ship.passengers.length>towerCapacity(ship)||ship.passengers.some(u=>!towerPassenger(game,u)))return false
    }else{
      if(ship.transport===undefined&&ship.passengers===undefined)continue
      if(!game.transport||!game.fishing||ship.type!=='boat'||ship.transport!==true||
         !game.players[ship.owner]||!boatPoint(game.settings,ship.x,ship.z)||
         !Array.isArray(ship.passengers)||ship.passengers.length>ferryStats(game,ship.owner).slots||
         ship.load||ship.order&&ship.order.type!=='move'&&
         (ship.order.type!=='land'||!validLanding(game,ship)))return false
      if(hasRefits(game.transport)&&(ship.maxHp!==ferryStats(game,ship.owner).hp||!(ship.hp>0&&ship.hp<=ship.maxHp)))return false
    }
    for(const unit of ship.passengers){
      if(!unit||unit.ferryLevel!==undefined||unit.owner!==ship.owner||unit.order!==null||unit.transport||
         (isTower(unit)?!Array.isArray(unit.passengers)||unit.passengers.length!==0:unit.passengers!==undefined)||
         !Number.isSafeInteger(unit.id)||unit.id<=0||unit.id>=game.nextId||ids.has(unit.id)||
         !(unit.hp>0&&unit.hp<=unit.maxHp)||!['soldier','villager'].includes(unit.type)||
         unit.type==='soldier'&&!catalogue(game.settings.profile).byId.has(unit.unit))return false
      ids.add(unit.id)
    }
    if(!tower&&cargoSlots(game,ship.passengers)>ferryStats(game,ship.owner).slots)return false
  }
  return true
}
