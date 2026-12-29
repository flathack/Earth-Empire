import {kernel} from './kernel.js'
// Cost of entering the target age in standard games, shared by EE and AoC.
// Durations are the database values before the river scenario's time scale.
export const epochs = [null,
  ['Vorzeit','Prehistoric',0,0,120000],
  ['Steinzeit','Stone Age',850,0,125000],
  ['Kupferzeit','Copper Age',750,400,130000],
  ['Bronzezeit','Bronze Age',1000,500,135000],
  ['Frühes Mittelalter','Dark Age',1200,625,140000],
  ['Mittelalter','Middle Ages',1450,725,145000],
  ['Renaissance','Renaissance',1650,825,150000],
  ['Imperialzeitalter','Imperial Age',1750,850,155000],
  ['Industriezeitalter','Industrial Age',1800,900,160000],
  ['Atomzeitalter – Erster Weltkrieg','Atomic Age – World War I',2200,1100,165000],
  ['Atomzeitalter – Zweiter Weltkrieg','Atomic Age – World War II',2250,1150,170000],
  ['Atomzeitalter – Moderne','Atomic Age – Modern',2350,1175,175000],
  ['Digitalzeitalter','Digital Age',2675,1350,180000],
  ['Nanozeitalter','Nano Age',2700,1375,185000],
  ['Weltraumzeitalter','Space Age',3000,1500,190000],
].map(row=>{
  if(!row)return null
  const [de,en,food,gold,ms]=row
  return {de,en,food,gold,iron:gold,ms}
})

export const worldLimits=[100,200,400,800,1200,1600]

const options=new Set(['profile','stock','startEpoch','endEpoch','worldLimit','mapType','seed','terrainKind','mapSize','mapPlayers','terrainVersion','resourceVersion',
  'revealMap','difficulty','moraleMode','speed','lockTeams','lockObservers'])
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
  // Keep the serialized form of earlier river matches unchanged.
  if(input.mapType!=='generated'&&['terrainKind','mapSize','mapPlayers','terrainVersion','resourceVersion'].some(key=>key in input))throw new RangeError('settings')
  if(input.mapType==='generated'){
    const {terrainKind,mapSize,seed,mapPlayers=count,terrainVersion=kernel.terrain_version(),resourceVersion=kernel.resource_version()}=input
    if(!Number.isInteger(terrainKind)||terrainKind<0||terrainKind>6||
       !Number.isInteger(mapSize)||mapSize<0||mapSize>5||
       !Number.isInteger(seed)||seed<0||seed>0xffffffff||
       !Number.isInteger(mapPlayers)||mapPlayers<1||mapPlayers>8||
       count!==undefined&&count!==mapPlayers||
       terrainVersion!==kernel.terrain_version()||resourceVersion!==kernel.resource_version())throw new RangeError('settings')
    Object.assign(settings,{mapType:'generated',terrainKind,mapSize,mapPlayers,seed,terrainVersion,resourceVersion})
  }else if(input.mapType==='plains'){
    if(!Number.isInteger(input.seed)||input.seed<0||input.seed>0xffffffff)throw new RangeError('settings')
    settings.mapType='plains'
    settings.seed=input.seed
  }else if((input.mapType!==undefined&&input.mapType!=='river')||input.seed!==undefined){
    throw new RangeError('settings')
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
  // Direct simulations have no lobby context. The server supplies it for new rooms.
  const context=room??(settings.lockTeams||settings.lockObservers?'lobby':'solo')
  if(!kernel.valid_start(['solo','open','lobby'].indexOf(context),Number(profile==='AoC'),
    Number(stock==='deathmatch'),startEpoch,endEpoch,settings.worldLimit??0,settings.speed??1,
    levels.indexOf(settings.difficulty)+1,modes.indexOf(settings.moraleMode??'scenario'),
    (settings.lockTeams?1:0)|(settings.lockObservers?2:0)))throw new RangeError('settings')
  return settings
}

export function advancement(player,settings){
  if(player.epoch>=(settings?.endEpoch??4))return null
  const {food,gold,iron,ms}=epochs[player.epoch+1]
  return {price:{food,gold,iron},ticks:ms/500,required:2*(1+player.epoch-(settings?.startEpoch??3))}
}
