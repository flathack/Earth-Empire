import {pathToFileURL} from 'node:url'
// Project data only. Do not copy entire rows, display strings or local exports.
import {catalogue as army} from '../web/army.js'
import {validateTiers} from '../web/progression.js'
import {technologies} from '../web/research.js'
import {buildingCosts} from '../web/construction.js'
import {civic} from '../web/civic.js'
import {structureID,targetFamily} from '../src/damage.js'
import {costs,duration} from '../src/sim.js'
import {ferryLabels} from '../web/ferry-labels.js'
import {kernel} from '../web/kernel.js'
import {fighter} from '../web/aviation.js'
import {hunters,hunterOrder} from '../web/submarine.js'
import {hunterLabels} from '../web/portraits.js'
import {frigates} from '../web/navy.js'
import {frigateLabels} from '../web/frigate-labels.js'
import {epochs,advancement} from '../web/epochs.js'

function effect(tech){
  const kinds=['percent','fee','buildingSight','buildingHp','dockRepair','universityWard','citizenCombat','healing','citizenSpeed','population','spaceDockRepair','fortRank',
    'prophetHp','prophetSpeed','prophetRange','templeWard','priestHp','priestSpeed','conversionRange','conversionTarget','conversionCooldown'].filter(k=>tech[k]!==undefined)
  if(kinds.length!==1)throw Error('Ambiguous effect for '+tech.id)
  const kind=kinds[0]
  if(kind==='percent')return {harvest:{resource:tech.resource,percent:tech.percent}}
  return {[kind]:tech[kind]}
}
export function catalogue(profile){
  const expansion=profile==='AoC',endEpoch=expansion?15:14
  const ages=epochs.slice(1,endEpoch+1).map(({food,iron,gold,ms},i)=>{
    const prerequisites=Array.from({length:i},(_,j)=>
      advancement({epoch:i},{startEpoch:j+1,endEpoch,profile}).required)
    return {epoch:i+1,price:{food,iron,gold},ms,prerequisites}
  })
  const refits=[]
  for(let level=1;level<endEpoch;level++){
    const from=ages.find(({epoch})=>kernel.fishing_boat(epoch,expansion,level))?.epoch
    if(!from)break
    const cost=kernel.boat_upgrade_cost(from,expansion,level-1)
    refits.push({object:kernel.fishing_boat(from,expansion,level),from,
      hp:kernel.boat_hp(level),price:{food:cost,wood:cost},ticks:kernel.boat_upgrade_ticks()})
  }
  const unit=site=>({id,object,from,to,price,ticks,previous,upgrade})=>({
    id,object,family:targetFamily(object),from,to,price,ticks,site,previous,upgrade,
  })
  const buildings=[...Object.keys(buildingCosts),'town','capital'].map(id=>{
    const object=structureID(profile,id)
    const from=id==='airfield'?kernel.airfield_stat(1):
      id==='navalYard'?ages.find(({epoch})=>kernel.yard_available(2,epoch,expansion))?.epoch:undefined
    return {id,object,from,family:targetFamily(object),price:buildingCosts[id],next:civic[id]?.next}
  })
  const {list,range,siege,cavalry}=army(profile)
  validateTiers(siege,endEpoch)
  // Each refit is optional. The previous hull remains available until
  // its successor is actually researched, even after an epoch change.
  const fleet=frigates.map(({object,epoch,price,ticks,upgrade},level)=>unit('dock')({
    id:frigateLabels[level].id,object,from:epoch,to:endEpoch,price,ticks,
    previous:frigateLabels[level-1]?.id,upgrade:upgrade??undefined,
  }))
  const subs=hunters.map(({epoch},level)=>{
    const training=hunterOrder(profile,epoch,level)
    const refit=level&&hunterOrder(profile,epoch,level-1,true)
    return unit('navalYard')({...training,id:hunterLabels[level].id,from:epoch,to:endEpoch,
      previous:hunterLabels[level-1]?.id,upgrade:refit?{price:refit.price,ticks:refit.ticks}:undefined})
  })
  const fighters=Array.from({length:6},(_,level)=>{
    const {epoch,object,cost,ticks,upgrade,upgradeTicks}=fighter(level)
    return unit('airfield')({id:'fighter-'+level,object,from:epoch,to:endEpoch,price:{gold:cost,iron:cost},ticks,
      previous:level?'fighter-'+(level-1):undefined,
      upgrade:level?{price:{gold:upgrade,iron:upgrade},ticks:upgradeTicks}:undefined})
  })
  const ferryId=level=>ferryLabels[level].id
  const ferries=Array.from({length:kernel.ferry_count()},(_,level)=>{
    const from=kernel.ferry_epoch(level)
    return {
      id:ferryId(level),object:kernel.ferry_object(level),family:kernel.ferry_family(),
      site:'dock',from,to:endEpoch,price:{wood:kernel.ferry_wood()},ticks:kernel.ferry_ticks(),
      cargo:{hp:kernel.ferry_hp(level),capacity:kernel.ferry_slots(level),speed:kernel.ferry_speed(level)},
      previous:level?ferryId(level-1):undefined,
      upgrade:level?{price:{wood:kernel.ferry_upgrade(from,expansion,level-1)},ticks:kernel.ferry_upgrade_ticks()}:undefined,
    }
  })
  validateTiers([...fleet,...ferries,...subs],endEpoch)
  // The aircraft chain has two consecutive unlocks in XI. The native
  // check_fighters audit allows that pair, unlike the strict tier graph.
  const villager=structureID(profile,'villager')
  return {
    version:8,profile,buildings,ages,refits,
    units:[...list.map(unit('barracks')),...range.map(unit('archery')),...cavalry.map(unit('stable')),...siege.map(unit('siege')),
      ...['priest','prophet'].map(id=>unit('temple')({id,object:structureID(profile,id),
        from:1,to:endEpoch,price:costs[id],ticks:duration[id]})),
      unit('dock')({id:'boat',object:structureID(profile,'boat'),from:2,to:profile==='EE'?14:15,
        price:costs.boat,ticks:duration.boat}),
      ...fleet,...ferries,...subs,...fighters,
      {id:'villager',object:villager,family:targetFamily(villager),site:'town',
        from:1,to:profile==='EE'?14:15,price:costs.villager,ticks:duration.villager}],
    research:technologies.filter(t=>t.epoch<=endEpoch).map(tech=>({
      id:tech.id,site:tech.site,epoch:tech.epoch,price:tech.price,ticks:tech.ticks,
      requires:tech.requires,effect:effect(tech),
    })),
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

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  process.stdout.write(JSON.stringify(['EE','AoC'].map(catalogue)))
