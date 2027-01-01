import {flightView} from './flights.js'
import {concealed,detectors,detectsHunter} from './emissaries.js'
import {foundation} from '../web/civic.js'
import {hasRefits} from '../web/cargo.js'
import {wardAt,disasters,targetedSpell} from '../web/faith.js'
import {wonderObserver,populationDelta,pharosTerrain} from '../web/wonder-effects.js'
import {sources} from '../web/sight-sources.js'
import {objective} from './scenarios.js'
import {kernel} from '../web/kernel.js'
import {isBuilding,sightBonus,entitySight} from '../web/building-stats.js'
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
function access(vision,e,width,own=false,memory=false,exact=false){
  if(exact){
    const explored=memory&&vision[kernel.vision_index(e.x,e.z,width)]!=='0'
    return kernel.sight_access(e.x,e.z,own,!!e.planned,memory,explored,e.arena===2,e.housing??0)
  }
  const level=vision.charCodeAt(kernel.vision_index(e.x,e.z,width))
  return kernel.vision_access(level,own,!!e.planned,memory)
}
const stationary = e => e.owner === -1 && e.type!=='deer' && e.type!=='carcass' || isBuilding(e.type)
const visible = (vision,entity,width,exact) => access(vision,entity,width,false,false,exact)===PUBLIC

export function seesContact(observer,target,extra=0,settings,forts,revision,player,tick){
  const covers=revision===1?kernel.vision_distance:kernel.vision_covers
  const sight=entitySight(observer,extra,forts,player,tick)+(target.arena===2?kernel.arena_radius():target.housing===1?kernel.housing_radius():target.housing===2?kernel.barracks_radius():0)
  return !target.planned&&(!target.hunter||detectsHunter(observer,target,sight))&&
    !!covers(observer.x,observer.z,target.x,target.z,sight,worldSize(settings))
}

// Copy a whole seat before a synchronous kernel query. Short masks must
// never leave exploration from another room in the shared scratch buffer.
export function loadVision(vision){
  if(typeof vision!=='string'||vision.length!==size*size||/[^012]/.test(vision))throw Error('Invalid exploration mask')
  const ptr=kernel.vision_buffer()
  Buffer.from(kernel.memory.buffer,ptr,size*size).write(vision,0,'ascii')
  return ptr
}

// A seat's unrounded scouts never go on the wire or into save files.
// Rebuild the transient index on a seek, a restored snapshot or seat switch.
const scouts=new WeakMap()
let active
function select(game,player,fog,width){
  if(game.contactVision!==1)return false
  let snapshot=scouts.get(fog)
  if(!snapshot?.rows||snapshot.game!==game||player!==undefined&&snapshot.player!==player){
    const rows=[]
    if(Number.isInteger(player)&&game.players[player])
      sources(game,player,game.entities,game.players.map(sightBonus),(x,z,r)=>rows.push(x,z,r))
    snapshot={game,player,rows}
    scouts.set(fog,snapshot)
  }
  if(active!==snapshot.rows){
    kernel.sight_reset(width)
    const {rows}=snapshot
    for(let i=0;i<rows.length;i+=3)kernel.sight_add(rows[i],rows[i+1],rows[i+2],false)
    active=rows
  }
  return true
}
function mask(game,player,entities,old,revealMap,sight,width,fog){
  const ptr=old?loadVision(old.vision):kernel.vision_buffer()
  kernel.vision_begin(!!old,!!revealMap)
  // A promotion charts terrain once, without adding a contact source.
  for(const survey of game.surveys??[])if(survey.owner===player)
    kernel.vision_explore(survey.x,survey.z,survey.radius,width)
  if(game.contactVision===1){
    const rows=[]
    kernel.sight_reset(width)
    sources(game,player,entities,sight,(x,z,r)=>{
      rows.push(x,z,r)
      kernel.sight_add(x,z,r,true)
    })
    active=rows
    scouts.set(fog,{game,player,rows})
  }else {
    scouts.set(fog,{game,player})
    sources(game,player,entities,sight,(x,z,r)=>kernel.vision_reveal(x,z,r,width))
  }
  // Allocating the spatial index may grow WASM memory.
  return Buffer.from(kernel.memory.buffer,ptr,size*size).toString('ascii')
}

