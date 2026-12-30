import {kernel} from './kernel.js'

const encoder=new TextEncoder(),decoder=new TextDecoder()

// serde also accepts positional arrays for structs; only named records are
// part of this save format. JSON would silently turn NaN into a destroyed
// base or a missing home. Reject those ambiguous values before encoding.
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)
const baseRecord=b=>record(b)&&(b.job===null||record(b.job))
const planeRecord=p=>record(p)&&(p.home===null||Number.isInteger(p.home))&&
  (typeof p.phase==='string'||record(p.phase)&&('Queued' in p.phase||'Waiting' in p.phase||'Patrol' in p.phase))

// A match supplies its own immutable snapshot on every call. No shared WASM
// state survives across rooms, save loads or replay seeks.
export function runWing(wing,expansion,command){
  if(wing!==null&&(!record(wing)||!record(wing.timing)||
    !Array.isArray(wing.bases)||!wing.bases.every(baseRecord)||
    !Array.isArray(wing.planes)||!wing.planes.every(planeRecord)))return null
  if(!record(command))return null
  if(command.type==='sync'){
    if(!Array.isArray(command.bases))return null
    for(const point of command.bases)if(point!==null&&!Array.isArray(point))return null
  }
  if(command.type==='step'&&(!Array.isArray(command.contacts)||!command.contacts.every(record)))return null
  let bytes
  try{
    bytes=encoder.encode(JSON.stringify([wing,expansion,command]))
  }catch{return null}
  const ptr=kernel.aviation_input(bytes.length)
  if(!ptr)return null
  new Uint8Array(kernel.memory.buffer,ptr,bytes.length).set(bytes)
  const length=kernel.aviation_match()
  if(!length)return null
  const result=new Uint8Array(kernel.memory.buffer,kernel.aviation_result(),length)
  const [snapshot,stock,shots]=JSON.parse(decoder.decode(result))
  return {wing:snapshot,stock,shots}
}
