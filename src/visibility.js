import {hasRefits} from '../web/cargo.js'
import {wardAt,targetedSpell} from '../web/faith.js'
import {wonderObserver,wonderSight,populationDelta,pharosTerrain} from '../web/wonder-effects.js'
import {mutual} from '../web/diplomacy.js'
import {objective} from './scenarios.js'
import {kernel} from '../web/kernel.js'
import {isBuilding,sightBonus,sightRadius} from '../web/building-stats.js'
import {worldSize} from '../web/terrain-rules.js'
import {isPlayerRole} from '../web/population.js'

// Keep the same mask length on every map. Rust projects metres to cells.
const size = 100
const observerVision = '2'.repeat(size * size)
const emptyVision = '0'.repeat(size * size)
// Discriminants of earth_protocol::vision::Contact.
const OWNER=1, PUBLIC=2, MEMORY=3
export function visionAt(view,x,z){
  return view.vision[kernel.vision_index(x,z,worldSize(view.settings))]
}
function access(vision,e,width,own=false,memory=false){
  const level=vision.charCodeAt(kernel.vision_index(e.x,e.z,width))
  return kernel.vision_access(level,own,!!e.planned,memory)
}
const stationary = e => e.owner === -1 && e.type!=='deer' && e.type!=='carcass' || isBuilding(e.type)
const visible = (vision,entity,width) => access(vision,entity,width)===PUBLIC

export function seesContact(observer,target,extra=0,settings,forts){
  return !target.planned&&!!kernel.vision_covers(observer.x,observer.z,target.x,target.z,sightRadius(observer.warRaft?"warRaft":observer.type,extra,forts,undefined,observer.frigateLevel),worldSize(settings))
}

// Copy a whole seat before a synchronous kernel query. Short masks must
// never leave exploration from another room in the shared scratch buffer.
export function loadVision(vision){
  if(typeof vision!=='string'||vision.length!==size*size||/[^012]/.test(vision))throw Error('Invalid exploration mask')
  const ptr=kernel.vision_buffer()
  Buffer.from(kernel.memory.buffer,ptr,size*size).write(vision,0,'ascii')
  return ptr
}

function mask(game,player,entities,old,revealMap,sight,width){
  const ptr=old?loadVision(old.vision):kernel.vision_buffer()
  const grid=Buffer.from(kernel.memory.buffer,ptr,size*size)
  kernel.vision_begin(!!old,!!revealMap)
  for(const e of entities){
    if(e.owner<0||!(e.hp>0)||e.planned)continue
    if(game.roles&&!isPlayerRole(game.roles[e.owner]))continue
    if(mutual(game,player,e.owner)){
      kernel.vision_reveal(e.x,e.z,sightRadius(e.warRaft?"warRaft":e.type,sight[e.owner],game.forts,game.players[e.owner],e.frigateLevel),width)
    }
  }
  return grid.toString('ascii')
}

function sighting({ burning, affliction, shaken, id, type, transport, warRaft, frigateLevel, owner, x, z, hp, maxHp, buildLeft, buildTotal, unit, facing, born }) {
  // Explicit public fields prevent production, destinations and cargo leaking.
  const publicState={ id, type, owner, x, z, hp, maxHp }
  // Match the JSON save format even for contacts remembered across reloads.
  if(burning)publicState.burning=burning
  if(affliction)publicState.affliction={kind:affliction.kind,left:affliction.left}
  if(shaken)publicState.shaken=shaken
  if(warRaft)publicState.warRaft=true
  if(warRaft&&frigateLevel)publicState.frigateLevel=frigateLevel
  if(transport)publicState.transport=true
  if(buildLeft!==undefined)publicState.buildLeft=buildLeft
  if(buildTotal!==undefined)publicState.buildTotal=buildTotal
  if(unit!==undefined)publicState.unit=unit
  if(born!==undefined)publicState.born=born
  if(facing!==undefined)publicState.facing=facing
  return publicState
}