function sighting({ ocean,arena,housing, siteTurn, runway, burning, affliction, shaken, id, type, transport, warRaft, frigateLevel, hunter, hunterLevel, owner, x, z, hp, maxHp, buildLeft, buildTotal, unit, facing, born }) {
  // Explicit public fields prevent production, destinations and cargo leaking.
  const publicState={ id, type, owner, x, z, hp, maxHp }
  // Match the JSON save format even for contacts remembered across reloads.
  if(burning)publicState.burning=burning
  if(affliction)publicState.affliction={kind:affliction.kind,left:affliction.left}
  if(shaken)publicState.shaken=shaken
  if(warRaft)publicState.warRaft=true
  if(warRaft&&frigateLevel)publicState.frigateLevel=frigateLevel
  if(ocean)publicState.ocean=true
  if(hunter){publicState.hunter=true;publicState.hunterLevel=hunterLevel}
  if(transport)publicState.transport=true
  if(buildLeft!==undefined)publicState.buildLeft=buildLeft
  if(buildTotal!==undefined)publicState.buildTotal=buildTotal
  if(unit!==undefined)publicState.unit=unit
  if(born!==undefined)publicState.born=born
  if(arena)publicState.arena=arena
  if(housing)publicState.housing=housing
  if(siteTurn)publicState.siteTurn=siteTurn
  if(runway)publicState.runway={...runway}
  if(facing!==undefined)publicState.facing=facing
  return publicState
}

// Host tags and policy bits from vision::targets. Only order names go on the wire.
const orderTags=new Map(['attack','conscript','heal','cry','convert','gather','rally','invoke']
  .map((name,i)=>[name,i+1]))
const OBJECT=1,TRACK=2,WARD=4
function targetPolicy(game,order,target){
  const tag=orderTags.get(order.type)
  return tag?kernel.target_policy(tag,game.faith,tag===8?disasters.indexOf(order.kind):-1,
    order.target!==undefined,target?.type==='deer'):0
}

function targetVisible(game,player,e,vision,width,exact,extra,detect){
  const contact=access(vision,e,width,false,false,exact)
  return !!kernel.target_visible(contact,concealed(game,player,e,detect),contact!==PUBLIC&&!!extra?.(e))
}

// Update every player, even while disconnected. Version 1 saves without
// exploration start with only the area visible at load time.
// Pack once per synchronous pass. A view closure may be interleaved with
// another room, so retain its own positions and reload after a room switch.
let loadedTargets
function targets(game){
  if(game.contactVision!==1)return
  const entities=game.entities??[]
  const rows=new Float64Array(entities.length*4)
  for(let i=0;i<entities.length;i++){
    const e=entities[i],j=i*4
    rows[j]=e.x
    rows[j+1]=e.z
    rows[j+2]=Number.isInteger(e.owner)?e.owner:-1
    rows[j+3]=e.planned?-1:e.arena===2?3:e.housing===2?2:e.housing===1?1:0
  }
  return rows
}
function classify(rows,player){
  if(loadedTargets!==rows){
    const ptr=kernel.sight_targets(rows.length/4)
    new Float64Array(kernel.memory.buffer,ptr,rows.length).set(rows)
    loadedTargets=rows
  }
  const ptr=kernel.sight_classify(player)
  // Other WASM calls while filtering may grow memory and detach the buffer.
  return new Uint8Array(kernel.memory.buffer,ptr,rows.length/4).slice()
}

