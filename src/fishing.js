import {kernel} from '../web/kernel.js'

// The bridge separates the two navigable reaches. A boat can never round it
// via a land waypoint. Stock and movement arithmetic are shared with WASM.
const sameReach=(a,b)=>a.x*b.x>0
const water=({x,z})=>Number.isFinite(x)&&Number.isFinite(z)&&kernel.boat_water(x,z)
const exit=dock=>({x:dock.x,z:kernel.dock_exit(dock.z)})

export function refit(boat,level){
  const hp=kernel.boat_hp(level)
  boat.hp=Math.max(1,Math.round(boat.hp*hp/boat.maxHp))
  boat.maxHp=hp
  boat.level=level
}

export function launch(game,dock){
  const spot=exit(dock)
  if(!water(spot)||game.entities.some(e=>e.hp&&e.type==='boat'&&Math.hypot(e.x-spot.x,e.z-spot.z)<1))return null
  return spot
}

export function marineCommand(boats,cmd,target){
  const {type,x,z}=cmd
  if(!boats.every(e=>e.type==='boat'))return 'unit'
  if(type==='unload'){
    if(target?.type!=='dock'||target.buildLeft||!target.hp||target.owner!==boats[0].owner)return 'target'
    if(!boats.every(e=>sameReach(e,target)))return 'water'
  }else if(type==='gather'){
    if(target?.type!=='fish'||!target.hp)return 'target'
    if(!boats.every(e=>sameReach(e,target)))return 'water'
  }else if(type==='move'){
    if(!water(cmd)||!boats.every(e=>sameReach(e,cmd)))return 'water'
  }else if(type!=='stop')return 'unit'
  for(const boat of boats){
    if(type==='unload')boat.order={type,target:target.id,returning:true}
    if(type==='stop')boat.order=null
    if(type==='move')boat.order={type,x,z}
    if(type==='gather')boat.order={type,target:target.id,returning:boat.load>=kernel.boat_capacity()}
  }
  return null
}

function sail(boat,to,reach){
  const ptr=kernel.boat_step(boat.x,boat.z,to.x,to.z,reach,boat.level??0)
  const [x,z,arrived]=new Float64Array(kernel.memory.buffer,ptr,3)
  if(x!==boat.x||z!==boat.z)boat.facing=Math.atan2(x-boat.x,z-boat.z)
  boat.x=x
  boat.z=z
  return arrived
}

function nearest(game,boat){
  let best,range=Infinity
  for(const dock of game.entities){
    if(dock.type!=='dock'||dock.owner!==boat.owner||!dock.hp||dock.buildLeft||!sameReach(boat,dock))continue
    const point=exit(dock)
    const d=(boat.x-point.x)**2+(boat.z-point.z)**2
    if(d<range){best=point;range=d}
  }
  return best
}

export function fish(game,boat,byId){
  const order=boat.order
  if(order.type==='move'){
    if(sail(boat,order,0))boat.order=null
    return
  }
  const destination=byId.get(order.target)
  const school=order.type==='gather'?destination:null
  if(!school?.hp&&!boat.load){boat.order=null;return}
  if(order.returning||!school?.hp){
    const landing=order.type==='unload'&&destination?.hp?exit(destination):nearest(game,boat)
    // Keep the hold and order intact until a replacement dock opens.
    if(!landing||!sail(boat,landing,.4))return
    game.players[boat.owner].food+=boat.load
    boat.load=0
    order.returning=false
    if(!school?.hp)boat.order=null
    return
  }
  if(!sail(boat,school,.8))return
  const ptr=kernel.boat_fish(order.effort??0,boat.load,school.hp)
  const [effort,load,stock,returning]=new Float64Array(kernel.memory.buffer,ptr,4)
  order.effort=effort
  order.returning=!!returning
  boat.load=load
  school.hp=stock
}
