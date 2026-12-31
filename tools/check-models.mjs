import {cavalry} from '../web/stable.js'
// Static model and state inventory for every catalogue object ID. The
// inventory describes the project assets currently shipped with the client
// and reports gaps against the complete per-epoch state set.
import {pathToFileURL} from 'node:url'
import {catalogue} from './catalogue.mjs'
import {fighter} from '../web/aviation.js'
import {kernel} from '../web/kernel.js'
import {frigateLabels} from '../web/frigate-labels.js'
import {hunterLabels} from '../web/portraits.js'
import {siegeById} from '../web/siege.js'
import {hasDamageSmoke} from '../web/damage-fx.js'
import {wonderTypes} from '../web/wonders.js'
import {hasRuin} from '../web/ruins.js'

export const INVENTORY_VERSION=2

const families={
  fort:{
    builder:'fortModel',module:'web/fort-model.js',epochAware:true,
    materials:['Rust limestone albedo, normal, occlusion and roughness with vertex colours and dyed banners','castShadow/receiveShadow'],
    animations:['build-rise'],
    states:['planned','building','complete','damaged','destroyed'],
  },
  wonder:{
    builder:'wonderModel',module:'web/wonder-models.js',epochAware:true,
    materials:['PBR clay/wood/reed maps with normal maps','vertex-coloured bronze and team cloth','castShadow/receiveShadow'],
    animations:['build-progress'],
    states:['planned','building','complete','damaged','destroyed'],
  },
  temple:{
    builder:'templeModel',module:'web/temple.js',epochAware:true,
    materials:['PBR clay/wood/reed maps with vertex colours and team cloth','castShadow/receiveShadow'],
    animations:['build-drop'],
    states:['planned','building','complete','damaged','destroyed'],
  },
  hospital:{
    builder:'hospitalModel',module:'web/hospital.js',epochAware:true,
    materials:['PBR clay/wood/reed maps with vertex colours and team cloth','castShadow/receiveShadow'],
    animations:['build-drop'],
    states:['planned','building','complete','damaged','destroyed'],
  },
  university:{
    builder:'universityModel',module:'web/university.js',epochAware:true,
    materials:['PBR clay/wood maps with vertex colours, metal batch and team cloth','castShadow/receiveShadow'],
    animations:['build-phases'],
    states:['planned','building','complete','damaged','destroyed'],
  },
  house:{
    builder:'houseModel',module:'web/house.js',epochAware:true,
    materials:['PBR clay/wood/reed maps with vertex colours and dyed timber','castShadow/receiveShadow'],
    animations:['build-drop'],
    states:['planned','building','complete','damaged','destroyed'],
  },
  civic:{
    builder:'civicModel',module:'web/civic-models.js',epochAware:true,
    materials:['lodge PBR material','PBR clay/wood/reed batches with team banners and bronze','castShadow/receiveShadow'],
    animations:['build-drop'],
    states:['planned','building','complete','damaged','destroyed'],
  },
  stable:{
    builder:'stableModel',module:'web/stable-model.js',epochAware:true,
    materials:['timber, clay, team cloth and tack','castShadow/receiveShadow'],
    animations:['build-phases'],states:['planned','building','complete','damaged','destroyed'],
  },
  workshop:{
    builder:'siegeWorkshopModel',module:'web/siege-workshop.js',epochAware:true,
    variants:['timber','medieval','foundry','industrial','assembly','future'],
    materials:['wood and clay surface maps, steel PBR, glazing, work lights and team cloth','castShadow/receiveShadow'],
    animations:['build-phases'],
    states:['planned','building','complete','damaged','destroyed'],
  },
  'siege-tower':{
    builder:'siegeTowerModel',module:'web/siege-tower-model.js',epochAware:true,deathAware:true,
    materials:['timber, iron, rope and team paint','castShadow/receiveShadow'],
    animations:['roll','bridge','death'],states:['complete','damaged','destroyed'],
    variants:['siege-tower','heavy-siege-tower'],
  },
  ram:{
    builder:'ramModel',module:'web/ram-model.js',epochAware:true,deathAware:true,
    materials:['wood and leather surface maps, bronze, iron and team paint','castShadow/receiveShadow'],
    animations:['roll','walk','grip','strike','splinters','death'],
    states:['complete','damaged','destroyed'],
    variants:['ram','heavy-ram'],
  },
  'stone-launcher':{
    builder:'launcherModel',module:'web/launcher-model.js',epochAware:true,deathAware:true,
    materials:['wood and leather surface maps, bronze, iron, stone and team paint','castShadow/receiveShadow'],
    animations:['roll','fire','reload','death'],
    states:['complete','damaged','destroyed'],
    variants:['catapult','trebuchet','stone-thrower','ballista'],
  },
  'field-gun':{
    builder:'gunModel',module:'web/gun-model.js',epochAware:true,deathAware:true,
    materials:['wood, leather, bronze, iron, steel, rubber, painted steel and team colour','castShadow/receiveShadow'],
    animations:['roll','fire','reload','death'],
    states:['complete','damaged','destroyed'],
    variants:['basilisk','serpentine','howitzer','paladin','culverin','bronze-cannon','bombard',
      'artillery','colossus','at-57','at-120','thor','hercules'],
  },
  lodge:{
    builder:'lodgeModel',module:'web/lodges.js',epochAware:true,
    materials:['lodge PBR material, team banner and Rust sandstone on medieval town and barracks','castShadow/receiveShadow'],
    animations:['build-drop'],
    states:['planned','building','complete','damaged','destroyed'],
  },
  farm:{
    builder:'farmModel',module:'web/farm.js',epochAware:true,
    materials:['DataTexture map/bumpMap MeshStandardMaterial with vertex colours','castShadow/receiveShadow'],
    animations:['build-drop'],
    states:['planned','building','complete','damaged','destroyed'],
  },
  airfield:{
    builder:'airfieldModel',module:'web/airfield.js',epochAware:true,
    materials:['corrugated zinc normal map, glazed control tower, runway and team markings','castShadow/receiveShadow'],
    animations:['build-progress'],
    states:['planned','building','complete','damaged','destroyed'],
  },
  navalYard:{
    builder:'navalYardModel',module:'web/naval-yard.js',epochAware:true,
    materials:['brick and zinc relief with normal maps, steel and team paint','castShadow/receiveShadow'],
    animations:['dock-progress'],
    states:['planned','building','complete','damaged','destroyed'],
  },
  dock:{
    builder:"fishingModel('dock')",module:'web/fishing.js',epochAware:true,
    materials:['MeshStandardMaterial wood/reed/rope vertex colours with team stripe','castShadow/receiveShadow'],
    animations:['dock-progress'],
    states:['planned','building','complete','damaged','destroyed'],
  },
  vessel:{
    builder:"fishingModel('boat')",module:'web/fishing.js',epochAware:true,refitAware:true,wreckAware:true,
    materials:['MeshStandardMaterial wood/reed/cloth vertex colours with team stripe','castShadow/receiveShadow'],
    animations:['bob'],
    states:['complete','damaged','destroyed'],
    variants:['fishing','refit-levels-0-4'],
  },
  hunter:{
    builder:'hunterModel',module:'web/hunter-model.js',epochAware:true,refitAware:true,
    wreckBuilder:'hunterWreck',wreckModule:'web/hunter-model.js',
    materials:['vertex-coloured steel, bronze, team paint and foam','castShadow/receiveShadow'],
    animations:['bob','periscope','propeller','wake','sink'],states:['complete','damaged','destroyed'],
    variants:['near','far'],
  },
  transport:{
    builder:'fishingModel',module:'web/fishing.js',epochAware:true,refitAware:true,
    wreckBuilder:'wreckModel',wreckModule:'web/wrecks.js',
    materials:['MeshStandardMaterial timber, cloth, rope, metal and team paint','castShadow/receiveShadow'],
    animations:['bob'],states:['complete','damaged','destroyed'],
    variants:['ancient','medieval','industrial','modern'],
  },
  person:{
    builder:'person',module:'web/people.js',epochAware:true,deathAware:true,mountAware:true,
    materials:['articulated rig with garment surface controls for cloth, leather, skin and metal'],
    animations:['idle','walk','work','attack','death'],
    states:['complete','damaged','destroyed'],
  },
}

