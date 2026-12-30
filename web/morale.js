import {isWarrior} from './warriors.js'
import {kernel} from './kernel.js'
export const moraleRules={
  town:{area:4,radius:10,max:2},
  capital:{area:14,radius:10,max:4}
}
const modes=['scenario','standard','tournament']

// Map coordinates are centred on the river. Offset by 50 before truncating
// to the positive tile space used by the local area query.
export function houseBounds(zone){
  const x=Math.floor(zone.x),z=Math.floor(zone.z)
  const half=d=>d>.25&&d<.75
  const extra=half(zone.x-x)&&half(zone.z-z)?1:0
  return {x:x-zone.radius,z:z-zone.radius,width:2*zone.radius+extra}
}
export function within(zone,point){
  if(zone.warrior)return false
  const {x,z,width}=houseBounds(zone)
  return point.x>=x&&point.x<x+width&&point.z>=z&&point.z<z+width
}

export function moraleZones(entities,mode='scenario'){
  const zones=[],houses=[]
  for(const e of entities){
    if(!e.hp||e.buildLeft||e.remembered)continue
    if(e.type==='soldier'&&isWarrior(e.unit)){
      zones.push({id:e.id,owner:e.owner,x:e.x,z:e.z,warrior:e,radius:kernel.warrior_radius()})
      continue
    }
    if(e.type==='house')houses.push(e)
    const rule=moraleRules[e.type]
    if(rule)zones.push({id:e.id,owner:e.owner,x:e.x,z:e.z,radius:rule.radius,
      limit:kernel.morale_cap(rule.max,modes.indexOf(mode)),houses:0,level:0})
  }
  for(const zone of zones){
    if(zone.warrior)continue
    for(const house of houses){
      if(house.owner===zone.owner&&within(zone,house))zone.houses++
    }
    zone.level=Math.min(zone.limit,zone.houses)
  }
  return zones
}

export function moraleFor(zones,unit){
  if(unit.shaken)return 0
  if(unit.type!=='villager'&&unit.type!=='soldier')return 0
  let level=0
  for(const {owner,x,z,radius,level:bonus,warrior} of zones){
    if(warrior){
      if(warrior.hp&&owner===unit.owner)level=kernel.warrior_morale(level,unit.x-x,unit.z-z)
      continue
    }
    if(owner!==unit.owner||bonus<=level)continue
    if(unit.x>=x-radius&&unit.x<=x+radius&&unit.z>=z-radius&&unit.z<=z+radius)level=bonus
  }
  return level
}
