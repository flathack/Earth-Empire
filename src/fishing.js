import {shipContact} from './ship-contact.js'
import {worldSize,boatPoint,isGenerated,landing,terrainPath,readTerrainPath} from '../web/terrain-rules.js'
import {supplyPiers} from '../web/shore-sites.js'
import {lowWord,thirdWord} from '../web/civilizations.js'
import {kernel} from '../web/kernel.js'

// The bridge separates the two navigable reaches. A boat can never round it
// via a land waypoint. Stock and movement arithmetic are shared with WASM.
export const sameReach=(a,b,s)=>isGenerated(s)?!!b&&terrainPath(s,a,b,true)!==null:a.x*b.x>0
const water=({x,z},s)=>Number.isFinite(x)&&Number.isFinite(z)&&boatPoint(s,x,z)
const exit=(dock,s)=>isGenerated(s)?landing(s,dock.x,dock.z):({x:dock.x,z:kernel.dock_exit(dock.z)})

const protectedHull=(boat,revision)=>!boat.transport&&!boat.warRaft&&!boat.hunter&&kernel.fishing_lane(revision,boat.level??0)

export function marineCommand(boats,cmd,target,s,game={entities:[]}){
  const {fishing:revision=1,transport,navy,submarines}=game
  const {type,x,z}=cmd
  if(!boats.every(e=>e.type==='boat'))return 'unit'
  if(type==='unload'){
    if(target?.type!=='dock'||target.buildLeft||!target.hp||target.owner!==boats[0].owner)return 'target'
  }else if(type==='gather'){
    if(target?.type!=='fish'||!target.hp)return 'target'
  }else if(type==='move'){
    if(!water(cmd,s))return 'water'
  }else if(type!=='stop')return 'unit'

  // Validate the entire selection before replacing any existing orders.
  // Read each stack immediately, as the next route reuses the WASM buffer.
  const orders=[]
  for(const boat of boats){
    if(type==='stop'){orders.push(null);continue}
    const moving=type==='move',unload=type==='unload'
    const order=moving?{type,x,z}:{type,target:target.id,returning:unload||boat.load>=kernel.boat_capacity()}
    if(boat.transport&&transport===6||boat.warRaft&&navy===3||boat.hunter&&submarines>=3){
      if(!moving)return 'unit'
      worldSize(s)
      supplyPiers(game,boat.owner,null,true,boat.ocean?2:boat.hunter)
      const path=readTerrainPath(kernel.terrain_ferry_path(boat.x,boat.z,x,z,boat.ocean?2:boat.hunter))
      if(!path)return 'water'
      Object.assign(order,{portX:x,portZ:z,path})
    }else if(revision>=(moving?2:3)&&isGenerated(s)&&protectedHull(boat,revision)){
      worldSize(s)
      if(revision>=5)supplyPiers(game,boat.owner)
      const path=readTerrainPath(moving?kernel.terrain_motor_path(boat.x,boat.z,x,z,revision>=5):
        kernel.terrain_motor_service(boat.x,boat.z,target.x,target.z,unload,revision>=5))
      if(!path)return 'water'
      const [portX,portZ]=moving?[x,z]:new Float64Array(kernel.memory.buffer,kernel.terrain_exit(),2)
      Object.assign(order,{portX,portZ,path})
    }else if(!sameReach(boat,moving?cmd:unload?exit(target,s):target,s))return 'water'
    orders.push(order)
  }
  for(const [i,boat] of boats.entries())boat.order=orders[i]
  return null
}

const turnRadius=(game,ship)=>kernel.launch_reserve(game.shoreSites,true,false,!!(ship.transport||ship.warRaft),!!ship.hunter,!!ship.ocean)

// Inspect nearby visible traffic after the kernel proposes this tick's step.
// Only ordinary route points survive a save. Other captains remain free to move.
function passing(game,boat,x,z){
  const contact=shipContact(game,boat.owner)
  const ships=game.entities.filter(e=>e.type==='boat'&&e!==boat&&e.hp&&
    Math.abs(e.x-boat.x)<=48&&Math.abs(e.z-boat.z)<=48&&contact(e)&&
    !(boat.order.type==='attack'&&boat.order.target===e.id))
  if(!ships.length)return false
  const {path,portX,portZ}=boat.order
  const count=Math.min(16,path.length+1)
  const fleet=kernel.passing_ships(ships.length)
  const route=kernel.passing_course(count)
  const rows=new Float64Array(kernel.memory.buffer,fleet,ships.length*3)
  let n=0
  for(const ship of ships){
    rows[n++]=ship.x
    rows[n++]=ship.z
    rows[n++]=turnRadius(game,ship)
  }
  const points=new Float64Array(kernel.memory.buffer,route,count*2)
  for(let i=0;i<count;i++){
    const p=path.at(-1-i)
    points[2*i]=p?.x??portX
    points[2*i+1]=p?.z??portZ
  }
  // Reserve the departure lane before the returning ferry reaches the ramp.
  const fishing=boat.order.type==='gather'||boat.order.type==='unload'
  const berth=ships.findIndex(e=>{
    // Only the owner knows another ship's intended departure course.
    if(e.owner!==boat.owner&&fishing)return false
    const reserve=fishing&&protectedHull(e,game.fishing)?kernel.fishing_reserved:
      game.shoreSites>=4&&boat.transport&&e.transport?kernel.ferry_reserved:null
    return reserve&&reserve(Math.hypot(e.x-portX,e.z-portZ),Math.hypot(e.x-boat.x,e.z-boat.z))
  })
  const leaving=ships[berth]
  const target=leaving?.owner!==boat.owner?leaving:leaving?.order?.type==='move'?leaving.order:
    fishing&&leaving?.order?.path?{x:leaving.order.portX,z:leaving.order.portZ}:leaving
  const skip=kernel.passing_step(boat.x,boat.z,x,z,!!(boat.transport||boat.warRaft||boat.hunter),
    boat.ocean?2:boat.hunter,berth,target?.x,target?.z,game.shoreSites>=7&&!!boat.transport&&count<16)
  if(skip>=0){
    path.length-=skip
    path.push({x:points[0],z:points[1]})
  }
  return skip!==-2
}

