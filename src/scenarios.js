import {checkScenario,scenarioSettings,scenarioEvents} from '../web/scenarios.js'
import {footprint} from '../web/construction.js'
import {landPoint} from '../web/terrain-rules.js'
import {catalogue,defaultTroop} from '../web/army.js'
import {technologies} from '../web/research.js'
import {levels} from '../web/attributes.js'
import {equip} from './army.js'
import {population} from '../web/population.js'

function add(game,spawn,kind,side,x,z){
  if(kind==='consul'){
    const hero=spawn(game,'soldier',side,x,z)
    equip(hero,catalogue('AoC').byId.get('caesar'))
    game.mission.consul=hero.id
    return
  }
  const unit=spawn(game,kind,side,x,z)
  if(kind==='soldier'){
    const p=game.players[side],profile=game.settings.profile
    const type=defaultTroop(profile,p)
    equip(unit,type,levels(profile,p,type),p)
  }
}

export function startScenario(game,script,spawn){
  game.scenario=script.version
  game.mission={script,history:script.rules.map(()=>[0,0])}
  script.players.forEach(({food,wood,gold,iron},i)=>{
    Object.assign(game.players[i],{food,wood,
      ...(script.version>=3&&gold!==undefined?{gold}:{}),
      ...(script.version>=3&&iron!==undefined?{iron}:{})})
  })
  if(script.version>=2)game.mission.opponents=[]
  for(const {kind,side,x,z} of script.objects){
    if(script.version>=2&&side===1)game.mission.opponents.push(game.nextId)
    add(game,spawn,kind,side,x,z)
  }
}

export function validScenario({game,solo,replay}){
  const start=replay?.initial?.game
  if(!game.scenario)return game.mission===undefined&&start?.mission===undefined
  if(!solo||!start||!game.mission||!start.mission||game.players.length!==2)return false
  const {script}=game.mission
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
  try{
    checkScenario(script)
    if(script.version!==game.scenario)return false
    if(game.scenario>=2){
      const ids=start.mission.opponents
      const first=start.nextId-script.objects.length
      if(!same(ids,script.objects.flatMap((o,i)=>o.side===1?[first+i]:[]))||!same(ids,game.mission.opponents))return false
    }
    if(!same(script,start.mission.script)||!same(scenarioSettings(script,start.settings.terrainVersion),game.settings))return false
    for(const state of [start,game]){
      const {history,message,camera,consul}=state.mission
      if(script.version===4){
        const id=start.nextId-script.objects.length+script.objects.findIndex(o=>o.kind==='consul')
        if(consul!==id||state.heroes!==undefined)return false
        const units=state.entities.flatMap(e=>[e,...(e.passengers??[])]).filter(e=>e.id===id)
        if(units.length>1||state===start&&!units.length||units.some(e=>e.unit!=='caesar'))return false
      }else if(consul!==undefined)return false
      if(!Array.isArray(history)||history.length!==script.rules.length)return false
      for(const [i,pair] of history.entries()){
        if(!Array.isArray(pair)||pair.length!==2||!pair.every(Number.isSafeInteger))return false
        const [count,last]=pair,r=script.rules[i]
        if(count<0||count>r.count||last>state.tick||(count===0?last!==0:last<r.at+(count-1)*r.period))return false
      }
      for(const [kind,event] of Object.entries({message,camera})){
        if(event===undefined)continue
        if(!Number.isInteger(event.id)||script.rules[event.id]?.then!==kind||
           history[event.id][1]!==event.tick||!event.tick)return false
      }
    }
    return true
  }catch{return false}
}

// Search from the requested centre outwards. A blocked or full army
// retries next tick without consuming a scheduled reinforcement.
function reinforce(game,spawn,side,area){
  if(population(game,side).free<1)return false
  for(let i=0;i<33;i++){
    const d=i===0?0:Math.min(area.r,1+Math.floor((i-1)/8))
    const x=area.x+d*Math.cos(i*Math.PI/4),z=area.z+d*Math.sin(i*Math.PI/4)
    if(!landPoint(game.settings,x,z,.35)||game.entities.some(e=>Math.hypot(x-e.x,z-e.z)<footprint(e)+.35))continue
    add(game,spawn,'soldier',side,x,z)
    return true
  }
  return false
}
const counter={soldier:'soldiers',barracks:'barracks',temple:'temples',hospital:'hospitals',granary:'granaries'}
const expansionCounter={priest:'priests',prophet:'prophets',university:'universities',dock:'docks',boat:'boats'}
const expansionTechs=new Set(['priestHp5','prophetHp4'])
export function advanceScenario(game,spawn){
  const m=game.mission,{script,history}=m
  const {food,wood}=game.players[0]
  const frame={tick:game.tick,history,food,wood,units:[],citizens:0,houses:0}
  if(game.scenario>=2){
    Object.assign(frame,{soldiers:0,barracks:0,temples:0,hospitals:0,granaries:0,
      research:game.players[0].tech.length-technologies.filter(t=>!t.fortRank&&t.epoch<script.age).length,
      defeated:m.opponents.filter(id=>!game.entities.some(e=>e.id===id&&e.owner===1||e.passengers?.some(p=>p.id===id&&p.owner===1))).length})
  }
  if(game.scenario>=3){
    Object.assign(frame,{priests:0,prophets:0,universities:0,docks:0,boats:0,
      expansionTech:game.players[0].tech.filter(id=>expansionTechs.has(id)).length})
  }
  for(const e of game.entities){
    if(e.owner<0||e.buildLeft||e.planned)continue
    if(game.scenario>=2&&e.owner===0){
      const key=counter[e.type]
      if(key)frame[key]++
    }
    if(game.scenario>=3&&e.owner===0){
      const key=expansionCounter[e.type]
      if(key)frame[key]++
    }
    if(e.owner===0&&e.type==='house')frame.houses++
    if(e.owner===0&&e.type==='villager')frame.citizens++
    if(['soldier','villager','prophet','priest','boat'].includes(e.type))frame.units.push([e.owner,e.x,e.z])
  }
  const bits=scenarioEvents(script,frame)
  for(const [id,r] of script.rules.entries()){
    if(!(bits&(1<<id)))continue
    if(r.then==='raid'||r.then==='reinforce'){
      const area=script.areas.find(a=>a.id===r.target)
      if(!reinforce(game,spawn,r.then==='raid'?1:0,area))continue
    }
    history[id]=[history[id][0]+1,game.tick]
    if(r.then==='message'||r.then==='camera')m[r.then]={id,tick:game.tick}
    if(['food','wood','gold','iron'].includes(r.then))game.players[0][r.then]+=r.value
    if(r.then==='victory'||r.then==='defeat'){
      game.winner=r.then==='victory'?0:1
      break
    }
  }
}

export function objective({script,message,camera,history,consul}){
  const {title,objective,players,areas,rules}=script
  const point=camera&&areas.find(a=>a.id===rules[camera.id].target)
  return {title,objective,...(consul?{consul,version:script.version}:{}),players:players.map(p=>p.name),
    ...(script.version>=2?{goals:rules.flatMap((r,i)=>r.then==='goal'?[{text:r.text,done:!!history[i][0]}]:[]),
      deadline:rules.find(r=>r.when==='time'&&r.then==='defeat')?.at}:{}),
    ...(message?{message:{tick:message.tick,text:rules[message.id].text}}:{}),
    ...(point?{camera:{tick:camera.tick,x:point.x,z:point.z,r:point.r}}:{})}
}
