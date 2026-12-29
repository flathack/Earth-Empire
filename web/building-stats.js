import {kernel} from './kernel.js'
import {techById} from './research.js'
import {buildings} from './construction.js'
import {archeryRange} from './archery.js'
import {civic,isTown} from './civic.js'

// Members of the linked target groups that exist in the river scenario.
import {isWonder,wonderTypes} from './wonders.js'
import {forts,fortLatest,isFort,fortSight,fortHealth} from './forts.js'
const base={
  ...Object.fromEntries(Object.entries(forts).map(([type,spec])=>[type,spec.hp])),
  ...Object.fromEntries(wonderTypes.map(type=>[type,buildings[type].hp])),
  dock:buildings.dock.hp,
  town:civic.town.hp,capital:civic.capital.hp,settlement:civic.settlement.hp,
  granary:civic.granary.hp,house:buildings.house.hp,university:buildings.university.hp,hospital:buildings.hospital.hp,temple:buildings.temple.hp,
  archery:archeryRange.hp,barracks:1500,farm:100,
}
export const isBuilding=type=>Object.hasOwn(base,type)

function bonus(player,key){
  let sum=0
  for(const id of player?.tech??[])sum+=techById.get(id)?.[key]??0
  return sum
}
export const sightBonus=player=>bonus(player,'buildingSight')
export function sightRadius(type,extra=0,revision=fortLatest){
  if(isFort(type))return fortSight(type,extra,revision)
  return kernel.vision_radius(isBuilding(type),isTown(type),isWonder(type)?0:extra)
}
export function buildingHealth(type,player,revision=fortLatest){
  if(isWonder(type))return base[type]
  if(isFort(type))return fortHealth(type,bonus(player,'buildingHp'),revision)
  return base[type]+Math.trunc(base[type]*bonus(player,'buildingHp')/100)
}

// Both Gold builds round the surviving fraction upward on an HP upgrade.
export const scaledHealth=(hp,oldMax,newMax)=>Math.ceil(Math.fround(hp*newMax/oldMax))
