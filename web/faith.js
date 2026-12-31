import {remainingSeconds} from './hud-time.js'
import {buildings} from './construction.js'
import {isFort} from './forts.js'
import {isTown} from './civic.js'
import {worldSize,landPoint,boatPoint,isGenerated} from './terrain-rules.js'
import {faithStat,faithTraining,highWord,thirdWord} from './civilizations.js'
import {kernel} from './kernel.js'

const lines=[
  ['prophetHp','Standhaftigkeit','Fortitude'],
  ['prophetSpeed','Pilgerwege','Pilgrim roads'],
  ['prophetRange','Weitsicht','Foresight'],
  ['templeWard','Zuflucht','Sanctuary'],
  ['priestHp','Fasten','Fasting'],
  ['priestSpeed','Wanderpredigt','Itinerant ministry'],
  ['conversionRange','Redekunst','Oratory'],
  ['conversionTarget','Priester bekehren','Convert priests'],
  ['conversionCooldown','Besinnung','Contemplation'],
]
export const specialists={
  priest:{de:'Priester',en:'Priest',price:{food:50,gold:125},ticks:90},
  prophet:{de:'Prophet',en:'Prophet',price:{food:200,gold:200},ticks:100},
}
export const specialist=type=>type==='priest'||type==='prophet'
export const templeTraining=(p,type)=>faithTraining(p,type,specialists[type])
export const templeResearch=[]
const chains=new Map()
for(const [line,[effect,de,en]] of lines.entries()){
  const ids=[]
  for(let rank=1;kernel.faith_epoch(line,rank);rank++){
    const id=effect+rank
    const names=effect==='conversionTarget'?
      (rank===1?{de,en}:{de:'Gebäude bekehren',en:'Convert buildings'}):
      {de:de+' '+rank,en:en+' '+rank}
    const price={}
    for(const [field,key] of ['food','gold'].entries()){
      const amount=kernel.faith_cost(line,rank,field)
      if(amount)price[key]=amount
    }
    templeResearch.push({id,site:'temple',...names,[effect]:rank,epoch:kernel.faith_epoch(line,rank),
      requires:kernel.faith_linked(line,rank)?ids.at(-1):undefined,
      price,ticks:kernel.faith_ticks()})
    ids.push(id)
  }
  chains.set(effect,ids)
}
export const faithRank=(p,line)=>1+chains.get(line).findLastIndex(id=>p?.tech?.includes(id))
export const faithHealth=(p,type,rank=faithRank(p,type+'Hp'))=>faithStat(p,type,1,kernel.faith_hp(type==='prophet',rank))
export function faithSpeed(p,type,rank=faithRank(p,type+'Speed')){
  const mask=p?.civilization?.mask
  return kernel.land_faith_speed(type==='prophet',rank,highWord(mask),thirdWord(mask))
}
export const faithRange=(p,type,rank=faithRank(p,type==='prophet'?'prophetRange':'conversionRange'))=>
  faithStat(p,type,3,kernel.faith_range(type==='prophet',rank))
export const rangeLabel=(p,type,rank)=>Number(faithRange(p,type,rank).toFixed(1))+' m'
export const templeRadius=p=>kernel.temple_radius(faithRank(p,'templeWard'))
export const near=(a,b,r)=>!!kernel.faith_near(a.x-b.x,a.z-b.z,r)
export const disasters=['storm','quake','hurricane','volcano','malaria','plague']
export const patterns=Object.fromEntries(disasters.map(kind=>{
  const [cost,radius,pulses,damage]=[0,1,2,3].map(i=>kernel.disaster_stat(disasters.indexOf(kind),i))
  return [kind,{cost,radius,pulses,damage}]
}))
export function volcanoImpact(settings,field){
  const half=worldSize(settings)/2
  return {x:kernel.volcano_impact(field.left,0,field.x,half),z:kernel.volcano_impact(field.left,1,field.z,half)}
}
export function faithLabel(t,lang,p){
  if(t.templeWard)return (lang==='de'?'Schutzradius ':'Protection radius ')+kernel.temple_radius(t.templeWard)+' m'
  if(t.conversionTarget)return t[lang]
  if(t.conversionCooldown)return (lang==='de'?'Erholung ':'Recovery ')+kernel.faith_recovery(false,true)/10+' s'
  const prophet=!!(t.prophetHp||t.prophetSpeed||t.prophetRange)
  const type=prophet?'prophet':'priest'
  const name=specialists[type][lang]+' · '
  if(t.prophetHp===4)return name+faithHealth(p,type,4)+(lang==='de'?' TP · +3 Energie/s':' HP · +3 energy/s')
  if(t.prophetHp||t.priestHp)return name+faithHealth(p,type,t.prophetHp||t.priestHp)+(lang==='de'?' TP':' HP')
  if(t.prophetSpeed||t.priestSpeed)return name+(10*faithSpeed(p,type,t.prophetSpeed||t.priestSpeed)).toFixed(1)+' m/s'
  return name+rangeLabel(p,type,t.prophetRange||t.conversionRange)
}