export function updateVision(game, previous = [], revealMap = false) {
  const entities = game.entities ?? []
  const positions=targets(game)
  const byId = new Map(entities.map(e => [e.id, e]))
  const sight=game.players.map(sightBonus)
  const width=worldSize(game.settings)
  return game.players.map((_, player) => {
    // Observer sight is supplied only by playerView. Discard exploration
    // from the setup screen when a seat no longer controls a civilisation.
    if (game.roles && !isPlayerRole(game.roles[player])) return {vision:emptyVision, known:[]}
    const extra=wonderObserver(game,player),detect=detectors(game,player,width)
    const old = previous[player]
    const fog={},exact=game.contactVision===1
    const vision=mask(game,player,entities,old,revealMap,sight,width,fog)
    // A vanished building remains remembered until the location is revisited.
    const known = (old?.known ?? []).filter(e => !visible(vision,e,width,exact))
    const contacts=exact?classify(positions,player):null
    for (let i=0;i<entities.length;i++) {
      const e=entities[i]
      if (e.owner === player) {
        if (!e.order) continue
        const target = byId.get(e.order.target)
        if ((targetPolicy(game,e.order,target)&TRACK) &&
          (!target || !targetVisible(game,player,target,vision,width,exact,extra,detect))) e.order=null
      } else if (contacts ? contacts[i]===PUBLIC && stationary(e) : stationary(e) && visible(vision,e,width,false)) {
        const memory=sighting(e)
        delete memory.burning
        known.push(memory)
      }
    }
    return Object.assign(fog,{vision,known})
  })
}

export function canTarget(game, fog, cmd, player) {
  const policy=targetPolicy(game,cmd)
  if(!policy)return true
  const width=worldSize(game.settings)
  const exact=select(game,player,fog,width)
  const viewer=player??scouts.get(fog)?.player
  let observe
  const extra=player===undefined?undefined:e=>(observe??=wonderObserver(game,player))(e)
  const sees=e=>targetVisible(game,viewer,e,fog.vision,width,exact,extra)
  const point=policy&OBJECT?game.entities.find(e=>e.id===cmd.target):cmd
  if(policy&OBJECT&&(!point||!sees(point)))return false
  return !(policy&WARD)||!wardAt(game,player,point,sees)
}

// Scoped to one synchronous broadcast. Only immutable public fields and
// world-to-mask offsets can be reused. Access and target checks stay per seat.
export function broadcastViews(game) {
  const width=worldSize(game.settings)
  const offsets=game.contactVision===1?null:(game.entities??[]).map(e=>kernel.vision_index(e.x,e.z,width))
  const positions=targets(game)
  const contacts=new Array(game.entities?.length??0)
  return (player,fog)=>playerView(game,player,fog,undefined,{offsets,contacts,positions})
}