// Only own orders can distinguish moving vessels from moored ones.
// Reserve foreign contacts at their public position, never their target.
// The pursued vessel itself uses weapon range instead of turning clearance.
function reserveShips(game,boat,wide){
  const contact=shipContact(game,boat.owner)
  let count=0
  for(const ship of game.entities){
    if(ship===boat||ship.type!=='boat'||!ship.hp||!contact(ship))continue
    if(boat.order.type==='attack'&&boat.order.target===ship.id)continue
    if(ship.owner===boat.owner&&ship.order&&!(wide&&ship.order.type==='attack'&&ship.cooldown))continue
    kernel.terrain_moored(ship.x,ship.z,turnRadius(game,ship),wide,boat.ocean?2:boat.hunter)
    count++
  }
  return count
}

function blockedCourse(game,boat,occupied){
  if(occupied)boat.order.retryAt=kernel.naval_retry_at(game.tick)
  else boat.order=null
  return false
}

export function sail(boat,to,reach,game){
  const s=game.settings
  const coastal=isGenerated(s)
  if(coastal)worldSize(s)
  const order=boat.order
  let next=order?.path?.at(-1)
  const ferry=game.transport>=5&&boat.transport===true
  const armed=boat.warRaft&&game.navy===3||boat.hunter&&game.submarines>=3
  const tactical=game.shoreSites>=5&&(order?.type==='attack'||order?.type==='land')
  if(tactical&&order.retryAt!==undefined){
    if(game.tick<order.retryAt)return false
    delete order.retryAt
  }
  if(armed&&reach>0){
    supplyPiers(game,boat.owner,null,true,boat.ocean?2:boat.hunter)
    const occupied=tactical&&reserveShips(game,boat,true)
    const stop=next??{x:order.portX,z:order.portZ}
    if(!order.path||Math.hypot(order.portX-to.x,order.portZ-to.z)>reach||
        !kernel.motor_leg_clear(boat.x,boat.z,stop.x,stop.z)){
      const path=readTerrainPath(kernel.terrain_firing_path(boat.x,boat.z,to.x,to.z,reach,boat.ocean?2:boat.hunter))
      if(!path)return blockedCourse(game,boat,occupied)
      const [portX,portZ]=new Float64Array(kernel.memory.buffer,kernel.terrain_exit(),2)
      Object.assign(order,{portX,portZ,path})
      next=path.at(-1)
    }
    // Combat checks the actual distance to the live target every tick.
    to={x:order.portX,z:order.portZ}
    reach=0
  }else if(ferry&&game.transport===6||armed){
    supplyPiers(game,boat.owner,null,true,boat.ocean?2:boat.hunter)
    const occupied=tactical&&reserveShips(game,boat,true)
    const stop=next??to
    if(!order.path||order.portX!==to.x||order.portZ!==to.z||
        !kernel.motor_leg_clear(boat.x,boat.z,stop.x,stop.z)){
      const redirect=occupied&&!kernel.motor_leg_clear(to.x,to.z,to.x,to.z)
      const path=readTerrainPath(redirect?
        kernel.terrain_landing_path(boat.x,boat.z,order.x,order.z):
        kernel.terrain_ferry_path(boat.x,boat.z,to.x,to.z,boat.ocean?2:boat.hunter))
      if(!path)return blockedCourse(game,boat,occupied)
      if(redirect){
        const [x,z]=new Float64Array(kernel.memory.buffer,kernel.terrain_exit(),2)
        to=order.approach={x,z}
      }
      Object.assign(order,{portX:to.x,portZ:to.z,path})
      next=path.at(-1)
    }
  }
  const level=boat.warRaft?boat.frigateLevel??0:ferry?game.players[boat.owner].ferryLevel??0:boat.level??0
  const civilianMask=boat.transport||boat.warRaft?0:lowWord(game.players[boat.owner]?.civilization?.mask??0)
  const ptr=kernel.voyage_tick(boat.x,boat.z,to.x,to.z,reach,level,coastal,ferry,!!boat.warRaft,civilianMask,thirdWord(game.players[boat.owner]?.civilization?.mask),!!boat.hunter,
    order?.portX,order?.portZ,next?.x,next?.z)
  if(!ptr)return false
  const [x,z,arrived,count]=new Float64Array(kernel.memory.buffer,ptr,4)
  const manual=order?.type==='move'&&game.shoreSites>=3&&(game.shoreSites>=4||game.roles?.[boat.owner]!=='computer')
  if((manual||tactical)&&order.path&&
      (armed||ferry&&game.transport===6||game.fishing>=5&&protectedHull(boat,game.fishing))&&
      passing(game,boat,x,z))return false
  applyVoyage(boat,order,x,z,count,ptr+32)
  return arrived
}

