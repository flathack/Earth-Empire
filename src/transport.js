import {kernel} from '../web/kernel.js'
import {footprint} from '../web/construction.js'
import {boatPoint,hasRiver,landPoint} from '../web/terrain-rules.js'
import {catalogue} from '../web/army.js'

function near(settings,ship,point){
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

export function validHolds(game){
  const ids=new Set((game.entities??[]).map(e=>e.id))
  for(const ship of game.entities??[]){
    if(!game.transport&&ship.queue?.some(job=>job.kind==='transport'))return false
    if(ship.transport===undefined&&ship.passengers===undefined)continue
    if(!game.transport||!game.fishing||ship.type!=='boat'||ship.transport!==true||
       !game.players[ship.owner]||!boatPoint(game.settings,ship.x,ship.z)||
       !Array.isArray(ship.passengers)||ship.passengers.length>kernel.transport_capacity()||
       ship.load||ship.order&&ship.order.type!=='move')return false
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
