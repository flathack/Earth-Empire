import {kernel} from './kernel.js'
import {disasters} from './faith.js'
import {catalogue} from './army.js'

const defaults={music:18,ambient:28,effects:55,ui:35,voice:0,units:55}
const moveKinds=[null,'oar','transport','warship','siege','hooves','elephant','submarine']
const shotKinds=[null,'strike','cannon','ram','torpedo']
const disasterKinds=new Map(disasters.map((name,i)=>[name,i+1]))
const unitObjects=new Map([...catalogue('AoC').byId].map(([id,u])=>[id,u.object]))
export function audioSettings(value){
  const settings={mute:value?.mute===true,captions:value?.captions===true}
  for(const [key,fallback] of Object.entries(defaults)){
    const n=value?.[key]
    settings[key]=Number.isInteger(n)&&n>=0&&n<=100?n:fallback
  }
  return settings
}

export const slots=kernel.sound_slots()
export function availableSlot(active,rank){
  if(active.length<slots)return active.length
  const lowest=active.reduce((a,b)=>a.rank<=b.rank?a:b)
  return rank>lowest.rank?active.indexOf(lowest):-1
}

// Never infer a hidden attacker, a lost entity's death or an event across
// replay seeks and reconnects. A visible shot requires both endpoints.
export function sounds(before,state,player,listener){
  if(!before||state.tick!==before.tick+1)return []
  const contacts=entities=>new Map(entities.filter(e=>e.hp>0&&!e.remembered&&!e.planned).map(e=>[e.id,e]))
  const old=contacts(before.entities),now=contacts(state.entities)
  const {x,z,distance,yaw}=listener
  const best=new Map()
  function keep(kind,gain,pan,priority,sample){
    const tier=kernel.sound_event_priority(priority)
    if(!tier||!gain)return
    const rank=tier+gain
    // Cooldowns are shared by category. Keep the loudest representative
    // so three alerts cannot displace every other type of event.
    if(!best.has(kind)||rank>best.get(kind).rank)best.set(kind,{kind,gain,pan,rank,...(sample?{sample}:{})})
  }
  function emit(e,kind,priority,sample){
    const dx=e.x-x,dz=e.z-z
    const gain=kernel.sound_gain(dx,dz,distance)
    if(!gain)return
    keep(kind,gain,kernel.sound_pan(dx,dz,yaw,distance),priority,sample)
  }
  for(const e of now.values()){
    const last=old.get(e.id)
    const object=e.unit?unitObjects.get(e.unit)??0:0
    if(e.shot?.tick===state.tick&&now.has(e.shot.target)){
      const shotKind=shotKinds[kernel.sound_shot_kind(!!e.warRaft,e.frigateLevel??0,object,!!e.shot.flight,!!e.hunter)]
      if(shotKind)emit(e,shotKind,4)
    }
    if(!last)continue
    if(last.owner!==e.owner){
      emit(e,'convert',4)
      continue
    }
    // Current fire and disease spells mark the affected contacts instead
    // of creating a persistent area. Never infer the caster or its position.
    if(e.burning&&!last.burning||e.affliction&&e.affliction.kind!==last.affliction?.kind)emit(e,'disaster',4)
    if(e.owner===player&&e.hp<last.hp)emit(e,'alarm',5)
    if((e.shaken??0)>(last.shaken??0))emit(e,'cry',4)
    if(e.owner===player&&last.buildLeft&&!e.buildLeft)emit(e,'complete',3)
    else if(e.buildLeft<last.buildLeft&&(state.tick+e.id)%6===0)emit(e,'work',1)
    if(e.type==='villager'&&e.owner===player&&e.load>(last.load??0)){
      const sample=['iron','gold','stone'].includes(e.resource)?'mine':
        e.resource==='wood'||e.resource==='food'?e.resource:undefined
      emit(e,'work',1,sample)
    }
    if(e.x!==last.x||e.z!==last.z){
      const move=kernel.sound_move_kind(e.type==='boat',!!e.transport,!!e.warRaft,object,!!e.hunter)
      const cadence=move?kernel.sound_move_cadence(move):0
      if(cadence&&(state.tick+e.id)%cadence===0)emit(e,moveKinds[move],2)
    }
  }
  if(state.aircraft?.length){
    // Aircraft IDs are local to each wing. flightView already removes
    // tracers whose destination is outside the player's current sight.
    const key=p=>p.owner+':'+p.id
    const previous=new Map((before.aircraft??[]).map(p=>[key(p),p]))
    const cadence=kernel.sound_move_cadence(8)
    for(const plane of state.aircraft){
      if(plane.shot)emit(plane,'airburst',4)
      const last=previous.get(key(plane))
      if(!last)continue
      if(plane.owner===player&&plane.hp<last.hp)emit(plane,'alarm',5)
      if((plane.x!==last.x||plane.z!==last.z)&&cadence&&(state.tick+plane.id+plane.owner)%cadence===0)
        emit(plane,'flyby',2)
    }
  }
  const priorDisasters=before.disasters??[]
  for(const [i,d] of (state.disasters??[]).entries()){
    const code=disasterKinds.get(d.kind)??0
    const cadence=kernel.sound_disaster_cadence(code)
    if(!cadence)continue
    const fresh=!priorDisasters.some(p=>p.kind===d.kind&&Math.hypot(p.x-d.x,p.z-d.z)<.5)
    if(fresh||(state.tick+i)%cadence===0)emit(d,'disaster',4)
  }
  const oldPlayer=before.players?.[player],nowPlayer=state.players?.[player]
  if(oldPlayer&&nowPlayer){
    const milestone=kernel.sound_player_milestone(
      oldPlayer.epoch??0,nowPlayer.epoch??0,
      oldPlayer.tech?.length??0,nowPlayer.tech?.length??0,
      oldPlayer.upgrades?.length??0,nowPlayer.upgrades?.length??0
    )
    if(milestone===2)keep('epoch',.85,0,5)
    else if(milestone===1)keep('research',.7,0,3)
  }
  return [...best.values()].sort((a,b)=>b.rank-a.rank).slice(0,3)
}
