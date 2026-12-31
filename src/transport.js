import {isTower,towerCapacity,towerPassenger,towerBlocks,towerPlaces} from '../web/tower-cargo.js'
import {automaticLanding,cargoSlots,ferryStats,ferryUpgrade,hasRefits} from '../web/cargo.js'
import {kernel} from '../web/kernel.js'
import {near,landingPlaces,transferOrigin} from '../web/landing.js'
import {sail} from './fishing.js'
import {boatPoint,hasRiver,isGenerated,terrainPath,worldSize} from '../web/terrain-rules.js'
import {supplyPiers} from '../web/shore-sites.js'
import {catalogue} from '../web/army.js'
export {near}

// Matches transport::passengers::Refusal. Zero commits the complete transfer.
const refusal=[null,'afflicted','target','hold','unit','towerReach','beach','invalid']
const towerObject=ship=>isTower(ship)?ship.unit==='siege-tower'?103:308:0
const revision=(game,ship,tower)=>tower?game.siege:ship?.transport?game.transport:0

export function board(game,units,ship){
  const tower=towerObject(ship),s=game.settings
  const aboard=ship?.passengers??[]
  const {byId}=catalogue(s.profile)
  const object=u=>u.type==='soldier'?byId.get(u.unit)?.object??0:32
  worldSize(s)
  const blocks=tower?towerBlocks(game,ship):0
  // Existing cargo precedes the requested group. Only the object ID matters
  // for occupied slots. Never transfer entities before the full group passes.
  const n=aboard.length+units.length
  const ptr=kernel.passenger_rows(n)
  const rows=new Float64Array(kernel.memory.buffer,ptr,4*n)
  for(const [i,u] of aboard.entries())rows[4*i+2]=object(u)
  for(const [i,u] of units.entries()){
    const flags=(u.hp?1:0)|(u.affliction?2:0)|(isTower(u)&&u.passengers.length?4:0)|
      (tower&&towerPassenger(game,u)?8:0)
    rows.set([u.x,u.z,object(u),flags],4*(aboard.length+i))
  }
  const origin=transferOrigin(game,ship)
  const code=kernel.passenger_board(tower,revision(game,ship,tower),game.players[ship?.owner]?.ferryLevel??0,
    !!ship?.hp,!!ship?.order,ship?.owner===units[0]?.owner,origin?.x,origin?.z,aboard.length,isGenerated(s),hasRiver(s),blocks)
  if(code)return refusal[code]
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
  const tower=towerObject(ship)
  const code=kernel.passenger_unload(tower,revision(game,ship,tower),!!ship.hp,!!ship.order,ships.length,ship.passengers?.length)
  if(code)return refusal[code]
  if(!Number.isFinite(point.x)||!Number.isFinite(point.z))return tower?'towerReach':'beach'
  const places=tower?towerPlaces(game,ship,point):landingPlaces(game,ship,point)
  if(!places)return tower?'towerReach':'beach'
  if(tower)ship.facing=Math.atan2(point.x-ship.x,point.z-ship.z)
  ship.passengers.forEach((unit,i)=>game.entities.push(Object.assign(unit,places[i])))
  ship.passengers=[]
  return null
}

// Transport revision 2 adds an explicit shore destination. Revision 1
// disembark orders (also used by the expedition AI) remain immediate.
export function orderLanding(game,ships,{x,z}){
  const [ship]=ships,s=game.settings
  worldSize(s)
  if(game.transport===6&&ship?.transport&&near(s,transferOrigin(game,ship),{x,z}))return disembark(game,ships,{x,z})
  if(game.transport===6)supplyPiers(game,ship.owner,null,true)
  const code=kernel.passenger_land(Number.isInteger(game.transport)?game.transport:0,
    !!ship?.transport&&!!ship.hp,!!ship?.order,ships.length,ship?.passengers?.length??0,
    ship?.x,ship?.z,Number.isFinite(x)?x:NaN,Number.isFinite(z)?z:NaN,isGenerated(s),hasRiver(s))
  if(code>0)return refusal[code]
  if(code===0)return disembark(game,ships,{x,z})
  const [u,v]=new Float64Array(kernel.memory.buffer,kernel.passenger_stop(),2)
  ship.order={type:'land',x,z,approach:{x:u,z:v}}
  return null
}

export function approachShore(game,ship){
  const order=ship.order
  if(!sail(ship,order.approach,0,game))return
  ship.order=null
  disembark(game,[ship],order)
}

function validRetry(game,order){
  return order.retryAt===undefined||game.shoreSites>=5&&
    (order.type==='land'||order.type==='attack')&&Number.isSafeInteger(order.retryAt)&&
    order.retryAt>game.tick&&order.retryAt<=kernel.naval_retry_at(game.tick)
}

function validLanding(game,ship){
  if(!validRetry(game,ship.order))return false
  const s=game.settings,{approach:to,x,z,portX,portZ,path}=ship.order
  if(!automaticLanding(game.transport)||!ship.transport||!ship.passengers?.length||
    !Number.isFinite(x)||!Number.isFinite(z)||!Number.isFinite(to?.x)||!Number.isFinite(to?.z)||
    !boatPoint(s,to.x,to.z)||!near(s,to,{x,z}))return false
  if(!isGenerated(s))return ship.x*to.x>0&&path===undefined&&portX===undefined&&portZ===undefined
  return validCourse(game,ship,to)
}

// Dynamic piers may have changed since the last tick. Navigation checks those
// again before advancing. The static terrain and the stored endpoint must agree.
export function validNavalCourse(game,ship){
  if(!ship.order)return true
  if(!validRetry(game,ship.order))return false
  const {portX,portZ,path,type}=ship.order
  if(type==='attack'&&path===undefined)return portX===undefined&&portZ===undefined
  return validCourse(game,ship,type==='move'?ship.order:{x:portX,z:portZ},true)
}

function validCourse(game,ship,to,wide=game.transport===6){
  const {portX,portZ,path}=ship.order
  const s=game.settings
  if(!Number.isFinite(to.x)||!Number.isFinite(to.z)||!boatPoint(s,to.x,to.z))return false
  if(path===undefined){
    if(portX!==undefined||portZ!==undefined)return false
    if(!wide)return terrainPath(s,ship,to,true)!==null
    if(ship.order.type!=='land')return false
    supplyPiers({entities:[]},ship.owner,null,true)
    return kernel.terrain_ferry_path(ship.x,ship.z,to.x,to.z)>=0
  }
  if(portX!==to.x||portZ!==to.z||!Array.isArray(path))return false
  let from=ship
  for(let i=path.length-1;i>=-1;i--){
    const dest=i<0?to:path[i]
    if(!Number.isFinite(dest?.x)||!Number.isFinite(dest?.z)||
      !(wide?kernel.terrain_ferry_leg(from.x,from.z,dest.x,dest.z,ship.ocean?2:ship.hunter):kernel.terrain_segment(from.x,from.z,dest.x,dest.z,true)))return false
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
      if(game.transport===6&&ship.order?.type==='move'&&!validCourse(game,ship,ship.order))return false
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
