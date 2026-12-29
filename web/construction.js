import {archeryRange} from './archery.js'
export const buildings={
  settlement:{wood:100,ticks:90},
  barracks:{wood:225,ticks:90},
  archery:{wood:archeryRange.price.wood,ticks:archeryRange.ticks},
  farm:{wood:50,ticks:60},
  granary:{wood:125,ticks:60}
}

// Until measured in a live match, return the whole unused fraction in wood.
export function refund(site){
  return Math.floor(buildings[site.type].wood*site.buildLeft/site.buildTotal)
}

export function footprint(e){
  if(['town','capital','settlement'].includes(e.type))return 3
  if(e.type==='barracks'||e.type==='archery')return 2
  if(e.type==='farm'||e.type==='granary')return 1.65
  return e.owner===-1?.8:.35
}

// Client calls this with its own view only. Server repeats the check with
// authoritative positions before reserving exits and charging the player.
export function checkSite(entities,owner,type,{x,z}){
  if(!Number.isFinite(x)||!Number.isFinite(z)||Math.abs(z)<6||
    Math.max(Math.abs(x),Math.abs(z))>48)return {error:'position'}
  const radius=footprint({type,owner})
  const distance=e=>Math.hypot(e.x-x,e.z-z)
  let granary
  if(type==='farm'){
    granary=entities.find(e=>e.type==='granary'&&e.owner===owner&&!e.buildLeft&&
      distance(e)<=6&&entities.filter(plot=>plot.granary===e.id).length<8)
    if(!granary)return {error:'granary'}
  }
  for(const e of entities){
    if(!e.hp||e.planned&&e.owner!==owner)continue
    const unit=e.type==='villager'||e.type==='soldier'
    if(unit&&(type==='farm'||e.owner===owner))continue
    if(distance(e)<footprint(e)+radius+(unit?0:.25))return {error:'occupied'}
  }
  return {granary}
}