function replaceRoute(order,count,pointsPtr){
  const points=new Float64Array(kernel.memory.buffer,pointsPtr,2+2*count)
  const path=Array.from({length:count},(_,i)=>({x:points[2*i+2],z:points[2*i+3]}))
  Object.assign(order,{portX:points[0],portZ:points[1],path})
}

function applyVoyage(boat,order,x,z,count,pointsPtr){
  // -1 keeps the route, -2 removes one point. Write a new route before effort for replay key order.
  if(count===-2)order.path.pop()
  if(count>=0)replaceRoute(order,count,pointsPtr)
  if(x!==boat.x||z!==boat.z)boat.facing=Math.atan2(x-boat.x,z-boat.z)
  boat.x=x
  boat.z=z
}

// Pass eligible docks in entity order. Rust chooses the nearest reachable
// landing and keeps the selected path. No scan while fishing or on a direct run.
function supplyDocks(game,boat,needed){
  const docks=needed?game.entities.filter(e=>e.type==='dock'&&e.owner===boat.owner&&e.hp&&!e.buildLeft):[]
  const ptr=kernel.fishing_docks(docks.length)
  if(!docks.length)return
  const xy=new Float64Array(kernel.memory.buffer,ptr,docks.length*2)
  for(const [i,dock] of docks.entries()){
    xy[2*i]=dock.x
    xy[2*i+1]=dock.z
  }
}

export function fish(game,boat,byId){
  const order=boat.order
  const guarded=game.fishing>=5&&protectedHull(boat,game.fishing)
  if(guarded){worldSize(game.settings);supplyPiers(game,boat.owner)}
  if(order.type==='move'){
    if(guarded){
      const next=order.path?.at(-1)??order
      if(!order.path||!kernel.motor_leg_clear(boat.x,boat.z,next.x,next.z)){
        worldSize(game.settings)
        const path=readTerrainPath(kernel.terrain_motor_path(boat.x,boat.z,order.x,order.z,true))
        if(!path){boat.order=null;return}
        Object.assign(order,{portX:order.x,portZ:order.z,path})
      }
    }
    if(sail(boat,order,0,game))boat.order=null
    return
  }
  const target=byId.get(order.target)
  const kind=!target?.hp?0:order.type==='gather'?1:2
  const player=game.players[boat.owner],mask=player.civilization?.mask
  const coastal=isGenerated(game.settings)
  if(coastal)worldSize(game.settings)
  // An idle boat will not leave the pier by itself. Pick a different
  // reachable berth for a loaded boat instead of waiting at that pier.
  if(game.fishing>=7&&guarded&&boat.load&&(kind!==1||order.returning)){
    reserveShips(game,boat,false)
  }
  supplyDocks(game,boat,kind!==2&&(order.returning||!kind&&boat.load))
  const next=order.path?.at(-1)
  const ptr=kernel.fishing_tick(coastal,boat.x,boat.z,boat.level??0,lowWord(mask),thirdWord(mask),
    boat.load,!!order.returning,order.effort??0,kind,target?.x,target?.z,target?.hp,
    order.portX,order.portZ,next?.x,next?.z,game.fishing??1)
  if(!ptr)throw Error('Missing fishing terrain')
  const [x,z,work,amount,load,stock,flag,count]=new Float64Array(kernel.memory.buffer,ptr,8)
  // Commit a newly planned route before checking traffic, but defer the
  // position and all catch/delivery effects until the movement is accepted.
  if(game.fishing>=7&&guarded&&(x!==boat.x||z!==boat.z)){
    if(count>=0)replaceRoute(order,count,ptr+64)
    if(order.path&&passing(game,boat,x,z))return
    applyVoyage(boat,order,x,z,count>=0?-1:count,ptr+64)
  }else applyVoyage(boat,order,x,z,count,ptr+64)
  if(work===1)boat.order=null
  if(work===2){
    order.effort=amount
    order.returning=!!flag
    boat.load=load
    target.hp=stock
  }
  if(work===3){
    player.food+=amount
    boat.load=0
    order.returning=false
    if(!flag)boat.order=null
  }
}
