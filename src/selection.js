import {kernel} from '../web/kernel.js'

// Keep the numeric ID domain intact across WASM. Strings, fractions and
// out-of-range values must never alias a real object after conversion.
const id=value=>Number.isSafeInteger(value)?value:0
const classes=new Map([['villager',1],['soldier',2],['priest',4],['prophet',8],['boat',16]])

export function selectCommand(entities,owner,cmd){
  const count=Array.isArray(cmd.ids)?cmd.ids.length:0
  const ptr=kernel.selection_buffer(count,entities.length)
  if(!ptr)return {error:'invalid'}
  const data=new Float64Array(kernel.memory.buffer,ptr,count+1+2*entities.length)
  for(let i=0;i<count;i++)data[i]=id(cmd.ids[i])
  let cursor=count+1
  for(const e of entities){
    data[cursor++]=id(e.id)
    data[cursor++]=Number.isInteger(e.owner)&&e.owner>=0&&e.owner<8?e.owner:-1
  }
  const length=kernel.selection_resolve(owner,count,id(cmd.target))
  if(length<0)return {error:length===-1?'invalid':'ownership'}

  // A nested command (wall lines, training batches) reuses the buffer.
  // Read every index now and retain only references into this room.
  const indices=new Float64Array(kernel.memory.buffer,ptr,length+1)
  const candidate=indices[0]<0?undefined:entities[indices[0]]
  const units=[]
  let mask=0
  for(let i=1;i<=length;i++){
    const e=entities[indices[i]]
    units.push(e)
    mask|=classes.get(e.type)??128
    if(e.transport)mask|=32
    if(e.warRaft||e.hunter)mask|=64
  }
  const roles=kernel.selection_roles(mask)
  return {units,candidate,land:!!(roles&1),board:!!(roles&2),citizens:!!(roles&4),
    soldiers:!!(roles&8),boat:!!(roles&16),fleet:!!(roles&32),warship:!!(roles&64)}
}
