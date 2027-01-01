import {phase,airborne,aircraft} from '../web/sight-sources.js'
export {aircraft}
import {isDeepStrictEqual} from 'node:util'
import {kernel} from '../web/kernel.js'
import {catalogue} from '../web/army.js'
import {levels,combatValue} from '../web/attributes.js'
import {entitySight,sightBonus} from '../web/building-stats.js'
import {damage} from './damage.js'
import {runWing} from '../web/wing.js'
import {fighter} from '../web/aviation.js'
import {population,isPlayerRole} from '../web/population.js'
import {worldSize} from '../web/terrain-rules.js'

const emptyWings=[false,true].map(aoc=>runWing(null,aoc,{type:'sync',bases:[]}).wing)
const compactStart=[false,true].map(aoc=>runWing(null,aoc,{type:'start'}).wing)
const models=Array.from({length:6},(_,level)=>fighter(level))
const expansion=game=>game.settings.profile==='AoC'
const active=e=>e.type==='airfield'&&e.hp>0&&!e.planned&&!e.buildLeft
const inside=(game,x,z)=>Number.isFinite(x)&&Number.isFinite(z)&&
  Math.max(Math.abs(x),Math.abs(z))<=worldSize(game.settings)/2

// aviation_input accepts at most 512 KiB. Reserve the largest JSON form
// of each slot (up to 25 characters per coordinate) including the sync
// position list or a full hostile contact list. Orders reserve a future
// plane immediately. Lost slots keep immutable positions and no patrol.
// Revision 3 also reserves the serialized numeric ID of every new plane.
const fighterBytes=wing=>planeBytes+(wing.next_id===undefined?0:16)
const budget=524288-1024,baseBytes=192,planeBytes=264,lostBytes=200,contactBytes=104
function usage(wing){
  let lost=0,live=0
  for(const p of wing.planes)p.hp?live++:lost++
  for(const b of wing.bases)if(b.job&&!b.job.upgrade)live++
  return {live,bytes:wing.bases.length*baseBytes+live*fighterBytes(wing)+lost*lostBytes}
}
function capacity(wings,owner){
  const used=wings.map(state=>state&&usage(state.wing))
  const total=used.reduce((n,u)=>n+(u?.live??0),0)
  const others=total-(used[owner]?.live??0)
  const space=budget-(used[owner]?.bytes??0)-others*contactBytes
  const canTrain=used.every((u,i)=>!u||owner===i||
    u.bytes+(total-u.live+1)*contactBytes<=budget)
  return {space,canTrain}
}

// Commands address world entity IDs and permanent fighter IDs. Vector
// slots are private to the current tick, including simultaneous hits.
function compact(state,aoc){
  const {wing,ids,facing,shots}=state
  if(wing.next_id===undefined||wing.bases.every(b=>b.alive)&&wing.planes.every(p=>p.hp))return state
  const result=runWing(wing,aoc,{type:'compact'})
  if(!result)throw Error('Airfield compaction failed')
  const survivors=new Set(result.wing.planes.map(p=>p.id))
  return {
    wing:result.wing,
    ids:ids.filter((_,i)=>wing.bases[i].alive),
    facing:facing.filter((_,i)=>wing.planes[i].hp),
    shots:shots.filter(s=>survivors.has(s.plane))
  }
}

function synchronized(game,owner){
  const old=game.wings?.[owner]
  const fields=new Map(game.entities.filter(e=>e.owner===owner&&active(e)).map(e=>[e.id,e]))
  const ids=old?.ids.slice()??[]
  const bases=ids.map(id=>{
    const e=fields.get(id)
    fields.delete(id)
    return e?[e.x,e.z]:null
  })
  if(fields.size){
    const {space}=capacity(game.wings??[],owner)
    const limit=ids.length+Math.floor(space/baseBytes)
    for(const e of fields.values()){
      if(ids.length>=limit)break
      ids.push(e.id)
      bases.push([e.x,e.z])
    }
  }
  if(old&&ids.length===old.ids.length&&bases.every((p,i)=>!!p===old.wing.bases[i].alive))return old
  const aoc=expansion(game)
  const initial=game.aviation>=3?compactStart[Number(aoc)]:null
  const result=runWing(old?.wing??initial,aoc,{type:'sync',bases})
  if(!result)throw Error('Airfield synchronization failed')
  return {wing:result.wing,ids,facing:old?.facing??[],shots:old?.shots??[]}
}

export function validFlightCancel(cmd,tick){
  return cmd.version===1&&Array.isArray(cmd.ids)&&cmd.ids.length===1&&
    Number.isSafeInteger(cmd.ids[0])&&cmd.ids[0]>0&&typeof cmd.upgrade==='boolean'&&
    Number.isSafeInteger(cmd.finish)&&cmd.finish>tick&&
    Object.keys(cmd).every(k=>['type','ids','version','upgrade','finish'].includes(k))
}

