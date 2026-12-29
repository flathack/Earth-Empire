import {checkScenario,scenarioSettings,scenarioEvents} from '../web/scenarios.js'
import {footprint} from '../web/construction.js'
import {landPoint} from '../web/terrain-rules.js'
import {defaultTroop} from '../web/army.js'
import {levels} from '../web/attributes.js'
import {equip} from './army.js'
import {population} from '../web/population.js'

function add(game,spawn,kind,side,x,z){
  const unit=spawn(game,kind,side,x,z)
  if(kind==='soldier'){
    const p=game.players[side],profile=game.settings.profile
    const type=defaultTroop(profile,p)
    equip(unit,type,levels(profile,p,type))
  }
}

export function startScenario(game,script,spawn){
  game.scenario=1
  game.mission={script,history:script.rules.map(()=>[0,0])}
  script.players.forEach(({food,wood},i)=>Object.assign(game.players[i],{food,wood}))
  for(const {kind,side,x,z} of script.objects)add(game,spawn,kind,side,x,z)
}

export function validScenario({game,solo,replay}){
  const start=replay?.initial?.game
  if(!game.scenario)return game.mission===undefined&&start?.mission===undefined
  if(!solo||!start||!game.mission||!start.mission||game.players.length!==2)return false
  const {script}=game.mission
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
  try{
    checkScenario(script)
    if(!same(script,start.mission.script)||!same(scenarioSettings(script),game.settings))return false
    for(const state of [start,game]){
      const {history,message,camera}=state.mission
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
export function advanceScenario(game,spawn){
  const m=game.mission,{script,history}=m
  const {food,wood}=game.players[0]
  const frame={tick:game.tick,history,food,wood,units:[],citizens:0,houses:0}
  for(const e of game.entities){
    if(e.owner<0||e.buildLeft||e.planned)continue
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
    if(r.then==='food'||r.then==='wood')game.players[0][r.then]+=r.value
    if(r.then==='victory'||r.then==='defeat'){
      game.winner=r.then==='victory'?0:1
      break
    }
  }
}

export function objective({script,message,camera}){
  const {title,objective,players,areas,rules}=script
  const point=camera&&areas.find(a=>a.id===rules[camera.id].target)
  return {title,objective,players:players.map(p=>p.name),
    ...(message?{message:{tick:message.tick,text:rules[message.id].text}}:{}),
    ...(point?{camera:{tick:camera.tick,x:point.x,z:point.z,r:point.r}}:{})}
}
