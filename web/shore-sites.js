import {kernel} from './kernel.js'
import {worldSize,isGenerated} from './terrain-rules.js'
import {buildings,isShoreBuilding,footprint} from './construction.js'

// Upload only owned structures. An order refusal or a detour must not disclose
// enemy construction in the fog. The preview also includes the proposed dock.
export function supplyPiers(game,owner,preview,ferry=false,hunter=false){
  const sites=[],land=[]
  for(const e of game.entities){
    if(e.owner!==owner||!e.hp)continue
    if(isShoreBuilding(e.type))sites.push(e)
    else if(game.shoreSites===1&&(e.type==='town'||e.type==='capital'||Object.hasOwn(buildings,e.type)))land.push(e)
  }
  if(preview&&!sites.includes(preview))sites.push(preview)
  const ptr=kernel.terrain_piers(sites.length)
  const rows=new Float64Array(kernel.memory.buffer,ptr,sites.length*2)
  for(const [i,site] of sites.entries()){
    rows[2*i]=site.x
    rows[2*i+1]=site.z
  }
  if(land.length){
    const base=kernel.terrain_shore_sites(land.length)
    const data=new Float64Array(kernel.memory.buffer,base,land.length*5)
    let n=0
    for(const e of land){
      data[n++]=e.x
      data[n++]=e.z
      data[n++]=footprint(e)
      data[n++]=e.runway?.yaw??0
      data[n++]=e.type==='airfield'?game.aviation??0:0
    }
  }
  kernel.terrain_prepare_piers(ferry,hunter,land.length>0)
}

export function ferryBlock(game,site,armed=false){
  const hunter=site.type==='navalYard'?(game.submarines===4?2:1):0
  if(hunter?!(game.submarines>=3):armed?game.navy!==3:game.transport!==6)return
  worldSize(game.settings)
  supplyPiers(game,site.owner,site,true,hunter)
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
  if(game.fishing>=5)supplyPiers(game,owner,site)
  return !kernel.terrain_motor_berth(site.x,site.z,game.fishing>=5)
}

export function motorOrderBlock(game,owner,site,upgrade){
  if(!(game.fishing>=4))return
  const level=game.players[owner].boatLevel??0
  if(game.fishing>=6){
    if(!upgrade&&lacksMotorBerth(game,site))return 'fishingBerth'
    return
  }
  if(level<2)return
  const queued=(dock,kind)=>dock.owner===owner&&dock.type==='dock'&&dock.queue?.some(job=>job.kind===kind)
  if(upgrade){
    // Boats ahead of this refit at this dock always finish before it.
    if(level===2&&game.entities.some(d=>d.id!==site.id&&queued(d,'boat')&&lacksMotorBerth(game,d)))return 'berthQueue'
  }else if((level>=3||game.entities.some(d=>queued(d,'refit')))&&lacksMotorBerth(game,site))return 'berth'
}
