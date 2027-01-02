import {kernel} from './kernel.js'
// Cost of entering the target age in standard games, shared by EE and AoC.
// Durations are the database values before the river scenario's time scale.
export const epochs = [null,
  ['Vorzeit','Prehistoric'],
  ['Steinzeit','Stone Age'],
  ['Kupferzeit','Copper Age'],
  ['Bronzezeit','Bronze Age'],
  ['Frühes Mittelalter','Dark Age'],
  ['Mittelalter','Middle Ages'],
  ['Renaissance','Renaissance'],
  ['Imperialzeitalter','Imperial Age'],
  ['Industriezeitalter','Industrial Age'],
  ['Atomzeitalter – Erster Weltkrieg','Atomic Age – World War I'],
  ['Atomzeitalter – Zweiter Weltkrieg','Atomic Age – World War II'],
  ['Atomzeitalter – Moderne','Atomic Age – Modern'],
  ['Digitalzeitalter','Digital Age'],
  ['Nanozeitalter','Nano Age'],
  ['Weltraumzeitalter','Space Age'],
].map((row,age)=>{
  if(!row)return null
  const [de,en]=row
  const food=kernel.age_food(age),gold=kernel.age_mineral(age),ms=kernel.age_ms(age)
  return {de,en,food,gold,iron:gold,ms}
})

export const worldLimits=[100,200,400,800,1200,1600]
export const mapShapeCodes=['rectangle','globe']
export function mapShapeOf(settings){
  const code=kernel.resolve_map_shape(settings?.mapShape!==undefined,mapShapeCodes.indexOf(settings?.mapShape))
  return mapShapeCodes[code]??'rectangle'
}

const options=new Set(['profile','stock','startEpoch','endEpoch','worldLimit','mapType','mapShape','seed','terrainKind','mapSize','mapPlayers','terrainVersion','resourceVersion',
  'wonderTarget','wonderSeconds','revealMap','difficulty','moraleMode','speed','lockTeams','lockObservers','civilizations'])
const modes=['scenario','standard','tournament']
const levels=['easy','medium','hard']