const buildingFamilies={
  wall:'fort',gate:'fort',tower:'fort',
  babel:'wonder',ishtar:'wonder',zeus:'wonder',alexandria:'wonder',pharos:'wonder',colosseum:'wonder',
  dock:'dock',navalYard:'navalYard',airfield:'airfield',house:'house',settlement:'civic',capital:'civic',
  barracks:'lodge',archery:'lodge',stable:'stable',siege:'workshop',town:'lodge',
  farm:'farm',granary:'farm',
  temple:'temple',hospital:'hospital',university:'university',
}

const fighterLevels=new Map(Array.from({length:6},(_,level)=>[fighter(level).object,level]))
const hunterLevels=new Map(hunterLabels.map(({id},level)=>[id,level]))
const ferryLevels=new Map(Array.from({length:kernel.ferry_count()},(_,level)=>[kernel.ferry_object(level),level]))
const mounted=new Set([...cavalry.map(u=>u.id),'elephant-archer','chariot-archer','cavalry-archer'])

function buildingEpochs(profile){
  const max=profile==='AoC'?15:14
  return {
    wall:[3,max],gate:[3,max],tower:[1,max],
    ...Object.fromEntries(wonderTypes.map(type=>[type,[3,max]])),
    dock:[2,max],house:[1,max],settlement:[1,max],capital:[1,max],
    barracks:[1,max],archery:[2,6],stable:[3,9],siege:[4,max],town:[1,max],
    farm:[3,max],granary:[3,max],temple:[1,max],hospital:[3,max],university:[3,max],
  }
}

