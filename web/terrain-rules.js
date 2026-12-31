import {kernel} from './kernel.js'

// Old river saves omit mapType. The original 100 m plains keep their own ABI.
export const isGenerated=s=>s?.mapType==='generated'
export const hasRiver=s=>!isGenerated(s)&&s?.mapType!=='plains'
export const hasWater=s=>hasRiver(s)||isGenerated(s)&&![2,3].includes(s.terrainKind)

// WASM holds the active terrain. Synchronous calls reselect it whenever the
// server switches rooms. Never cache pointers into growable WASM memory.
let current
export function worldSize(s){
  if(!isGenerated(s))return 100
  const {terrainKind:k,mapSize:m,mapPlayers:p,seed,terrainVersion:revision=kernel.terrain_version()}=s
  if(!current||current.k!==k||current.m!==m||current.p!==p||current.seed!==seed||current.revision!==revision){
    const width=kernel.terrain_open_revision(k,m,p,seed,revision)
    if(!width){current=null;throw new RangeError('terrain')}
    current={k,m,p,seed,revision,width}
  }
  return current.width
}
export const terrainSegments=width=>Math.min(512,Math.ceil(width/.55/2)*2)
export function terrainHeight(s,x,z){
  const half=worldSize(s)/2
  return kernel.terrain_height(Math.max(-half,Math.min(half,x)),Math.max(-half,Math.min(half,z)))
}
export function landPoint(s,x,z,radius=0){
  if(!isGenerated(s))return Math.max(Math.abs(x),Math.abs(z))<=50&&(!hasRiver(s)||Math.abs(z)>=4||Math.abs(x)<5)
  worldSize(s)
  return !!kernel.terrain_surface(x,z,radius,false)
}
export function boatPoint(s,x,z){
  if(!isGenerated(s))return hasRiver(s)&&!!kernel.boat_water(x,z)
  worldSize(s)
  return !!kernel.terrain_surface(x,z,.4,true)
}
// Upload only owned structures. An order refusal or a detour must not disclose
// enemy construction in the fog. The preview also includes the proposed dock.
export function supplyPiers(entities,owner,preview,ferry=false,hunter=false){
  const sites=entities.filter(e=>e.owner===owner&&e.hp&&(e.type==='dock'||e.type==='navalYard'))
  if(preview&&!sites.includes(preview))sites.push(preview)
  const ptr=kernel.terrain_piers(sites.length)
  const rows=new Float64Array(kernel.memory.buffer,ptr,sites.length*2)
  for(const [i,site] of sites.entries()){
    rows[2*i]=site.x
    rows[2*i+1]=site.z
  }
  kernel.terrain_prepare_piers(ferry,hunter)
}

export function ferryBlock(game,site,armed=false){
  const hunter=site.type==='navalYard'?(game.submarines===4?2:1):0
  if(hunter?!(game.submarines>=3):armed?game.navy!==3:game.transport!==6)return
  worldSize(game.settings)
  supplyPiers(game.entities,site.owner,site,true,hunter)
  if(!kernel.terrain_ferry_berth(site.x,site.z,hunter))return hunter?'hunterBerth':armed?'warshipBerth':'ferryBerth'
}

// Preview and server use the same unrounded site and the same set of friendly piers.
export function oceanBerth(game,owner,point){
  const site={type:'navalYard',x:point.x,z:point.z,owner}
  if(ferryBlock(game,site,true))return null
  const [x,z]=new Float64Array(kernel.memory.buffer,kernel.terrain_exit(),2)
  return {x,z}
}

export function lacksMotorBerth(game,site,owner=site.owner){
  if(!(game.fishing>=4)||!isGenerated(game.settings))return false
  worldSize(game.settings)
  if(game.fishing>=5)supplyPiers(game.entities,owner,site)
  return !kernel.terrain_motor_berth(site.x,site.z,game.fishing>=5)
}

export function motorOrderBlock(game,owner,site,upgrade){
  if(!(game.fishing>=4))return
  const level=game.players[owner].boatLevel??0
  if(level<2)return
  const queued=(dock,kind)=>dock.owner===owner&&dock.type==='dock'&&dock.queue?.some(job=>job.kind===kind)
  if(upgrade){
    // Boats ahead of this refit at this dock always finish before it.
    if(level===2&&game.entities.some(d=>d.id!==site.id&&queued(d,'boat')&&lacksMotorBerth(game,d)))return 'berthQueue'
  }else if((level>=3||game.entities.some(d=>queued(d,'refit')))&&lacksMotorBerth(game,site))return 'berth'
}

export function landSegment(s,a,b){
  worldSize(s)
  return !!kernel.terrain_segment(a.x,a.z,b.x,b.z,false)
}
export function terrainSite(s,x,z,radius){
  worldSize(s)
  return !!kernel.terrain_site(x,z,radius)
}
export function landing(s,x,z){
  worldSize(s)
  const ptr=kernel.terrain_landing(x,z)
  if(!ptr)return null
  const [a,b]=new Float64Array(kernel.memory.buffer,ptr,2)
  return {x:a,z:b}
}
export function terrainPath(s,a,b,water=false,blocks=[],followers=[],completed){
  worldSize(s)
  const ptr=kernel.terrain_blocks(blocks.length)
  const data=new Float64Array(kernel.memory.buffer,ptr,3*blocks.length)
  for(const [i,block] of blocks.entries())data.set(block,3*i)
  const count=completed===undefined?kernel.terrain_path(a.x,a.z,b.x,b.z,water):
    kernel.terrain_march(a.x,a.z,b.x,b.z,completed)
  return readTerrainPath(count,followers)
}

// Consume the Rust path and its obstacle buffer before the next search.
export function readTerrainPath(count,followers=[]){
  if(count===-2)return undefined
  if(count<0)return null
  const path=new Float64Array(kernel.memory.buffer,kernel.terrain_waypoints(),2*count)
  const points=Array.from({length:count},(_,i)=>({x:path[i*2],z:path[i*2+1]}))
  // Join against the same Rust PATH and BLOCKS before another routing call.
  // Each follower consumes its own stack. Waypoint coordinates are immutable.
  for(const unit of followers){
    const goal=unit.order
    if(goal?.type!=='move'||goal.path)continue
    const n=kernel.terrain_join(unit.x,unit.z,goal.x,goal.z)
    if(!n)continue
    const [x,z]=new Float64Array(kernel.memory.buffer,kernel.terrain_exit(),2)
    delete goal.routeSlices
    goal.path=points.slice(0,n)
    if(x!==points[0].x||z!==points[0].z)goal.path.unshift({x,z})
  }
  return points
}
