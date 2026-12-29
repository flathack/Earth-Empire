import {hasRiver} from '../web/terrain-rules.js'

// Fixed order reservations. A cell spans the sum of two body radii plus
// a full step. Entries remain in their original bucket for one tick, so
// include the maximum displacement of a previously processed neighbour.
const cell=1.7
const key=(x,z)=>Math.floor(x/cell)+128*Math.floor(z/cell)

export function traffic(entities,version){
  const grid=new Map()
  grid.yielding=version>=3
  for(const e of entities){
    if(!e.hp||!['villager','soldier'].includes(e.type))continue
    const k=key(e.x,e.z)
    if(!grid.has(k))grid.set(k,[])
    grid.get(k).push(e)
  }
  return grid
}

const turns=[0,20,-20,40,-40,60,-60,80,-80,100,-100,120,-120].map(deg=>
  [Math.cos(deg*Math.PI/180),Math.sin(deg*Math.PI/180)])

export function reserve(grid,unit,x,z,legal){
  const waits=unit.order.waits??0
  if(waits)delete unit.order.waits
  const base=key(x,z),near=[]
  for(let row=-128;row<=128;row+=128)for(let col=-1;col<=1;col++){
    const bucket=grid.get(base+row+col)
    if(bucket)for(const e of bucket){
      if(e!==unit&&e.hp&&(x-e.x)**2+(z-e.z)**2<1.34)near.push(e)
    }
  }
  if(!near.length)return
  const dx=unit.x-x,dz=unit.z-z
  if(near.some(e=>!e.order&&(unit.x-e.x)**2+(unit.z-e.z)**2<.49)){
    unit.order.blocked=(unit.order.blocked??0)+1
  }else delete unit.order.blocked
  for(const scale of [1,.5,.2]){
    for(const [c,s] of turns){
      if(c<0&&scale===1)continue
      const next={x:x+(dx*c-dz*s)*scale,z:z+(dz*c+dx*s)*scale}
      if(near.some(e=>(next.x-e.x)**2+(next.z-e.z)**2<Math.min(.49000001,(x-e.x)**2+(z-e.z)**2+1e-10)))continue
      if(!s&&scale===1)return
      if(!legal({x,z},next))continue
      Object.assign(unit,next)
      return
    }
  }
  if(grid.yielding&&unit.order.type==='move'){
    // A dense opposing queue can leave no forward or lateral step.
    // Yield a little ground after repeated failures, without moving
    // through other bodies or stepping outside navigable terrain.
    if(waits<3){
      unit.order.waits=waits+1
      unit.x=x
      unit.z=z
      return
    }
    for(const scale of [.5,.2,.1]){
      for(const [c,s] of turns){
        const next={x:x-(dx*c-dz*s)*scale,z:z-(dz*c+dx*s)*scale}
        if(near.some(e=>(next.x-e.x)**2+(next.z-e.z)**2<.49000001))continue
        if(!legal({x,z},next))continue
        Object.assign(unit,next)
        return
      }
    }
  }
  unit.x=x
  unit.z=z
}

// Leave a passage wider than a body between final positions. Shift the
// formation as a whole at map edges. On the bridge, file into six columns.
export function formation(count,x,z,modern,settings){
  const gap=modern?1.65:1.25
  const river=hasRiver(settings),bridge=modern&&river&&Math.abs(z)<4
  const columns=Math.min(bridge?6:count,Math.ceil(Math.sqrt(count)))
  const rows=Math.ceil(count/columns)
  if(modern){
    const dx=(columns-1)*gap/2,dz=(rows-1)*gap/2
    const limit=(bridge?4.95:50)-dx
    x=Math.max(-limit,Math.min(limit,x))
    if(!river)z=Math.max(-50+dz,Math.min(50-dz,z))
    else if(!bridge)z=Math.sign(z)*Math.min(50-dz,Math.max(4+dz,Math.abs(z)))
  }
  return i=>{
    const row=Math.floor(i/columns)
    const width=Math.min(columns,count-row*columns)
    return {x:x+gap*(i%columns-(width-1)/2),z:z+gap*(row-(rows-1)/2)}
  }
}