// The training command stays warRaft. The renderer selects a living
// hull and its wreck by fleet level, independent of civilian refits.
function warship(level){
  const raft=level<=1
  const animations=['bob','sink']
  if(level<=4)animations.push('slinger')
  else animations.push('deck-watch')
  if(!raft)animations.push(level<=4?'oars':level<=7?'ensign':'fore-gun')
  return {
    builder:raft?'warRaft':'frigate',module:raft?'web/war-raft.js':'web/frigate-model.js',
    wreckBuilder:raft?'raftWreck':'frigateWreck',wreckModule:raft?'web/raft-wreck.js':'web/frigate-wreck.js',
    epochAware:true,refitAware:true,
    materials:[level>=8?'steel and team paint':'wood, rope, cloth and team paint','castShadow/receiveShadow'],
    animations,states:['complete','damaged','destroyed'],
  }
}

function unitFamily(unit){
  if(unit.id==='boat')return 'vessel'
  if(unit.site==='airfield')return fighterLevels.has(unit.object)?'fighter':undefined
  if(unit.site==='navalYard')return hunterLevels.has(unit.id)?'hunter':undefined
  if(unit.site==='dock')return unit.cargo&&ferryLevels.has(unit.object)?'transport':undefined
  if(unit.site==='siege')return siegeById.get(unit.id)?.gear
  return 'person'
}

function fighterModelInfo(level){
  return {
    builder:'fighterModel',module:'web/fighter-model.js',epochAware:true,
    materials:['painted airframe, metal, cockpit and team markings'],
    animations:['flight','bank','tracer','impact','damage-smoke',...(level<3?['propeller']:[])],states:['complete','damaged'],
  }
}

function transportModel(level){
  const base=families.transport
  if(!level)return base
  const motion=[null,'port-oars','port-oars','ensign','cargo-hook','radar'][level]
  return {...base,builder:'ferry',module:'web/ferry-model.js',
    wreckBuilder:'ferryWreck',wreckModule:'web/ferry-wreck.js',
    animations:['bob',motion,'sink'],variants:['near','far']}
}

