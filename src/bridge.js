import {kernel} from '../web/kernel.js'

// The two point queries use the same fixed three-double result. Copy each
// field before another query, and refresh after growth of WASM memory.
let view
function result(ptr){
  if(view?.buffer!==kernel.memory.buffer||view.byteOffset!==ptr)
    view=new Float64Array(kernel.memory.buffer,ptr,3)
  return view
}

export function assignLane(order,index,version,count,fromZ){
  const ptr=kernel.bridge_plan(version,index,count,fromZ,order.x,order.z)
  if(!ptr)return
  const values=result(ptr)
  order.lane=values[0]
  if(!Number.isNaN(values[1]))order.wideLane=values[1]
  if(!Number.isNaN(values[2]))order.laneExit=values[2]
}

// Only current orders participate. A queued waypoint joins on activation.
export function shareBridge(entities,version){
  const active=entities.filter(e=>e.order?.lane)
  const ptr=kernel.bridge_buffer(active.length)
  const rows=new Float64Array(kernel.memory.buffer,ptr,4*active.length)
  let i=0
  for(const e of active){
    rows[i++]=e.order.lane
    rows[i++]=e.z
    rows[i++]=e.hp?1:0
    rows[i++]=e.order.wideLane!==undefined?1:0
  }
  kernel.bridge_coordinate(version)
  i=3
  for(const {order} of active){
    const changes=rows[i]
    if(changes&2)order.extendedExit=true
    if(changes&1){
      delete order.wideLane
      delete order.laneExit
    }
    i+=4
  }
}

export function crossingPoint({x,z,order}){
  const ptr=kernel.bridge_next(x,z,order.z,order.lane,order.wideLane,order.laneExit,!!order.extendedExit)
  if(!ptr)return null
  const values=result(ptr)
  return {x:values[0],z:values[1]}
}
