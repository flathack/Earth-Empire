// Temporary host adapter. The Rust kernel owns every starting coordinate.
import {readFileSync} from 'node:fs'

const bytes=readFileSync(new URL('../web/earth_sim.wasm',import.meta.url))
const kernel=new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports
const kinds=['stone','iron','gold','tree','town','barracks','villager','soldier','berries']

export function startingMap(count,seed){
  if(!Number.isInteger(count)||count<1||count>8)throw new RangeError('player count')
  if(seed!==undefined&&(!Number.isInteger(seed)||seed<0||seed>0xffffffff))
    throw new RangeError('plains')
  const length=kernel.generate(count,Number(seed!==undefined),seed??0)
  // The view expires on the next generate call. Copy only decoded rows out.
  const data=new Float64Array(kernel.memory.buffer,kernel.rows_ptr(),length)
  if(data[0]!==1||data[3]!==count||length<4+count*72||(length-4)%3)
    throw Error('Unsupported map ABI')
  let cursor=4
  const row=()=>[kinds[data[cursor++]],data[cursor++],data[cursor++]]
  const camps=Array.from({length:count},()=>Array.from({length:24},row))
  const resources=[]
  while(cursor<length)resources.push(row())
  const generator=seed===undefined?undefined:{version:data[1],state:data[2]}
  return {camps,resources,generator}
}

export function plainsLayout(count,seed){
  if(seed===undefined)throw new RangeError('plains')
  const {camps,resources,generator}=startingMap(count,seed)
  return {starts:camps.map(camp=>camp[0].slice(1)),resources,generator}
}