export function playerView(game, player, fog, revealTerrain=game.settings?.revealMap, batch) {
  let {vision,known}=fog
  // Spectators see live public contacts on this outgoing frame only.
  // Never write that sight into a teammate's fog or persisted exploration.
  const role = game.roles?.[player]
  const width=worldSize(game.settings)
  const spectator=role==='closed'||role==='observer'||game.players[player]?.resigned
  const exact=!spectator&&select(game,player,fog,width)
  if (spectator) {
    vision = role === 'closed' ? emptyVision : observerVision
    known = []
  }
  const entities = []
  const shots = []
  const extra=wonderObserver(game,player),detect=detectors(game,player,width)
  const revealed=new Set()
  const engagements = []
  const source=game.entities??[]
  const live=exact&&batch?.positions?classify(batch.positions,player):null
  for (let i=0;i<source.length;i++) {
    const e=source[i]
    const own=e.owner===player&&!spectator
    const contact=live?live[i]:batch?.offsets&&!exact?kernel.vision_access(vision.charCodeAt(batch.offsets[i]),own,!!e.planned,false)
      :access(vision,e,width,own,false,exact)
    if(contact!==OWNER&&contact!==PUBLIC){
      if(!extra(e))continue
      revealed.add(e.id)
    }
    if(!spectator&&concealed(game,player,e,detect))continue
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
      // A detector can disappear between fog updates and a broadcast.
      const aiming = e.order?.target!==undefined&&
        (e.order.engage||game.submarines>=2&&e.order.type==='attack'||
          e.order.type==='invoke'&&targetedSpell(game,e.order.kind))
      // Clients need the destination and queued commands, not the server's
      // reverse path stack. Keep ship landings and older small maps intact.
      const march=game.marchRouting&&e.order?.type==='move'&&(e.order.path||e.order.detour||e.order.routeSlices)
      if (e.shot || aiming || march) {
        item = {...e}
        delete item.shot
        if(march){
          item.order={...e.order}
          delete item.order.path
          delete item.order.detour
          delete item.order.routeSlices
        }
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
      // An engagement march can continue toward its public destination.
      // Other tracked orders are meaningless without the contact.
      if(item.order.type!=='move'){item.order=null;continue}
      item.order = {...item.order}
      delete item.order.target
    }
    for (const [item,shot] of shots) {
      if(shot.air){
        if((spectator&&role!=='closed')||visible(vision,shot,width,exact))
          item.shot={tick:shot.tick,air:true,x:shot.x,z:shot.z}
      }else if(publicIDs.has(shot.target))item.shot=shot
    }
  }
  for (const e of known) {
    if (!revealed.has(e.id)&&stationary(e)&&access(vision,e,width,false,true,exact)===MEMORY) entities.push({ ...sighting(e), remembered: true })
  }
  // Reveal map affects terrain only. Keep the actual exploration record
  // intact for scouting and never seed remembered contacts from hidden data.
  if(revealTerrain&&role!=='closed')vision=vision.replaceAll('0','1')
  if(!spectator&&!revealTerrain&&game.wonders)vision=pharosTerrain(game,player,vision)
  return {
    ...(game.settings&&game.heroes?{heroes:game.heroes}:{}),
    ...(game.contactVision?{contactVision:game.contactVision}:{}),
    ...(game.aviation>=2&&role!=='closed'?flightView(game,player,spectator,e=>visible(vision,e,width,exact)):{}),
    ...(game.aviation?{aviation:game.aviation}:{}),
    ...(game.volley===2&&entities.some(e=>e.owner===player&&e.unit==='stinger')?{airDefense:1}:{}),
    ...(game.housing?{housing:game.housing}:{}),
    ...(game.mapShapeVersion?{mapShapeVersion:game.mapShapeVersion}:{}),
    ...(game.shoreSites?{shoreSites:game.shoreSites}:{}),
    ...(game.submarines?{submarines:game.submarines}:{}),
    ...(game.navy?{navy:game.navy}:{}),
    ...(game.stable?{stable:game.stable}:{}),
    ...(game.siege?{siege:game.siege}:{}),
    ...(game.forts?{forts:game.forts}:{}),
    ...(game.wonders?{wonders:game.wonders,populationShift:populationDelta(game,player),
      ...(game.wonderClocks?{wonderClocks:game.wonderClocks}:{}),
      ...(game.wonderVictory?{wonderVictory:true,victors:game.victors}:{})}:{}),
    ...(game.footPace?{footPace:game.footPace}:{}),
    ...(game.movement>=7?{movement:game.movement}:{}),
    ...(game.construction>=3&&foundation(game,player)==='town'?{construction:game.construction}:{}),
    ...(game.harvest>=2?{harvest:game.harvest}:{}),
    ...(game.fishing?{fishing:game.fishing}:{}),
    ...(game.attributes&&game.settings?{attributes:game.attributes}:{}),
    ...(game.faith?{faith:game.faith}:{}),
    ...(game.disasters?{disasters:game.disasters.filter(f=>f.caster&&f.owner===player||visible(vision,f,width,exact))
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
