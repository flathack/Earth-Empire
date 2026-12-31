// Project damage probes, not a prediction of which unit wins a battle.
import {pathToFileURL} from 'node:url'
import {catalogue} from './catalogue.mjs'
import {damage} from '../src/damage.js'

const land=new Set(['barracks','archery','stable','siege'])

export function counters(profile){
  if(!['EE','AoC'].includes(profile))throw RangeError('profile')
  const {ages,units,buildings}=catalogue(profile)
  const town=buildings.find(b=>b.id==='town')
  const roster=units.filter(u=>land.has(u.site)||['town','temple','airfield'].includes(u.site))
  const rows=[]
  for(const {epoch} of ages){
    const active=roster.filter(u=>u.from<=epoch&&epoch<=u.to)
    for(const a of active.filter(u=>land.has(u.site))){
      for(const b of [...active,town]){
        if(!Number.isInteger(b.family))throw Error('Missing target family for '+b.id)
        rows.push({epoch,attacker:a.id,target:b.id,family:b.family,
          neutral:damage(profile,a.object,b.object,{attack:100,armor:0}),
          hit:damage(profile,a.object,b.object)})
      }
    }
  }
  return rows
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [, ,profile,age,unit]=process.argv
  if(!['EE','AoC'].includes(profile))throw Error('Usage: node tools/epoch-counters.mjs EE|AoC [epoch [attacker]]')
  const rows=counters(profile).filter(r=>(age===undefined||r.epoch===Number(age))&&
    (unit===undefined||r.attacker===unit))
  if(!rows.length)throw Error('No matching land unit in this epoch')
  console.log(Object.keys(rows[0]).join(';'))
  for(const row of rows)console.log(Object.values(row).join(';'))
}
