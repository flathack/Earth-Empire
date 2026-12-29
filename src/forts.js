import {gateSite} from '../web/construction.js'
import {kernel} from '../web/kernel.js'
import {fortSpec,isFort,fortSupported,fortAvailable,fortIshtar,fortScale,wallLine} from '../web/forts.js'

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
  const revision=game.forts
  let target,nearest=Infinity,damage
  for(const e of game.entities){
    if(!e.hp||!['villager','soldier','priest','prophet'].includes(e.type))continue
    const d=Math.hypot(e.x-tower.x,e.z-tower.z)
    const points=kernel.tower_damage(revision,d,hostile(game,tower.owner,e.owner))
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

export function validForts(game){
  const revision=game.forts
  return (game.entities??[]).every(e=>{
    if(!isFort(e.type))return true
    if(!fortSupported(revision))return false
    const {hp,ticks}=fortSpec(e.type,revision)
    const boosted=e.ishtarBase!==undefined
    return Number.isInteger(e.owner)&&game.players[e.owner]&&
      fortAvailable(e.type,game.players[e.owner].epoch,revision)&&Number.isFinite(e.x)&&Number.isFinite(e.z)&&
      e.buildTotal===ticks&&Number.isInteger(e.buildLeft)&&e.buildLeft>=0&&e.buildLeft<=ticks&&
      Number.isInteger(e.hp)&&e.hp>0&&e.hp<=e.maxHp&&
      (boosted?!e.buildLeft&&e.ishtarBase===hp&&e.maxHp===fortIshtar(hp,game.settings.moraleMode==='tournament',revision):e.maxHp===hp)
  })
}

export function openGate(game,wall){
  const revision=game.forts
  if(!fortAvailable('gate',game.players[wall.owner].epoch,revision)||!gateSite(game,wall))return 'site'
  const {hp,ticks}=fortSpec('gate',revision)
  let maximum=hp
  if(wall.ishtarBase!==undefined){
    wall.ishtarBase=hp
    maximum=fortIshtar(hp,game.settings.moraleMode==='tournament',revision)
  }
  wall.hp=fortScale(wall.hp,wall.maxHp,maximum,revision)
  wall.maxHp=maximum
  wall.buildTotal=ticks
  wall.type='gate'
  return null
}
