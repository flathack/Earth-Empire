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
    route(nodes,start,end,river,local=false){
      activate()
      const count=nodes.length+1,ptr=kernel.route_buffer(count)
      const points=new Float64Array(kernel.memory.buffer,ptr,count*2)
      points[0]=start.x
      points[1]=start.z
      for(let i=0;i<nodes.length;i++){
        points[2*i+2]=nodes[i].x
        points[2*i+3]=nodes[i].z
      }
      const length=kernel.route_path(end.x,end.z,river,indices.get(end)??-1,indices.get(end.dock)??-1,local)
      if(length<0)return null
      // Search may grow WASM memory. Read the reversed path through a fresh view.
      const path=new Float64Array(kernel.memory.buffer,ptr,length)
      return Array.from(path,index=>({...nodes[index]}))
    },
    clear(a,b,river){
      activate()
      return !!kernel.navigation_clear(a.x,a.z,b.x,b.z,river,indices.get(b)??-1,indices.get(b.dock)??-1)
    }
  }
}
