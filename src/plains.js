// Temporary host adapter. The Rust kernel owns every starting coordinate.
import {worldSize} from '../web/terrain-rules.js'
import {kernel} from '../web/kernel.js'

const kinds=['stone','iron','gold','tree','town','barracks','villager','soldier','berries','deer','fish']

export function startingMap(count,seed){
  if(!Number.isInteger(count)||count<1||count>8)throw new RangeError('player count')
  if(seed!==undefined&&(!Number.isInteger(seed)||seed<0||seed>0xffffffff))
    throw new RangeError('plains')
  const length=kernel.generate(count,Number(seed!==undefined),seed??0)
  // The view expires on the next generate call. Copy only decoded rows out.
  const data=new Float64Array(kernel.memory.buffer,kernel.rows_ptr(),length)
  if(data[0]!==1||data[3]!==count||length<4+count*75||(length-4)%3)
    throw Error('Unsupported map ABI')
  const generator=seed===undefined?undefined:{version:data[1],state:data[2]}
  return decode(data,4,count,generator)
}

export function generatedMap(settings,large=false){
  const {terrainKind,mapSize,mapPlayers,seed,terrainVersion,resourceVersion}=settings
  worldSize(settings)
  const length=kernel.terrain_rows(large)
  if(length<mapPlayers*75||length%3)throw Error('Invalid terrain rows')
  const rows=new Float64Array(kernel.memory.buffer,kernel.terrain_ptr(),length)
  return decode(rows,0,mapPlayers,{version:1,terrainKind,mapSize,mapPlayers,seed,terrainVersion,resourceVersion})
}

function decode(data,cursor,count,generator){
  const row=()=>[kinds[data[cursor++]],data[cursor++],data[cursor++]]
  const camps=Array.from({length:count},()=>Array.from({length:24},row))
  const resources=[]
  while(cursor<data.length)resources.push(row())
  return {camps,resources,generator}
}

export function plainsLayout(count,seed){
  if(seed===undefined)throw new RangeError('plains')
  const {camps,resources,generator}=startingMap(count,seed)
  // The original generator's resource list excludes mobile wildlife.
  return {starts:camps.map(camp=>camp[0].slice(1)),resources:resources.filter(([kind])=>kind!=='deer'),generator}
}
