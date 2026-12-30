import {kernel} from './kernel.js'
import {hasRiver,worldSize} from './terrain-rules.js'

// The eight choices come from the reference menus. Spacing, rank widths
// and ring capacity are river-scenario tuning (docs/recherche/bewegung.md).
export const formations=['short','long','loose','staggered','deep','shallow','circle','outward']

export function layout(count,x,z,kind='short',heading=0,settings){
  if(!Number.isInteger(count)||count<0||count>200)throw new RangeError('formation count')
  if(!count)return []
  // A free heading is a replay input. Keep its original host trigonometry.
  const ptr=kernel.march_directed(count,x,z,Math.max(0,formations.indexOf(kind)),heading,
    Math.sin(heading),Math.cos(heading),hasRiver(settings),worldSize(settings))
  if(!ptr)throw new RangeError('invalid formation')
  const points=new Float64Array(kernel.memory.buffer,ptr,3*count)
  const slots=[]
  for(let i=0;i<points.length;i+=3)slots.push({x:points[i],z:points[i+1],facing:points[i+2]})
  return slots
}
