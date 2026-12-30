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
  return {
    matches(sites){
      return sites.length===buildings.length&&sites.every((site,i)=>
        site===buildings[i]&&site.x===rows[3*i]&&site.z===rows[3*i+1]&&footprint(site)===rows[3*i+2])
    },
    clear(a,b,river){
      if(active!==token){
        const ptr=kernel.navigation_buffer(buildings.length)
        new Float64Array(kernel.memory.buffer,ptr,rows.length).set(rows)
        active=token
      }
      return !!kernel.navigation_clear(a.x,a.z,b.x,b.z,river,indices.get(b)??-1,indices.get(b.dock)??-1)
    }
  }
}
