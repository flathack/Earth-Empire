import {modified} from './civilizations.js'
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
export function medicalRank(player,effect){
  return 1+chains.get(effect).findLastIndex(id=>player?.tech?.includes(id))
}

export function careLabel(rank,lang){
  return (lang==='de'?'Heilung':'Healing')+' · +'+kernel.medical_rate(rank)+
    (lang==='de'?' TP/s':' HP/s')+' · '+kernel.medical_radius(rank)+' m'
}

export function medicalLabel(tech,lang,p){
  if(tech.healing)return careLabel(tech.healing,lang)
  if(tech.population)return (lang==='de'?'Bevölkerung':'Population')+' +'+kernel.medical_population(tech.population)
  if(tech.citizenSpeed)return (lang==='de'?'Bürger':'Citizen')+' · '+(kernel.medical_speed(tech.citizenSpeed)*10).toFixed(2)+' m/s'
  const rank=tech.citizenCombat
  return (lang==='de'?'Bürger':'Citizen')+' · '+modified(p,'health',kernel.medical_hp(65,rank))+
    (lang==='de'?' TP · Angriff ':' HP · Attack ')+modified(p,'attack',kernel.medical_attack(rank))
}
