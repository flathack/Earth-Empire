import {kernel} from '../web/kernel.js'
import {hasRiver,worldSize} from '../web/terrain-rules.js'

// Fixed order reservations. A cell spans the sum of two body radii plus
// a full step. Entries remain in their original bucket for one tick, so
// include the maximum displacement of a previously processed neighbour.
const cell=1.7
const key=(x,z)=>Math.floor(x/cell)+512*Math.floor(z/cell)

export function traffic(entities,version){
  const grid=new Map()
  grid.yielding=version>=3
  for(const e of entities){
    if(!e.hp||!['villager','soldier','priest','prophet'].includes(e.type))continue
    const k=key(e.x,e.z)
    if(!grid.has(k))grid.set(k,[])
    grid.get(k).push(e)
  }
  return grid
}

export function reserve(grid,unit,x,z,legal){
  const waits=unit.order.waits??0
  if(waits)delete unit.order.waits
  const base=key(x,z),near=[]
  for(let row=-512;row<=512;row+=512)for(let col=-1;col<=1;col++){
    const bucket=grid.get(base+row+col)
    if(bucket)for(const e of bucket){
      if(e!==unit&&e.hp&&(x-e.x)**2+(z-e.z)**2<1.34)near.push(e)
    }
  }
  if(!near.length)return
  const ptr=kernel.traffic_buffer(near.length)
  const data=new Float64Array(kernel.memory.buffer,ptr,2+2*near.length)
  let i=2,blocked=false
  for(const e of near){
    data[i++]=e.x
    data[i++]=e.z
    if(!e.order&&(unit.x-e.x)**2+(unit.z-e.z)**2<.49)blocked=true
  }
  if(blocked)unit.order.blocked=(unit.order.blocked??0)+1
  else delete unit.order.blocked
  const yielding=grid.yielding&&unit.order.type==='move'
  let first=0
  while(true){
    const index=kernel.traffic_step(x,z,unit.x,unit.z,first,yielding&&waits>=3)
    if(index<0)break
    if(index===0)return // The original step already passed terrain checks.
    const next={x:data[0],z:data[1]}
    if(legal({x,z},next)){
      Object.assign(unit,next)
      return
    }
    first=index+1
  }
  if(yielding&&waits<3)unit.order.waits=waits+1
  unit.x=x
  unit.z=z
}

// Leave a passage wider than a body between final positions. Shift the
// formation as a whole at map edges. On the bridge, file into six columns.
export function formation(count,x,z,modern,settings){
  const gap=modern?1.65:1.25
  const half=worldSize(settings)/2,river=hasRiver(settings),bridge=modern&&river&&Math.abs(z)<4
  const columns=Math.min(bridge?6:count,Math.ceil(Math.sqrt(count)))
  const rows=Math.ceil(count/columns)
  if(modern){
    const dx=(columns-1)*gap/2,dz=(rows-1)*gap/2
    const limit=(bridge?4.95:half)-dx
    x=Math.max(-limit,Math.min(limit,x))
    if(!river)z=Math.max(-half+dz,Math.min(half-dz,z))
    else if(!bridge)z=Math.sign(z)*Math.min(50-dz,Math.max(4+dz,Math.abs(z)))
  }
  return i=>{
    const row=Math.floor(i/columns)
    const width=Math.min(columns,count-row*columns)
    return {x:x+gap*(i%columns-(width-1)/2),z:z+gap*(row-(rows-1)/2)}
  }
}