export function flightOrder(game,owner,cmd,units){
  if(!(game.aviation>=2))return 'invalid'
  const field=units[0],player=game.players[owner]
  if(units.length!==1||!active(field)||field.owner!==owner)return 'site'
  const state=synchronized(game,owner)
  const {wing,ids}=state,base=ids.indexOf(field.id)
  if(base<0)return 'queue'
  let request
  if(cmd.type==='train'||cmd.type==='upgrade'){
    if(cmd.kind!=='fighter')return 'invalid'
    const upgrade=cmd.type==='upgrade'
    if(wing.bases[base].job)return 'queue'
    if(upgrade&&wing.bases.some(b=>b.job?.upgrade))return 'queued'
    const model=models[wing.level+Number(upgrade)]
    if(!model||player.epoch<model.epoch)return 'epoch'
    if(!upgrade){
      if(population(game,owner).free<1)return 'population'
      const wings=game.wings?.slice()??[]
      wings[owner]=state
      const {space,canTrain}=capacity(wings,owner)
      if(!canTrain||space<fighterBytes(wing))return 'queue'
    }
    // Keep fractional resources earned from trade outside the integer ABI.
    const stock=[Math.floor(player.gold),Math.floor(player.iron)]
    if(stock.some(n=>n<(upgrade?model.upgrade:model.cost)))return 'resources'
    request={type:'order',base,epoch:player.epoch,stock,upgrade}
  }else if(cmd.type==='cancelFlight'){
    if(!validFlightCancel(cmd,game.tick))return 'invalid'
    request={type:'cancel',base,upgrade:cmd.upgrade,remaining:cmd.finish-game.tick}
  }else if(cmd.type==='dispatch'||cmd.type==='recall'){
    if(!Number.isSafeInteger(cmd.plane)||cmd.plane<0)return 'target'
    const id=cmd.plane
    const plane=game.aviation>=3?wing.planes.find(p=>p.id===id):wing.planes[id]
    if(plane?.home!==base)return 'target'
    if(cmd.type==='dispatch'){
      if(!inside(game,cmd.x,cmd.z))return 'position'
      request={type:'dispatch',id,point:[cmd.x,cmd.z]}
    }else request={type:'recall',id}
  }else return 'invalid'
  const result=runWing(wing,expansion(game),request)
  if(!result)return request.type==='order'?'queue':request.type==='cancel'?'site':'target'
  if(request.type==='cancel'){
    player.gold+=result.stock[0]
    player.iron+=result.stock[1]
  }else if(result.stock){
    player.gold-=request.stock[0]-result.stock[0]
    player.iron-=request.stock[1]-result.stock[1]
  }
  game.wings??=game.players.map(()=>null)
  game.wings[owner]={...state,wing:result.wing}
  return null
}

// Ground fire resolves before planes move or land. All defenders choose
// from the same airborne snapshot, even when the first shot would kill.
function defendAirspace(game,wings,hostile,aoc){
  const targets=aircraft({aviation:game.aviation,wings})
  if(!targets.length)return
  const profile=game.settings.profile,unit=catalogue(profile).byId.get('stinger')
  const hits=new Map()
  for(const e of game.entities){
    if(e.unit!=='stinger'||e.type!=='soldier'||e.hp<=0||e.cooldown||e.behaviour==='scout')continue
    if(e.order?.type==='move'&&(!e.order.automatic||e.x!==e.order.x||e.z!==e.order.z))continue
    const player=game.players[e.owner]
    if(!player||player.resigned||player.epoch<unit.from)continue
    const packed=levels(profile,player,unit)
    const range=combatValue(player,unit,packed,3,unit.range)
    const sight=entitySight(e,sightBonus(player),game.forts,player)
    let target,best=Infinity
    for(const p of targets){
      if(!hostile(game,e.owner,p.owner))continue
      const d=kernel.stinger_lock(p.x-e.x,p.z-e.z,range,sight,best)
      if(d<0)continue
      target=p
      best=d
    }
    if(!target)continue
    const points=damage(profile,unit.object,models[target.level].object,{
      attackLevels:packed,attackMask:player.civilization?.mask,
      computerDifficulty:game.roles?.[e.owner]==='computer'?game.settings.difficulty:undefined
    })
    if(!points)continue
    e.cooldown=kernel.reload_ticks(unit.interval)
    e.shot={tick:game.tick,air:true,x:target.x,z:target.z}
    e.facing=Math.atan2(target.x-e.x,target.z-e.z)
    hits.set(target,(hits.get(target)??0)+points)
  }
  for(const [{owner,id},amount] of hits){
    const state=wings[owner]
    state.wing=runWing(state.wing,aoc,{type:'damage',id,amount}).wing
  }
}

