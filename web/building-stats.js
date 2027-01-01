import {reconSight} from './recon.js'
import {thirdWord} from './civilizations.js'
import {kernel} from './kernel.js'
import {techById} from './research.js'
import {buildings} from './construction.js'
import {archeryRange} from './archery.js'
import {civic,isTown} from './civic.js'

// Members of the linked target groups that exist in the river scenario.
import {isWonder,wonderTypes} from './wonders.js'
import {forts,fortLatest,isFort,fortSight,fortRank,rankedHealth} from './forts.js'
const base={
  ...Object.fromEntries(Object.entries(forts).map(([type,spec])=>[type,spec.hp])),
  ...Object.fromEntries(wonderTypes.map(type=>[type,buildings[type].hp])),
  airfield:buildings.airfield.hp,dock:buildings.dock.hp,navalYard:buildings.navalYard.hp,
  town:civic.town.hp,capital:civic.capital.hp,settlement:civic.settlement.hp,
  granary:civic.granary.hp,house:buildings.house.hp,university:buildings.university.hp,hospital:buildings.hospital.hp,temple:buildings.temple.hp,
  stable:buildings.stable.hp,siege:buildings.siege.hp,archery:archeryRange.hp,barracks:1500,farm:100,
}
export const isBuilding=type=>Object.hasOwn(base,type)

function bonus(player,key){
  let sum=0
  for(const id of player?.tech??[])sum+=techById.get(id)?.[key]??0
  return sum
}
export const sightBonus=player=>bonus(player,'buildingSight')
export function sightRadius(type,extra=0,revision=fortLatest,player,level=0){
  if(type==='airfield')return kernel.airfield_stat(5)
  if(type==='navalYard')return kernel.yard_sight()
  if(type==='hunter')return kernel.sub_field(level,5)
  if(type==='warRaft')return kernel.frigate_sight(level)
  if(isFort(type))return fortSight(type,extra,revision)+(type==='tower'?kernel.tower_bonus(revision,fortRank(player)):0)
  return kernel.vision_radius(isBuilding(type),isTown(type),isWonder(type)?0:extra)
}
export function entitySight(e,extra,revision,player,tick){
  if(player?.recon){
    const mounted=reconSight(e,player,tick)
    if(mounted)return mounted
  }
  // Preserve the eight metres of vision beyond the compact wonder's rim.
  if(e.type==='colosseum'&&e.arena===2)return sightRadius(e.type)+kernel.arena_radius()-4
  return (e.ocean?kernel.hunter_bow(e.hunterLevel):0)+sightRadius(e.hunter?'hunter':e.warRaft?'warRaft':e.type,extra,revision,player,e.hunterLevel??e.frigateLevel)
}
export function buildingHealth(type,player,revision=fortLatest){
  if(isFort(type))return rankedHealth(type,fortRank(player),revision,player)
  if(type==='airfield')return kernel.civ_building_health(thirdWord(player?.civilization?.mask),
    kernel.airfield_hp(!!player?.tech?.includes('buildingCodes')))
  if(type==='navalYard')return kernel.civ_building_health(thirdWord(player?.civilization?.mask),
    kernel.yard_hp(!!player?.tech?.includes('buildingCodes')))
  const researched=isWonder(type)?base[type]:base[type]+Math.trunc(base[type]*bonus(player,'buildingHp')/100)
  return kernel.civ_building_health(thirdWord(player?.civilization?.mask),researched)
}

// Both Gold builds round the surviving fraction upward on an HP upgrade.
export const scaledHealth=(hp,oldMax,newMax)=>Math.ceil(Math.fround(hp*newMax/oldMax))
