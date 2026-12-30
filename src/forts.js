import {concealed} from './emissaries.js'
import {thirdWord} from '../web/civilizations.js'
import {downhillDamage} from './damage.js'
import {gateSite} from '../web/construction.js'
import {kernel} from '../web/kernel.js'
import {fortRank,kindId,isFort,fortSupported,towerRange,wallLine} from '../web/forts.js'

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
  const player=game.players[tower.owner]
  const reach=towerRange(revision,rank,player)
  let enemies=0
  for(let owner=0;owner<game.players.length;owner++)
    if(hostile(game,tower.owner,owner))enemies|=1<<owner
  if(!enemies)return
  // Each tower sees the live positions at its turn in the entity loop.
  // Keep the original Math.hypot rounding at the range and tie boundaries.
  const ptr=kernel.tower_buffer(game.entities.length)
  const rows=new Float64Array(kernel.memory.buffer,ptr,game.entities.length*4)
  const contacts=[]
  for(const e of game.entities){
    const dx=e.x-tower.x,dz=e.z-tower.z
    if(Math.abs(dx)>reach||Math.abs(dz)>reach||!e.hp||e.owner<0||
       !['villager','soldier','priest','prophet'].includes(e.type)||concealed(game,tower.owner,e))continue
    const i=contacts.length*4
    rows[i]=e.id>>>0
    rows[i+1]=e.owner
    rows[i+2]=Math.hypot(dx,dz)
    rows[i+3]=e.hp
    contacts.push(e)
  }
  const index=kernel.tower_fire(revision,rank,enemies,contacts.length,thirdWord(player?.civilization?.mask))
  if(index<0)return
  const target=contacts[index]
  tower.cooldown=rows[index*4+1]
  tower.shot={tick:game.tick,target:target.id}
  const remaining=rows[index*4]
  const points=target.hp-remaining
  const adjusted=downhillDamage(game,tower,target,points)
  target.hp=adjusted>points?Math.max(0,target.hp-adjusted):remaining
  retaliate(game,target,tower)
}

// Reject invalid wire values before the WebAssembly ABI can truncate them.
const uint=n=>Number.isInteger(n)&&n>=0&&n<=0xffffffff
function state(game,e,convert){
  const player=game.players?.[e.owner],epoch=player?.epoch
  if(!uint(e.owner)||!uint(epoch)||!fortSupported(game.forts)||
    !Number.isFinite(e.x)||!Number.isFinite(e.z)||
    ![e.buildTotal,e.buildLeft,e.hp,e.maxHp].every(uint)||
    (e.ishtarBase!==undefined&&(!uint(e.ishtarBase)||!e.ishtarBase)))return 0
  return kernel.fort_state(game.forts,epoch,game.settings.moraleMode==='tournament',
    kindId(e.type),e.buildTotal,e.buildLeft,e.hp,e.maxHp,e.ishtarBase??0,convert,fortRank(player),
    thirdWord(player.civilization?.mask))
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
