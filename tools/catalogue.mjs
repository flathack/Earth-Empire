// Project data only. Do not copy entire rows, display strings or local exports.
import {roster} from '../web/infantry.js'
import {roster as archers} from '../web/archery.js'
import {technologies} from '../web/research.js'
import {buildingCosts} from '../web/construction.js'
import {civic} from '../web/civic.js'
import {structureID,targetFamily} from '../src/damage.js'
import {costs,duration} from '../src/sim.js'
import {epochs} from '../web/epochs.js'

function effect(tech){
  const kinds=['percent','fee','buildingSight','buildingHp'].filter(k=>tech[k]!==undefined)
  if(kinds.length!==1)throw Error('Ambiguous effect for '+tech.id)
  const kind=kinds[0]
  if(kind==='percent')return {harvest:{resource:tech.resource,percent:tech.percent}}
  return {[kind]:tech[kind]}
}
export function catalogue(profile){
  const unit=site=>({id,object,from,to,price,ticks,previous,upgrade})=>({
    id,object,family:targetFamily(object),from,to,price,ticks,site,previous,upgrade,
  })
  const buildings=[...Object.keys(buildingCosts),'town','capital'].map(id=>{
    const object=structureID(profile,id)
    return {id,object,family:targetFamily(object),price:buildingCosts[id],next:civic[id]?.next}
  })
  const villager=structureID(profile,'villager')
  return {
    version:1,profile,buildings,
    units:[...roster(profile).map(unit('barracks')),...archers(profile).map(unit('archery')),
      unit('dock')({id:'boat',object:structureID(profile,'boat'),from:2,to:profile==='EE'?14:15,
        price:costs.boat,ticks:duration.boat}),
      {id:'villager',object:villager,family:targetFamily(villager),site:'town',
        from:1,to:profile==='EE'?14:15,price:costs.villager,ticks:duration.villager}],
    research:technologies.map(tech=>({
      id:tech.id,site:tech.site,epoch:tech.epoch,price:tech.price,ticks:tech.ticks,
      requires:tech.requires,effect:effect(tech),
    })),
    ages:epochs.slice(1,profile==='EE'?15:16).map(({food,iron,gold,ms},i)=>
      ({epoch:i+1,price:{food,iron,gold},ms})),
  }
}

// Compare both directions, preserving multiplicity. A shared effect can occur
// more than once, even for the same event. Keep numbers local to this audit.
export function compareLinks(database,conversion){
  const counts=new Map()
  for(const [index,rows] of [database,conversion].entries()){
    if(!Array.isArray(rows)||!rows.length)throw Error('Missing link data')
    for(const row of rows){
      if(!Array.isArray(row)||row.length!==2||!row.every(Number.isSafeInteger))
        throw Error('Expected [event ID, effect ID]')
      const key=JSON.stringify(row)
      if(!counts.has(key))counts.set(key,{event:row[0],effect:row[1],database:0,conversion:0})
      counts.get(key)[index?'conversion':'database']++
    }
  }
  const pairs=[...counts.values()]
  return {
    database:database.length,conversion:conversion.length,
    confirmed:pairs.reduce((n,r)=>n+Math.min(r.database,r.conversion),0),
    differences:pairs.filter(r=>r.database!==r.conversion),
  }
}
