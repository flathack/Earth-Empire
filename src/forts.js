import {gateSite} from '../web/construction.js'
import {kernel} from '../web/kernel.js'
import {fortRank,kindId,isFort,fortSupported,wallLine} from '../web/forts.js'

// Validate all segments against the previous reservations. Only commit the
// debits, unit relocations and build queues when the entire order succeeds.
export function planWall(game,owner,cmd,build){
  if(!fortSupported(game.forts)||cmd.version!==game.forts||cmd.target!==undefined)return 'invalid'
  const line=wallLine(cmd,{x:cmd.endX,z:cmd.endZ})
  if(!line.length)return 'position'
  const draft={...game,players:game.players.slice(),entities:game.entities.map(e=>({...e}))}
  draft.players[owner]={...game.players[owner]}
  for(const [i,point] of line.entries()){
    const error=build(draft,owner,{type:'build',kind:'wall',ids:cmd.ids,...point,
      append:i>0||cmd.append===true},game.nextId)
    if(error)return error
  }
  Object.assign(game.players[owner],draft.players[owner])
  for(const [i,e] of game.entities.entries())Object.assign(e,draft.entities[i])
  game.entities.push(...draft.entities.slice(game.entities.length))
  game.nextId=draft.nextId
  return null
}

export function defend(game,tower,hostile,retaliate){
  if(!fortSupported(game.forts)||tower.buildLeft||tower.planned||tower.cooldown)return
  const revision=game.forts,rank=fortRank(game.players[tower.owner])
  let target,nearest=Infinity,damage
  for(const e of game.entities){
    if(!e.hp||!['villager','soldier','priest','prophet'].includes(e.type))continue
    const d=Math.hypot(e.x-tower.x,e.z-tower.z)
    const points=kernel.tower_rank_damage(revision,rank,d,hostile(game,tower.owner,e.owner))
    if(!points||!kernel.tower_prefer(revision,d,e.id,nearest,target?.id??0))continue
    target=e
    nearest=d
    damage=points
  }
  if(!target)return
  tower.cooldown=kernel.tower_reload(revision)
  tower.shot={tick:game.tick,target:target.id}
  target.hp=Math.max(0,target.hp-damage)
  retaliate(game,target,tower)
}

// Reject invalid wire values before the WebAssembly ABI can truncate them.
const uint=n=>Number.isInteger(n)&&n>=0&&n<=0xffffffff
function state(game,e,convert){
  const epoch=game.players?.[e.owner]?.epoch
  if(!uint(e.owner)||!uint(epoch)||!fortSupported(game.forts)||
    !Number.isFinite(e.x)||!Number.isFinite(e.z)||
    ![e.buildTotal,e.buildLeft,e.hp,e.maxHp].every(uint)||
    (e.ishtarBase!==undefined&&(!uint(e.ishtarBase)||!e.ishtarBase)))return 0
  return kernel.fort_state(game.forts,epoch,game.settings.moraleMode==='tournament',
    kindId(e.type),e.buildTotal,e.buildLeft,e.hp,e.maxHp,e.ishtarBase??0,convert,fortRank(game.players[e.owner]))
}

export function validForts(game){
  return (game.entities??[]).every(e=>!isFort(e.type)||state(game,e,false))
}

export function openGate(game,wall){
  if(!gateSite(game,wall))return 'site'
  const ptr=state(game,wall,true)
  if(!ptr)return 'site'
  const [buildTotal,hp,maxHp,base]=new Uint32Array(kernel.memory.buffer,ptr,4)
  Object.assign(wall,{type:'gate',buildTotal,hp,maxHp})
  if(base)wall.ishtarBase=base
  return null
}