function entries(profile){
  const cat=catalogue(profile),max=profile==='AoC'?15:14,errors=[]
  const result=[]
  const add=(entry)=>{
    const meta=entry.fighterLevel!==undefined?fighterModelInfo(entry.fighterLevel):
      entry.ferryLevel!==undefined?transportModel(entry.ferryLevel):
      entry.frigateLevel===undefined?families[entry.family]:warship(entry.frigateLevel)
    if(!meta){errors.push(`Unknown model family ${entry.family} for ${entry.kind} ${entry.id}`);return}
    const missing=[]
    if(entry.epochs.length>1&&!meta.epochAware)missing.push('epoch-variants')
    if(entry.kind==='building'){
      if(!hasDamageSmoke(entry.id))missing.push('damage-smoke')
      if(!hasRuin(entry.id))missing.push('ruin-model')
    }else if(entry.family==='transport'||entry.family==='vessel'||entry.family==='hunter'||entry.frigateLevel!==undefined){
      if(!meta.wreckAware&&!(meta.wreckBuilder&&meta.wreckModule))missing.push('wreck-model')
      if(!meta.refitAware)missing.push('upgrade-variants')
    }else{
      if(!meta.deathAware)missing.push('death-animation')
      if(mounted.has(entry.id)&&!meta.mountAware)missing.push('mount-model')
    }
    result.push({...entry,builder:meta.builder,module:meta.module,
      materials:meta.materials,animations:meta.animations,states:meta.states,
      ...(meta.wreckBuilder?{wreckBuilder:meta.wreckBuilder,wreckModule:meta.wreckModule}:{}),
      ...(meta.variants?{variants:meta.variants}:{}),missing})
  }
  const spans=buildingEpochs(profile)
  for(const b of cat.buildings){
    const family=buildingFamilies[b.id]
    if(!family){errors.push(`Unmapped building ${b.id}`);continue}
    const [from,to]=spans[b.id]??[b.from??1,max]
    add({kind:'building',id:b.id,object:b.object,family,
      epochs:Array.from({length:to-from+1},(_,i)=>from+i)})
  }
  for(const u of cat.units){
    const level=frigateLabels.findIndex(hull=>hull.id===u.id)
    const family=level<0?unitFamily(u):level<=1?'war-raft':'frigate'
    const ferryLevel=family==='transport'?ferryLevels.get(u.object):undefined
    add({kind:'unit',id:u.id,object:u.object,family,site:u.site,from:u.from,to:u.to,
      ...(ferryLevel===undefined?{}:{ferryLevel}),
      ...(family==='fighter'?{fighterLevel:fighterLevels.get(u.object)}:{}),
      ...(family==='hunter'?{hunterLevel:hunterLevels.get(u.id)}:{}),
      ...(level<0?{}:{frigateLevel:level}),
      epochs:Array.from({length:u.to-u.from+1},(_,i)=>u.from+i)})
  }
  for(const [i,refit] of cat.refits.entries()){
    add({kind:'unit',id:`boat-refit-${i+1}`,object:refit.object,family:'vessel',site:'dock',
      from:refit.from,to:max,refit:true,
      epochs:Array.from({length:max-refit.from+1},(_,e)=>refit.from+e)})
  }
  return {result,errors,max}
}

export function inventory(profile){
  if(profile!=='EE'&&profile!=='AoC')throw new RangeError('profile')
  const {result,errors,max}=entries(profile)
  const byEpoch={}
  for(let epoch=1;epoch<=max;epoch++)byEpoch[epoch]=[]
  for(const entry of result){
    for(const epoch of entry.epochs){
      byEpoch[epoch].push({kind:entry.kind,id:entry.id,object:entry.object,family:entry.family})
    }
  }
  for(const epoch of Object.keys(byEpoch))byEpoch[epoch].sort((a,b)=>a.kind.localeCompare(b.kind)||a.object-b.object||a.id.localeCompare(b.id))
  const missing={}
  for(const entry of result)for(const gap of entry.missing)missing[gap]=(missing[gap]??0)+1
  const familyCounts={}
  for(const entry of result)familyCounts[entry.family]=(familyCounts[entry.family]??0)+1
  return {version:INVENTORY_VERSION,profile,maxEpoch:max,
    objects:result,epochs:byEpoch,errors,missing,familyCounts,
    summary:{objects:result.length,buildings:result.filter(e=>e.kind==='building').length,
      units:result.filter(e=>e.kind==='unit').length,
      rows:result.reduce((n,e)=>n+e.epochs.length,0)}}
}

export function report(profile){
  const value=inventory(profile)
  const lines=[`${profile}: ${value.summary.objects} objects, ${value.summary.buildings} buildings, ${value.summary.units} units, ${value.summary.rows} epoch rows`]
  lines.push('  families: '+Object.entries(value.familyCounts).map(([k,v])=>`${k}=${v}`).join(', '))
  const gaps=Object.entries(value.missing).sort().map(([k,v])=>`${k}=${v}`)
  lines.push('  missing: '+(gaps.length?gaps.join(', '):'none'))
  for(const entry of value.objects){
    if(entry.missing.length)lines.push(`    ${entry.kind} ${entry.id} (object ${entry.object}, epochs ${entry.epochs.join(',')}): ${entry.missing.join(', ')}`)
  }
  for(const error of value.errors)lines.push('  ERROR: '+error)
  return lines.join('\n')
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const json=process.argv.includes('--json')
  const values=['EE','AoC'].map(inventory)
  if(json)process.stdout.write(JSON.stringify(values,null,2)+'\n')
  else process.stdout.write(values.map(v=>report(v.profile)).join('\n')+'\n')
  if(values.some(v=>v.errors.length))process.exitCode=1
}
