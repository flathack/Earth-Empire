import {kernel} from './kernel.js'
import {catalogue} from './army.js'

const defaults={music:18,ambient:28,effects:55,ui:35,voice:0}
const moveKinds=[null,'oar','transport','warship','siege','hooves','elephant']
const shotKinds=[null,'strike','cannon','ram']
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
  function emit(e,kind,priority){
    const dx=e.x-x,dz=e.z-z
    const gain=kernel.sound_gain(dx,dz,distance)
    if(!gain)return
    const pan=kernel.sound_pan(dx,dz,yaw,distance)
    const rank=priority+gain
    // Cooldowns are shared by category. Keep the loudest representative
    // so three alerts cannot displace every other type of event.
    if(!best.has(kind)||rank>best.get(kind).rank)best.set(kind,{kind,gain,pan,rank})
  }
  for(const e of now.values()){
    const last=old.get(e.id)
    const object=e.unit?unitObjects.get(e.unit)??0:0
    if(e.shot?.tick===state.tick&&now.has(e.shot.target)){
      const shotKind=shotKinds[kernel.sound_shot_kind(!!e.warRaft,e.frigateLevel??0,object,!!e.shot.flight)]
      if(shotKind)emit(e,shotKind,4)
    }
    if(!last||last.owner!==e.owner)continue
    if(e.owner===player&&e.hp<last.hp)emit(e,'alarm',5)
    if(e.owner===player&&last.buildLeft&&!e.buildLeft)emit(e,'complete',3)
    else if(e.buildLeft<last.buildLeft&&(state.tick+e.id)%6===0)emit(e,'work',1)
    if(e.type==='villager'&&e.owner===player&&e.load>(last.load??0))emit(e,'work',1)
    if(e.x!==last.x||e.z!==last.z){
      const move=kernel.sound_move_kind(e.type==='boat',!!e.transport,!!e.warRaft,object)
      const cadence=move?kernel.sound_move_cadence(move):0
      if(cadence&&(state.tick+e.id)%cadence===0)emit(e,moveKinds[move],2)
    }
  }
  return [...best.values()].sort((a,b)=>b.rank-a.rank).slice(0,3)
}
