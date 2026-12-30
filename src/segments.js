import {kernel} from '../web/kernel.js'
import {footprint} from '../web/construction.js'

// One WASM scratch buffer shared by rooms, players and temporary detours.
// Keep only a token globally so a finished game can be collected.
let active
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