export function settingsFor(input={},room,count){
  if(!input||typeof input!=='object'||Array.isArray(input))throw new RangeError('settings')
  if(room&&Object.keys(input).some(key=>!options.has(key)))throw new RangeError('settings')
  const {profile='EE',stock='river',startEpoch=3}=input
  const max=profile==='AoC'?15:14
  const {endEpoch=max}=input
  if(!['EE','AoC'].includes(profile)||!['river','deathmatch'].includes(stock)||
    !Number.isInteger(startEpoch)||!Number.isInteger(endEpoch)||
    startEpoch<1||startEpoch>0xffffffff||endEpoch<1||endEpoch>0xffffffff)throw new RangeError('settings')
  const settings={profile,stock,startEpoch,endEpoch}
  if(input.wonderTarget!==undefined||input.wonderSeconds!==undefined){
    const {wonderTarget,wonderSeconds=300}=input
    if(!Number.isInteger(wonderTarget)||wonderTarget<1||wonderTarget>6||
       ![60,180,300,600].includes(wonderSeconds))throw new RangeError('wonderTarget')
    Object.assign(settings,{wonderTarget,wonderSeconds})
  }
  // Keep the serialized form of earlier river matches unchanged.
  if(input.mapType!=='generated'&&['terrainKind','mapSize','mapPlayers','terrainVersion','resourceVersion'].some(key=>key in input))throw new RangeError('settings')
  if(input.mapType==='generated'){
    const {terrainKind,mapSize,seed,mapPlayers=count,terrainVersion=kernel.terrain_version_for(mapSize),resourceVersion=kernel.resource_version()}=input
    if(!Number.isInteger(terrainKind)||terrainKind<0||terrainKind>6||
       !Number.isInteger(mapSize)||mapSize<0||mapSize>=kernel.terrain_size_count()||
       !Number.isInteger(seed)||seed<0||seed>0xffffffff||
       !Number.isInteger(mapPlayers)||mapPlayers<1||mapPlayers>8||
       count!==undefined&&count!==mapPlayers||
       ![3,kernel.terrain_version(),kernel.terrain_version_for(mapSize)].includes(terrainVersion)&&
         !(mapSize>=8&&[5,6].includes(terrainVersion))||
       resourceVersion!==kernel.resource_version())throw new RangeError('settings')
    Object.assign(settings,{mapType:'generated',terrainKind,mapSize,mapPlayers,seed,terrainVersion,resourceVersion})
  }else if(input.mapType==='plains'){
    if(!Number.isInteger(input.seed)||input.seed<0||input.seed>0xffffffff)throw new RangeError('settings')
    settings.mapType='plains'
    settings.seed=input.seed
  }else if((input.mapType!==undefined&&input.mapType!=='river')||input.seed!==undefined){
    throw new RangeError('settings')
  }
  if(input.mapShape!==undefined){
    const shapeCode=typeof input.mapShape==='string'?mapShapeCodes.indexOf(input.mapShape):-1
    const kindCode=settings.mapType==='generated'?2:settings.mapType==='plains'?1:0
    if(shapeCode<0||!kernel.valid_map_shape(shapeCode,kindCode,true))throw new RangeError('mapShape')
    settings.mapShape=input.mapShape
  }
  if(input.revealMap!==undefined){
    if(typeof input.revealMap!=='boolean')throw new RangeError('settings')
    if(input.revealMap)settings.revealMap=true
  }
  if(input.difficulty!==undefined){
    if(!levels.includes(input.difficulty))throw new RangeError('difficulty')
    settings.difficulty=input.difficulty
  }
  if(input.moraleMode!==undefined){
    if(!modes.includes(input.moraleMode))throw new RangeError('moraleMode')
    settings.moraleMode=input.moraleMode
  }
  if(input.worldLimit!==undefined){
    if(!worldLimits.includes(input.worldLimit))throw new RangeError('worldLimit')
    settings.worldLimit=input.worldLimit
  }
  if(input.speed!==undefined){
    if(!Number.isFinite(input.speed))throw new RangeError('speed')
    settings.speed=input.speed
  }
  for(const key of ['lockTeams','lockObservers']){
    if(input[key]===undefined)continue
    if(typeof input[key]!=='boolean')throw new RangeError(key)
    if(input[key])settings[key]=true
  }
  if(input.civilizations!==undefined){
    if(room&&room!=='lobby'||!['preset','custom'].includes(input.civilizations))throw new RangeError('civilizations')
    settings.civilizations=input.civilizations
  }
  // Direct simulations have no lobby context. The server supplies it for new rooms.
  const context=room??(settings.lockTeams||settings.lockObservers?'lobby':'solo')
  if(!kernel.valid_start(['solo','open','lobby'].indexOf(context),Number(profile==='AoC'),
    Number(stock==='deathmatch'),startEpoch,endEpoch,settings.worldLimit??0,settings.speed??1,
    levels.indexOf(settings.difficulty)+1,modes.indexOf(settings.moraleMode??'scenario'),
    (settings.lockTeams?1:0)|(settings.lockObservers?2:0)))throw new RangeError('settings')
  return settings
}

export function advancement(player,settings){
  const required=kernel.age_required(settings?.startEpoch??3,player.epoch,settings?.endEpoch??4,settings?.profile==='AoC')
  if(!required)return null
  const {food,gold,iron,ms}=epochs[player.epoch+1]
  return {price:{food,gold,iron},ticks:ms/500,required}
}

export function ageOrder(length,queued,built,next,priority=true){
  const slot=kernel.age_slot(length,priority,queued,built,next?.required??0)
  return slot<0?{reason:['queue','queued','prerequisite'][-slot-1]}:{slot}
}
