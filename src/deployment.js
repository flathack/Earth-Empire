import {kernel} from '../web/kernel.js'

// IDs and mission order are the private ABI of earth-sim/deployment.rs.
const types=['archery','barracks','boat','capital','dock','farm','granary','hospital','house',
  'priest','prophet','settlement','siege','soldier','stable','temple','town','university','villager']
const kinds=new Map(types.map((name,i)=>[name,i+1]))
// Both exposed shoreline buildings have the same attack priority.
kinds.set('navalYard',kinds.get('dock'))
kinds.set('airfield',kinds.get('barracks'))
const missions=['hold','scout','advance','attack','defend','split']
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
export const knownTarget=e=>kinds.has(e.type)
export const nearTown=(e,town)=>kernel.near_town(distance(e,town))!==0

export function armyLevel(difficulty){
  const id=difficulty==='easy'?0:difficulty==='hard'?2:1
  return {id,launch:kernel.army_launch(id),limit:kernel.army_limit(id)}
}

export function selectTarget(leader,contacts){
  if(!contacts.length)return
  const ptr=kernel.deployment_buffer(contacts.length)
  const rows=new Float64Array(kernel.memory.buffer,ptr,3*contacts.length)
  contacts.forEach((e,i)=>{
    rows[3*i]=kinds.get(e.type)??0
    rows[3*i+1]=distance(leader,e)
  })
  return contacts[kernel.army_target()]
}

export function deployment(level,tick,town,army,visible){
  const home=[],away=[]
  for(const enemy of visible)(town&&nearTown(enemy,town)?home:away).push(enemy)
  const ptr=kernel.deployment_buffer(army.length)
  const input=new Float64Array(kernel.memory.buffer,ptr,3*army.length)
  army.forEach((e,i)=>{
    input[3*i]=town?distance(e,town):0
    input[3*i+1]=!e.order?0:e.order.type==='attack'?2:1
  })
  const mission=missions[kernel.army_deploy(level.id,tick,!!town,home.length,visible.length)]
  // Sorting may grow WASM memory. Copy groups before target selection
  // reuses the same scratch rows.
  const output=new Float64Array(kernel.memory.buffer,ptr,3*army.length)
  const main=[],field=[]
  for(let i=0;i<output.length;i+=3){
    const group=output[i+1]
    if(group)(group===1?main:field).push(army[output[i+2]])
  }
  return {mission,main,field,home,away}
}