export function stepFlights(game,hostile){
  if(!(game.aviation>=2)||!game.wings)return
  const aoc=expansion(game)
  const wings=game.wings.map((state,owner)=>
    state&&!game.players[owner].resigned?synchronized(game,owner):null)
  if(game.volley===2)defendAirspace(game,wings,hostile,aoc)
  // All wings see the same start-of-tick positions. Use the row index only
  // inside this batch, since plane IDs can coincide across players.
  const targets=aircraft({aviation:game.aviation,wings})
  const hits=new Map()
  const next=wings.map((state,owner)=>{
    if(!state)return null
    const contacts=[]
    if(state.wing.planes.some(airborne))targets.forEach((p,id)=>{
      if(hostile(game,owner,p.owner))
        contacts.push({id,position:[p.x,p.z],family:5,armor:models[p.level].armor})
    })
    const {wing,shots}=runWing(state.wing,aoc,{type:'step',contacts})
    const facing=wing.planes.map(({position:[x,z]},id)=>{
      const prev=state.wing.planes[id]?.position
      if(!prev||prev[0]===x&&prev[1]===z)return state.facing[id]??0
      return Math.atan2(x-prev[0],z-prev[1])
    })
    const slots=shots.length&&wing.next_id!==undefined?new Map(wing.planes.map((p,i)=>[p.id,i])):null
    const traces=shots.map(({plane,target,damage})=>{
      const {x,z}=targets[target]
      const slot=slots?slots.get(plane):plane
      facing[slot]=Math.atan2(x-wing.planes[slot].position[0],z-wing.planes[slot].position[1])
      hits.set(target,(hits.get(target)??0)+damage)
      return {plane,x,z}
    })
    return {wing,ids:state.ids,facing,shots:traces}
  })
  for(const [target,amount] of hits){
    const {owner,id}=targets[target],state=next[owner]
    const plane=game.aviation>=3?state.wing.planes.find(p=>p.id===id):state.wing.planes[id]
    if(amount&&airborne(plane))
      state.wing=runWing(state.wing,aoc,{type:'damage',id,amount}).wing
  }
  game.wings=game.aviation>=3?next.map(state=>state&&compact(state,aoc)):next
}

export function flightView(game,player,spectator,visible){
  if(!(game.aviation>=2))return {}
  const view={aircraft:aircraft(game).filter(p=>spectator||p.owner===player||visible(p))}
  for(const p of view.aircraft){
    const shot=game.wings[p.owner].shots.find(s=>s.plane===p.id)
    if(shot&&(spectator||visible(shot)))p.shot={x:shot.x,z:shot.z}
  }
  if(spectator||!game.players[player])return view
  const state=game.wings?.[player]
  const wing=state?.wing??emptyWings[Number(expansion(game))]
  const planes=[],jobs=[]
  wing.planes.forEach((p,id)=>{
    if(!p.hp)return
    const [x,z]=p.position
    planes.push({id:p.id??id,home:state.ids[p.home]??null,hp:p.hp,fuel:p.fuel,phase:phase(p),x,z})
  })
  wing.bases.forEach((b,i)=>{
    if(b.job)jobs.push({base:state.ids[i],remaining:b.job.remaining,upgrade:b.job.upgrade})
  })
  view.flight={owner:player,level:wing.level,endurance:wing.timing.endurance,planes,jobs}
  return view
}

export function validFlights(game){
  if(game.flight!==undefined||game.aircraft!==undefined)return false
  if(game.wings===undefined)return true
  if(!(game.aviation>=2)||!Array.isArray(game.wings)||game.wings.length!==game.players.length)return false
  const entities=new Map(game.entities.map(e=>[e.id,e]))
  const seen=new Set()
  const valid=game.wings.every((state,owner)=>{
    if(state===null)return true
    if(!state||game.roles&&!isPlayerRole(game.roles[owner]))return false
    const {wing,ids,shots,facing}=state
    if(!wing||Object.keys(state).length!==4||!isDeepStrictEqual(wing,runWing(wing,expansion(game),{type:'check'})?.wing))return false
    if(game.aviation>=3){
      if(wing.next_id===undefined||wing.bases.some(b=>!b.alive)||wing.planes.some(p=>!p.hp))return false
    }else if(wing.next_id!==undefined)return false
    const epoch=game.players[owner].epoch
    if(wing.tick>game.tick||!Array.isArray(ids)||!ids.length&&game.aviation===2||ids.length!==wing.bases.length||models[wing.level].epoch>epoch||
      !Array.isArray(facing)||facing.length!==wing.planes.length||!facing.every(n=>Number.isFinite(n)&&Math.abs(n)<=Math.PI)||
      !Array.isArray(shots)||shots.length>wing.planes.length)return false
    for(const [i,id] of ids.entries()){
      if(!Number.isSafeInteger(id)||id<=0||id>=game.nextId||seen.has(id))return false
      seen.add(id)
      const b=wing.bases[i],e=entities.get(id)
      if(!inside(game,...b.position)||b.job?.upgrade&&models[wing.level+1].epoch>epoch)return false
      if(b.alive?(!e||!active(e)||e.owner!==owner||e.x!==b.position[0]||e.z!==b.position[1]):!!e)return false
    }
    const liveIds=new Set(wing.planes.map((p,i)=>p.id??i))
    const fired=new Set()
    for(const shot of shots){
      if(!shot||Object.keys(shot).length!==3||!Number.isSafeInteger(shot.plane)||!liveIds.has(shot.plane)||
        fired.has(shot.plane)||!inside(game,shot.x,shot.z))return false
      fired.add(shot.plane)
    }
    return wing.planes.every(p=>inside(game,...p.position)&&inside(game,...p.destination))
  })
  return valid&&game.wings.every((state,i)=>!state||capacity(game.wings,i).space>=0)
}
