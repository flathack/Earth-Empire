import {kernel} from '../web/kernel.js'
import {hasRiver,worldSize} from '../web/terrain-rules.js'

// A simulation tick is synchronous. Keep just a token in the module so a
// finished room cannot be retained, and reload the snapshot on room changes.
let active
function buffer(grid){
  if(grid.data.buffer!==kernel.memory.buffer)
    grid.data=new Float64Array(kernel.memory.buffer,grid.ptr,4*(grid.units.length+1))
  return grid.data
}

function activate(grid){
  grid.ptr=kernel.traffic_buffer(grid.units.length)
  grid.data=new Float64Array(kernel.memory.buffer,grid.ptr,4*(grid.units.length+1))
  grid.data.set(grid.positions,4)
  kernel.traffic_index()
  active=grid.token
}

export function traffic(entities,version){
  const units=[]
  for(const e of entities){
    if(e.hp&&['villager','soldier','priest','prophet'].includes(e.type))units.push(e)
  }
  const positions=new Float64Array(units.length*2)
  for(let i=0;i<units.length;i++){
    positions[i*2]=units[i].x
    positions[i*2+1]=units[i].z
  }
  const grid={units,positions,version,token:{}}
  activate(grid)
  return grid
}

export function reserve(grid,unit,x,z,legal){
  const waits=unit.order.waits??0
  if(waits)delete unit.order.waits
  if(active!==grid.token)activate(grid)
  const count=kernel.traffic_near(x,z)
  let data=buffer(grid)
  for(let i=4;i<=count*4;i+=4){
    const e=grid.units[data[i]]
    data[i+1]=e.x
    data[i+2]=e.z
    data[i+3]=e===unit||!e.hp?-1:e.order?0:1
  }
  let index=kernel.traffic_begin(count,x,z,unit.x,unit.z,grid.version,unit.order.type==='move',waits)
  if(index===-2)return
  data=buffer(grid)
  if(data[2])unit.order.blocked=(unit.order.blocked??0)+1
  else delete unit.order.blocked
  while(index>0){
    const next={x:data[0],z:data[1]}
    if(legal({x,z},next)){
      Object.assign(unit,next)
      return
    }
    index=kernel.traffic_retry(index+1)
    data=buffer(grid)
  }
  if(index===0)return // The original step already passed terrain checks.
  if(data[3])unit.order.waits=data[3]
  unit.x=x
  unit.z=z
}

// Copy once per order. Further orders and WASM memory growth must not
// invalidate an earlier group's destinations.
export function formation(count,x,z,modern,settings){
  const ptr=kernel.march_formation(count,x,z,!!modern,hasRiver(settings),worldSize(settings))
  if(!ptr)throw new RangeError('Invalid formation')
  const points=new Float64Array(kernel.memory.buffer,ptr,count*2).slice()
  return i=>({x:points[2*i],z:points[2*i+1]})
}