// Update every player, even while disconnected. Version 1 saves without
// exploration start with only the area visible at load time.
export function updateVision(game, previous = [], revealMap = false) {
  const entities = game.entities ?? []
  const byId = new Map(entities.map(e => [e.id, e]))
  const sight=game.players.map(sightBonus)
  const width=worldSize(game.settings)
  return game.players.map((_, player) => {
    // Observer sight is supplied only by playerView. Discard exploration
    // from the setup screen when a seat no longer controls a civilisation.
    if (game.roles && !isPlayerRole(game.roles[player])) return {vision:emptyVision, known:[]}
    const extra=wonderObserver(game,player)
    const old = previous[player]
    const vision=mask(game,player,entities,old,revealMap,sight,width)
    // A vanished building remains remembered until the location is revisited.
    const known = (old?.known ?? []).filter(e => !visible(vision,e,width))
    for (const e of entities) {
      if (e.owner === player) {
        if (e.order?.type === 'attack'||e.order?.type==='conscript'||e.order?.type==='heal'||e.order?.type==='cry'||e.order?.type==='invoke'&&targetedSpell(game,e.order.kind)||e.order?.type==='convert'||e.order?.type==='gather'&&byId.get(e.order.target)?.type==='deer') {
          const target = byId.get(e.order.target)
          if (!target || !visible(vision,target,width)&&!extra(target)) e.order = null
        }
      } else if (stationary(e) && visible(vision,e,width)) {
        const memory=sighting(e)
        delete memory.burning
        known.push(memory)
      }
    }
    return { vision, known }
  })
}

export function canTarget(game, fog, cmd, player) {
  const invoke=cmd.type==='invoke'
  const needsTarget=invoke&&targetedSpell(game,cmd.kind)||cmd.type==='attack'||cmd.type==='conscript'||cmd.type==='heal'||cmd.type==='cry'||
    cmd.type==='convert'||cmd.type==='gather'||cmd.type==='rally'&&cmd.target!==undefined
  if(!needsTarget&&!(invoke&&game.faith>=8))return true
  const width=worldSize(game.settings)
  const sees=e=>visible(fog.vision,e,width)||player!==undefined&&wonderSight(game,player,e)
  const point=needsTarget?game.entities.find(e=>e.id===cmd.target):cmd
  if(needsTarget&&(!point||!sees(point)))return false
  return !invoke||!wardAt(game,player,point,sees)
}

// Scoped to one synchronous broadcast. Only immutable public fields and
// world-to-mask offsets can be reused. Access and target checks stay per seat.
export function broadcastViews(game) {
  const width=worldSize(game.settings)
  const offsets=(game.entities??[]).map(e=>kernel.vision_index(e.x,e.z,width))
  const contacts=new Array(offsets.length)
  return (player,fog)=>playerView(game,player,fog,undefined,{offsets,contacts})
}

