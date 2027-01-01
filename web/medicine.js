import {lowWord,modified} from './civilizations.js'
import {kernel} from './kernel.js'

// Stable save keys, independent of the language displayed by the client.
const lines=[
  ['citizenCombat','Widerstandskraft','Resilience'],
  ['healing','Heilkunde','Patient care'],
  ['citizenSpeed','Ausdauer','Endurance'],
  ['population','Hygiene','Sanitation'],
]
export const medicalResearch=[]
const chains=new Map()
for(const [line,[effect,de,en]] of lines.entries()){
  const ids=[]
  for(let rank=1;kernel.medicine_epoch(line,rank);rank++){
    const id=effect+rank
    const price={}
    for(const [field,key] of ['food','wood','gold'].entries()){
      const amount=kernel.medicine_cost(line,rank,field)
      if(amount)price[key]=amount
    }
    medicalResearch.push({id,site:'hospital',requires:ids.at(-1),[effect]:rank,
      de:de+' '+rank,en:en+' '+rank,epoch:kernel.medicine_epoch(line,rank),
      price,ticks:kernel.medicine_ticks(line)})
    ids.push(id)
  }
  chains.set(effect,ids)
}
export const spaceDockResearch=[{id:'spaceDockRepair',site:'hospital',
  epoch:kernel.space_dock_repair_epoch(),
  price:{gold:kernel.space_dock_repair_cost(0),iron:kernel.space_dock_repair_cost(1)},
  ticks:kernel.space_dock_repair_ticks(),spaceDockRepair:1,
  de:'Weltraumhafen-Reparatur',en:'Space Dock Repair'}]

export function medicalRank(player,effect){
  return 1+chains.get(effect).findLastIndex(id=>player?.tech?.includes(id))
}

export function spaceDockRepairRank(player){
  return player?.tech?.includes(spaceDockResearch[0].id)?1:0
}

export function spaceDockRepair(player){
  const rank=spaceDockRepairRank(player)
  return {rate:kernel.space_dock_repair_rate(rank),radius:kernel.space_dock_repair_radius(rank)}
}

export function careLabel(rank,lang,large=false){
  return (lang==='de'?'Heilung':'Healing')+' · +'+kernel.medical_rate(rank)+
    (lang==='de'?' TP/s':' HP/s')+' · '+kernel.care_radius(rank,large)+' m'
}

export function citizenSpeed(player,rank=medicalRank(player,'citizenSpeed'),medicine=true){
  return kernel.land_citizen_speed(!!medicine,lowWord(player?.civilization?.mask??0),rank)
}

export function medicalLabel(tech,lang,p,large=false){
  if(tech.spaceDockRepair){
    const {rate,radius}=spaceDockRepair({tech:[tech.id]})
    return (lang==='de'?'Weltraumreparatur':'Space dock repair')+' · +'+rate+
      (lang==='de'?' TP/s':' HP/s')+' · '+radius+' m'
  }
  if(tech.healing)return careLabel(tech.healing,lang,large)
  if(tech.population)return (lang==='de'?'Bevölkerung':'Population')+' +'+kernel.medical_population(tech.population)
  if(tech.citizenSpeed)return (lang==='de'?'Bürger':'Citizen')+' · '+(citizenSpeed(p,tech.citizenSpeed)*10).toFixed(2)+' m/s'
  const rank=tech.citizenCombat
  return (lang==='de'?'Bürger':'Citizen')+' · '+modified(p,'health',kernel.medical_hp(65,rank))+
    (lang==='de'?' TP · Angriff ':' HP · Attack ')+modified(p,'attack',kernel.medical_attack(rank))
}
