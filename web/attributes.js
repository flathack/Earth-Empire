import {troopStat} from './civilizations.js'
import {kernel} from './kernel.js'
import {catalogue} from './army.js'

// Stable wire keys in the same order as earth_sim::attributes.
export const attributes=['attack','health','speed','range','shock','arrow','pierce']
const roots=new WeakMap()
export function line(profile,unit){
  if(!roots.has(unit)){
    const {byId}=catalogue(profile)
    let root=unit
    while(root.previous)root=byId.get(root.previous)
    roots.set(unit,root.id)
  }
  return roots.get(unit)
}

export function levels(profile,player,unit){
  return player?.improvements&&unit?player.improvements[line(profile,unit)]?.levels??0:0
}

export function quote(profile,player,unit,kind){
  const stat=attributes.indexOf(kind)
  if(stat<0||!unit)return null
  const root=line(profile,unit)
  const entry=player.improvements?.[root]
  const next=kernel.attribute_next(unit.object,entry?.levels??0,stat)
  if(!next||entry?.left)return null
  const price=Object.fromEntries(Object.entries(unit.price)
    .map(([key,n])=>[key,kernel.attribute_price(unit.object,stat,n)]))
  return {root,price,next}
}

export function value(unit,packed,stat,base){
  return packed?kernel.attribute_value(unit.object,packed,stat,base):base
}

export function combatValue(player,unit,packed,stat,base){
  const improved=value(unit,packed,stat,base)
  const choice=player?.civilization
  return choice?.version>=4&&unit?troopStat(choice.mask,unit.object,stat,improved):improved
}
