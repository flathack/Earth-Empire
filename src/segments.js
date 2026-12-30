import {isGenerated,worldSize,readTerrainPath} from '../web/terrain-rules.js'
import {kernel} from '../web/kernel.js'
import {footprint} from '../web/construction.js'

// One WASM scratch buffer shared by rooms, players and temporary detours.
// Keep only a token globally so a finished game can be collected.
let active
// Values of navigation::march::Choice.
export const DIRECT=0,FOLLOW=1,WAIT=2,SEARCH=3
export function segmentSet(buildings){
  const token={},indices=new Map(),rows=new Float64Array(3*buildings.length)
  buildings.forEach((site,i)=>{
    indices.set(site,i)
    rows[3*i]=site.x
    rows[3*i+1]=site.z
    rows[3*i+2]=footprint(site)
  })
  function activate(){
    if(active===token)return
    const ptr=kernel.navigation_buffer(buildings.length)
    new Float64Array(kernel.memory.buffer,ptr,rows.length).set(rows)
    active=token
  }
  return {
    matches(sites){
      return sites.length===buildings.length&&sites.every((site,i)=>
        site===buildings[i]&&site.x===rows[3*i]&&site.z===rows[3*i+1]&&footprint(site)===rows[3*i+2])
    },
    approach(unit,requested,reach,river){
      activate()
      const index=requested===unit.order?kernel.navigation_slot(requested.x,requested.z):-1
      const site=index<0?requested:buildings[index]
      const ptr=kernel.navigation_target(unit.x,unit.z,requested.x,requested.z,reach,index,
        river&&site.type==='dock')
      if(!ptr)return null
      const [x,z,radius]=new Float64Array(kernel.memory.buffer,ptr,3)
      // Preserve object identity for the route's destination exemption.
      const target=z===site.z?site:{x,z,dock:site}
      return {target,reach:radius}
    },
    choice(nav,unit,target,next,budget,permitted){
      const generated=isGenerated(nav.settings)
      if(generated)worldSize(nav.settings)
      activate()
      return kernel.navigation_choice(unit.x,unit.z,target.x,target.z,
        indices.get(target)??-1,indices.get(target.dock)??-1,
        !!next,next?.x??0,next?.z??0,indices.get(next)??-1,indices.get(next?.dock)??-1,
        nav.river,generated,budget,unit.order.blocked>=3,permitted)
    },
    landPath(settings,start,end,permit){
      worldSize(settings)
      activate()
      const count=kernel.navigation_land_path(start.x,start.z,end.x,end.z,
        indices.get(end)??-1,indices.get(end.dock)??-1,permit?.completed??-1)
      return readTerrainPath(count,permit?.followers)
    },
    route(start,end,river,local=false){
      activate()
      const length=kernel.route_path(start.x,start.z,end.x,end.z,river,
        indices.get(end)??-1,indices.get(end.dock)??-1,local)
      if(length<0)return null
      const ptr=kernel.route_points()
      const path=new Float64Array(kernel.memory.buffer,ptr,length*2)
      return Array.from({length},(_,i)=>({x:path[2*i],z:path[2*i+1]}))
    },
    clear(a,b,river){
      activate()
      return !!kernel.navigation_clear(a.x,a.z,b.x,b.z,river,indices.get(b)??-1,indices.get(b.dock)??-1)
    }
  }
}

export function advance(unit,dest,reach,speed,waypoint){
  const ptr=kernel.navigation_step(unit.x,unit.z,dest.x,dest.z,reach,speed,waypoint)
  const [x,z,pop]=new Float64Array(kernel.memory.buffer,ptr,3)
  unit.x=x
  unit.z=z
  if(pop)unit.order.path.pop()
}

// Numeric kinds shared with navigation/barriers.rs. Keep the actual objects
// so destination and dock exemptions use identity even at equal coordinates.
const kinds=new Map(['villager','soldier','priest','prophet','boat','farm','gate'].map((type,i)=>[type,i+1]))
export function landObstacles({entities,teams,stances,diplomacy,forts},viewer){
  const packed=teams?.reduce((word,team,i)=>word|(team<<(4*i)),0)??0x76543210
  const row=i=>stances?.[i]??0
  const word=i=>row(i)|(row(i+1)<<8)|(row(i+2)<<16)|(row(i+3)<<24)
  const allies=kernel.navigation_allies(viewer,diplomacy===1,packed,word(0),word(4))
  return entities.filter(e=>kernel.navigation_blocks(viewer,allies,forts,e.owner??-1,
    !!e.hp,!!e.planned,kinds.get(e.type)??0,e.buildLeft))
}
