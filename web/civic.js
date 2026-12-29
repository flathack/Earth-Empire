import {kernel} from './kernel.js'

// Stable order of the four earth-sim stages. The Rust catalogue owns
// thresholds, base health, marginal rates and promotion links.
const types=['settlement','town','capital','granary']
export const civic=Object.fromEntries(types.map((type,index)=>{
  const [object,min,max,hp,rate]=[0,1,2,3,4].map(field=>kernel.civic_field(index,field))
  return [type,{object,min,max,hp,rate}]
}))
for(const [index,type] of types.entries()){
  const next=kernel.civic_field(index,5)
  if(next)civic[type].next=types.find(name=>civic[name].object===next)
}

export const isTown=type=>type==='town'||type==='capital'
export const isDepot=type=>type==='settlement'||isTown(type)
export const staffCount=site=>site.staff??civic[site.type].min
export function marginalBonus(site){
  return kernel.civic_bonus(civic[site.type].object,staffCount(site))
}