export const hurricaneOf=(game,unit)=>unit?.type==='prophet'&&game.disasters?.find(
  f=>f.kind==='hurricane'&&f.caster===unit.id&&(f.owner===undefined||f.owner===unit.owner))

export function waterCourse(game,field,point){
  if(!validCentre(game,point,'hurricane'))return false
  return isGenerated(game.settings)?!!kernel.terrain_segment(field.x,field.z,point.x,point.z,true):
    Math.sign(field.x)===Math.sign(point.x)
}

export const targetedSpell=(game,kind)=>!!kernel.targeted_spell(game.faith,disasters.indexOf(kind))
export function fireClass(e){
  if(!(e?.hp>0)||e.owner<0||e.remembered||e.planned||e.type==='temple')return 0
  if(e.type==='boat')return 3
  return !isFort(e.type)&&(Object.hasOwn(buildings,e.type)||isTown(e.type))?1:0
}
export const statusSpell=kind=>kind==='malaria'||kind==='plague'
export const susceptible=e=>e?.hp>0&&e.owner>=0&&!e.remembered&&!e.cyber&&
  ['villager','soldier','dog','priest','prophet'].includes(e.type)
export const activeTemple=e=>e.type==='temple'&&e.hp>0&&!e.buildLeft&&!e.planned&&!e.remembered

// A projected view contains current contacts and remembered buildings. On
// the full server state only the issuing seat's wards are public by default.
export function wardAt(game,owner,point,visible,resolving=false){
  if(!(game.faith>=8)||!Number.isFinite(point?.x)||!Number.isFinite(point.z))return false
  return game.entities.some(w=>activeTemple(w)&&kernel.temple_blocks(
    point.x-w.x,point.z-w.z,faithRank(game.players[w.owner],'templeWard'),
    w.owner===owner,visible?visible(w):!!game.vision,resolving))
}

export function invocationTarget(game,unit,point,kind=point.kind){
  if(kind==='storm'&&game.faith>=7&&(!fireClass(point)||point.burning))return false
  if(kind==='plague'&&(!susceptible(point)||point.affliction?.kind==='plague'))return false
  const field=kind==='hurricane'&&hurricaneOf(game,unit)
  if(field)return waterCourse(game,field,point)
  return unit?.type==='prophet'&&validCentre(game,point,kind)&&
    near(unit,point,faithRange(game.players[unit.owner],unit.type))&&!wardAt(game,unit.owner,point)
}

// Training can stall at a blocked exit. Only preceding research has
// a predictable completion time. Read the selected owner's queues only.
export function fortitudeDelay(game,owner){
  if(game.settings?.profile!=='AoC'||game.players[owner]?.epoch!==15)return 0
  for(const site of game.entities){
    if(site.owner!==owner||site.type!=='temple'||!site.hp||!site.queue?.length)continue
    let delay=0
    for(const job of site.queue){
      if(specialist(job.kind))break
      delay+=job.left
      if(job.kind==='prophetHp4')return delay
    }
  }
  return 0
}

export function invocationStatus(player,unit,kind,tick,lang,researchLeft=0,rate=1){
  const f=patterns[kind]
  const wait=kernel.invocation_wait_with_research(unit.power,faithRank(player,'prophetHp'),unit.cooldown,tick,disasters.indexOf(kind),researchLeft)
  const missing=Math.max(0,f.cost-unit.power)
  const de=lang==='de'
  const reason=[
    missing?(de?'Fehlende Energie ':'Missing energy ')+missing:'',
    wait?(de?'Bereit in ':'Ready in ')+remainingSeconds(wait,rate)+' s':''
  ].filter(Boolean).join(' · ')
  const title=[reason,(de?'Reichweite ':'Range ')+rangeLabel(player,'prophet'),
    'Radius '+f.radius+' m',kind==='volcano'?(de?'Einschlag ':'Impact ')+kernel.disaster_stat(3,4)+' m':'',f.pulses+' × '+f.damage+(kind==='plague'?'%':'')+(de?' Schaden':' damage')].filter(Boolean).join(' · ')
  return {wait,reason,title}
}

export function validCentre(game,{x,z,kind},effect=kind){
  const limit=worldSize(game.settings)/2
  return Number.isFinite(x)&&Number.isFinite(z)&&Math.abs(x)<=limit&&Math.abs(z)<=limit&&
    (!statusSpell(effect)||game.faith>=6&&(effect==='plague'||landPoint(game.settings,x,z)))&&
    (effect!=='volcano'||game.faith>=5)&&
    (effect!=='hurricane'||game.faith>=4&&boatPoint(game.settings,x,z))&&
    (game.faith<3||effect!=='quake'||landPoint(game.settings,x,z))
}
