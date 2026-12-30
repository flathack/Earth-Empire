import {kernel} from './kernel.js'
import {footprint} from './construction.js'
import {hasRiver,isGenerated,landPoint,worldSize} from './terrain-rules.js'

export function near(settings,ship,point){
  return kernel.shore_transfer(ship.x,ship.z,point.x,point.z,hasRiver(settings))&&
    landPoint(settings,point.x,point.z,.35)
}

// Choose a stop using only terrain. No unit may prevent a long-distance
// approach to a beach that could clear before the ship reaches it.
export function shoreStop(settings,ship,{x,z}){
  worldSize(settings)
  const ptr=kernel.transport_approach(ship.x,ship.z,x,z,isGenerated(settings))
  const [u,v]=new Float64Array(kernel.memory.buffer,ptr,2)
  return Number.isFinite(u)&&Number.isFinite(v)?{x:u,z:v}:null
}

// Local prediction uses the player's filtered snapshot. The server calls
// the same planner with current authoritative obstacles only on arrival.
export function landingPlaces(game,ship,{x,z},stop=ship){
  const n=ship.passengers.length,s=game.settings
  worldSize(s)
  const ptr=kernel.terrain_blocks(game.entities.length)
  const blocks=new Float64Array(kernel.memory.buffer,ptr,3*game.entities.length)
  let i=0
  for(const e of game.entities){
    if(!e.hp||e.planned&&e.owner!==ship.owner)continue
    const p=e.id===ship.id?stop:e
    blocks[i++]=p.x
    blocks[i++]=p.z
    blocks[i++]=footprint(e)
  }
  const out=kernel.transport_landing(stop.x,stop.z,x,z,n,hasRiver(s),isGenerated(s),i/3)
  if(!out)return null
  const rows=new Float64Array(kernel.memory.buffer,out,n*2)
  return Array.from({length:n},(_,j)=>({x:rows[2*j],z:rows[2*j+1]}))
}