export function playerView(game, player, { vision, known }, revealTerrain=game.settings?.revealMap, batch) {
  // Spectators see live public contacts on this outgoing frame only.
  // Never write that sight into a teammate's fog or persisted exploration.
  const role = game.roles?.[player]
  const width=worldSize(game.settings)
  const spectator=role==='closed'||role==='observer'||game.players[player]?.resigned
  if (spectator) {
    vision = role === 'closed' ? emptyVision : observerVision
    known = []
  }
  const entities = []
  const shots = []
  const extra=wonderObserver(game,player)
  const revealed=new Set()
  const engagements = []
  const source=game.entities??[]
  for (let i=0;i<source.length;i++) {
    const e=source[i]
    const own=e.owner===player&&!spectator
    const contact=batch?kernel.vision_access(vision.charCodeAt(batch.offsets[i]),own,!!e.planned,false)
      :access(vision,e,width,own)
    if(contact!==OWNER&&contact!==PUBLIC){
      if(!extra(e))continue
      revealed.add(e.id)
    }
    const firing=e.shot && e.shot.tick === game.tick
    let item=e
    if(contact!==OWNER){
      // Shots and wonder contacts get seat-specific annotations below.
      if(batch && contact===PUBLIC && !firing) item=batch.contacts[i]??=sighting(e)
      else item=sighting(e)
      if(contact!==PUBLIC)item.wonderContact=true
    }
    if(contact===OWNER){
      // Keep transient aim data out of the packet until both endpoints
      // are known to be visible. Never edit the simulation or replay.
      const aiming = e.order?.engage && e.order.target !== undefined
      if (e.shot || aiming) {
        item = {...e}
        delete item.shot
        if (aiming) engagements.push(item)
      }
    }
    // Publish the hull only for a contact already admitted by this seat's
    // filter. Never annotate a simulation entity or a shared batch entry.
    if(e.transport&&hasRefits(game.transport)){
      const level=game.players[e.owner]?.ferryLevel
      if(level)item={...item,ferryLevel:level}
    }
    entities.push(item)
    if (firing) shots.push([item,e.shot])
  }
  if (shots.length || engagements.length) {
    const publicIDs = new Set(entities.map(e => e.id))
    for (const item of engagements) {
      if (publicIDs.has(item.order.target)) continue
      item.order = {...item.order}
      delete item.order.target
    }
    for (const [item,shot] of shots) if (publicIDs.has(shot.target)) item.shot = shot
  }
  for (const e of known) {
    if (!revealed.has(e.id)&&stationary(e)&&access(vision,e,width,false,true)===MEMORY) entities.push({ ...sighting(e), remembered: true })
  }
  // Reveal map affects terrain only. Keep the actual exploration record
  // intact for scouting and never seed remembered contacts from hidden data.
  if(revealTerrain&&role!=='closed')vision=vision.replaceAll('0','1')
  if(!spectator&&!revealTerrain&&game.wonders)vision=pharosTerrain(game,player,vision)
  return {
    ...(game.settings&&game.heroes?{heroes:game.heroes}:{}),
    ...(game.navy?{navy:game.navy}:{}),
    ...(game.stable?{stable:game.stable}:{}),
    ...(game.siege?{siege:game.siege}:{}),
    ...(game.forts?{forts:game.forts}:{}),
    ...(game.wonders?{wonders:1,populationShift:populationDelta(game,player),
      ...(game.wonderClocks?{wonderClocks:game.wonderClocks}:{}),
      ...(game.wonderVictory?{wonderVictory:true,victors:game.victors}:{})}:{}),
    ...(game.movement>=7?{movement:game.movement}:{}),
    ...(game.fishing?{fishing:game.fishing}:{}),
    ...(game.attributes&&game.settings?{attributes:game.attributes}:{}),
    ...(game.faith?{faith:game.faith}:{}),
    ...(game.disasters?{disasters:game.disasters.filter(f=>f.caster&&f.owner===player||visible(vision,f,width))
      .map(({x,z,kind,owner,caster,next,left})=>({x,z,kind,...(kind==='volcano'?{next,left}:{}),...(caster&&owner===player?{caster}:{})}))}:{}),
    ...(game.ballistics===2?{ballistics:2}:{}),
    ...(game.medicine?{medicine:game.medicine}:{}),
    ...(game.ward?{ward:game.ward}:{}),
    ...(game.shipyard?{shipyard:game.shipyard}:{}),
    ...(game.foraging?{foraging:game.foraging}:{}),
    ...(game.transport?{transport:game.transport}:{}),
    ...(game.scenario&&player===0?{mission:objective(game.mission)}:{}),
    tick: game.tick, winner: game.winner, vision, entities,
    ...(game.diplomacy?{diplomacy:1,stances:game.stances,...(game.victors?{victors:game.victors}:{})}:{}),
    ...(game.teams ? {teams:game.teams} : {}),
    ...(game.roles ? {roles:game.roles} : {}),
    // Legacy river saves supported only the Copper to Bronze transition.
    settings: game.settings ?? { profile:'EE', startEpoch:3, endEpoch:4, stock:'river' },
    players: game.players.map((p, i) => player === i ? p : null),
  }
}
