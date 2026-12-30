import {kernel} from '../web/kernel.js'
import {barracksOptions,catalogue} from '../web/army.js'
import {worldSize,isGenerated,terrainPath} from '../web/terrain-rules.js'
import {effectiveRange,hostile} from './sim.js'
import {checkSite,footprint} from '../web/construction.js'
import {damage,structureID} from './damage.js'
import {disembark,near as withinReach} from './transport.js'

// Cache only static terrain probes, never decisions, contacts or unit IDs.
// Own entities retain identity between rounds, but not after a save reload.
const plans=new WeakMap()
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
function route(town,settings,attempt){
  worldSize(settings)
  const ptr=kernel.terrain_expedition(town.x,town.z,attempt)
  if(!ptr)return null
  const point=i=>{
    const [x,z]=new Float64Array(kernel.memory.buffer,ptr+i*16,2)
    return {x,z}
  }
  return {site:point(0),port:point(1),rally:point(2),sea:point(3),beach:point(4)}
}

export function expedition(view,town,own){
  const {settings}=view
  if(!view.transport||!isGenerated(settings)||settings.mapPlayers!==2||
    ![4,5].includes(settings.terrainKind))return
  const dock=own.find(e=>e.type==='dock')
  const ships=own.filter(e=>e.transport)
  const fleet={ships,aboard:ships.reduce((n,s)=>n+s.passengers.length,0)}
  // After losing the town, collect the expedition from the opposite coast
  // and bring it back to a surviving outpost. Never query the spawn table.
  const base=town??own.find(e=>e.type==='settlement')??own.find(e=>e.type==='barracks')
  if(!town&&!ships.length)return fleet
  // With no buildings left, keep one soldier at the rendezvous. Identity
  // and position are part of the save, so reloads need no separate AI log.
  const soldiers=base?[]:own.filter(e=>e.type==='soldier')
  const guard=soldiers.reduce((a,b)=>!a||b.id<a.id?b:a,null)
  if(!base){
    if(!guard)return fleet
    const local=soldiers.filter(e=>kernel.expedition_home(e.x,e.z,guard.x,guard.z))
    if(!kernel.expedition_relay(!guard.order,local.length,fleet.aboard))return fleet
  }
  const origin=town??guard??{x:-base.x,z:-base.z}
  const key=base??guard
  let routes=plans.get(key)
  if(!routes||routes.settings!==settings||routes.x!==origin.x||routes.z!==origin.z){
    routes={settings,points:[],x:origin.x,z:origin.z}
    plans.set(key,routes)
  }
  for(let i=0;i<8;i++){
    if(!(i in routes.points))routes.points[i]=route(origin,settings,i)
    const points=routes.points[i]
    if(!points)continue
    if(!town&&settings.terrainKind===5&&
      !kernel.expedition_outer_shore(points.beach.x,points.beach.z,worldSize(settings)))continue
    if(town&&(dock?distance(dock,points.site)>.01:
      checkSite(view.entities,town.owner,'dock',points.site,settings).error))continue
    return {...points,dock,...fleet,origin,guard}
  }
  if(!town)return fleet
}

// Only evaluate seen types against the player's unlocked training options.
export function counter(profile,p,enemy,fallback,funds){
  const target=catalogue(profile).byId.get(enemy?.unit)
  if(!target)return fallback
  let best=0,choice=fallback
  for(const u of barracksOptions(profile,p).train){
    if(Object.entries(u.price).some(([k,n])=>n>funds[k]))continue
    const score=kernel.expedition_score(damage(profile,u.object,target.object),
      damage(profile,target.object,u.object),u.interval,u.hp)
    if(score>best){best=score;choice=u}
  }
  return choice
}

// Use only current contacts. Other buildings still block movement but
// never enter the prefix of attackable obstacles passed to Rust.
export function breachTarget(view,group,target){
  if(target.type!=='soldier'||group.some(e=>e.order))return target
  const unit=group.reduce((a,b)=>distance(a,target)<=distance(b,target)?a:b)
  const {profile}=view.settings,weapon=catalogue(profile).byId.get(unit.unit)
  if(!weapon)return target
  const sites=[],other=[]
  for(const e of view.entities){
    if(e.owner<0||!e.hp||e.remembered||e.planned||['villager','soldier','priest','prophet','boat','farm'].includes(e.type))continue
    if(hostile(view,unit.owner,e.owner)&&damage(profile,weapon.object,structureID(profile,e.type)))sites.push(e)
    else other.push(e)
  }
  if(!sites.length)return target
  worldSize(view.settings)
  const blocks=sites.concat(other)
  const ptr=kernel.terrain_blocks(blocks.length)
  const data=new Float64Array(kernel.memory.buffer,ptr,blocks.length*3)
  for(const [i,e] of blocks.entries())data.set([e.x,e.z,footprint(e)],3*i)
  const index=kernel.terrain_breach(unit.x,unit.z,target.x,target.z,effectiveRange(view,unit,weapon),sites.length)
  return sites[index]??target
}

// Keep melee units marching when only a ranged ally can reach a ship.
// A boat alone is neither a land raid nor a reason to suspend departures.
function shoreFire(result,view,army,boats){
  if(!boats.length)return army
  const {profile}=view.settings,boatObject=structureID(profile,'boat')
  const {byId}=catalogue(profile)
  const shots=new Map()
  const free=army.filter(unit=>{
    const weapon=byId.get(unit.unit)
    if(!weapon||!damage(profile,weapon.object,boatObject))return true
    const range=effectiveRange(view,unit,weapon)
    let target,nearest=Infinity
    for(const boat of boats){
      const d=distance(unit,boat)
      if(!kernel.expedition_shot(d,kernel.weapon_reach(range,footprint(boat)),nearest))continue
      nearest=d
      target=boat
    }
    if(!target)return true
    if(unit.order?.type!=='attack'||unit.order.target!==target.id){
      if(!shots.has(target.id))shots.set(target.id,[])
      shots.get(target.id).push(unit.id)
    }
    return false
  })
  for(const [target,ids] of shots)result.push({type:'attack',ids,target})
  return free
}

// Keep a single shadow beach for this decision so later boats cannot
// claim places already assigned to an earlier landing.
function tryLanding(result,landing,ship,point,goals=[]){
  const copy={...ship,passengers:ship.passengers.map(e=>({...e}))}
  const exits=copy.passengers
  if(disembark(landing,[copy],point))return false
  // Check the actual spread of the group, not just the requested centre.
  // Undo the shadow reservation if the group cannot reach a common target.
  if(goals.length&&!goals.some(goal=>exits.every(unit=>terrainPath(landing.settings,unit,goal)))){
    landing.entities.length-=exits.length
    return false
  }
  result.push({type:'disembark',ids:[ship.id],...point})
  return true
}

// Boarding preserves a passenger's previous land position in saves.
// Use that point to recover the far shore without storing an AI waypoint.
function rescue(result,view,ships,army,visible){
  const cargo=ships.flatMap(s=>s.passengers)
  if(army.length+cargo.length!==1)return false
  const unit=army[0]??cargo[0]
  if(unit.type!=='soldier'||!ships.length)return false
  const home=e=>kernel.expedition_home(e.x,e.z,unit.x,unit.z)
  const ship=cargo.length?ships.find(s=>s.passengers.length):
    ships.reduce((a,b)=>distance(a,unit)<=distance(b,unit)?a:b)
  if(cargo.length){
    if(ship.order||!home(ship))return false
  }else{
    const contact=visible.some(e=>e.type!=='boat'&&home(e))
    if(!kernel.expedition_rescue(unit.owner,view.tick,!unit.order&&!ship.order,contact))return false
  }
  if(cargo.length||withinReach(view.settings,ship,unit)){
    worldSize(view.settings)
    const ptr=kernel.terrain_rescue(ship.x,ship.z,unit.x,unit.z)
    if(!ptr)return false
    if(!cargo.length){
      result.push({type:'board',ids:[unit.id],target:ship.id})
      return true
    }
    const [x,z]=new Float64Array(kernel.memory.buffer,ptr,2)
    result.push({type:'move',ids:[ship.id],x,z})
    return true
  }
  for(let i=0;i<8;i++){
    const path=route(unit,view.settings,i)
    if(!path)continue
    result.push({type:'move',ids:[ship.id],...path.port})
    result.push({type:'move',ids:[unit.id],...path.rally})
    return true
  }
  return false
}

function stranded(result,view,ships,army,visible,focus,scout){
  if(rescue(result,view,ships,army,visible))return
  const landing={...view,entities:view.entities.slice()}
  const goals=visible.filter(e=>e.type!=='boat'&&!e.remembered)
  for(const ship of ships){
    if(ship.order||!ship.passengers.length)continue
    const unload=targets=>{
      for(let i=0;i<16;i++){
        const point={x:ship.x+kernel.expedition_beach(i,0),z:ship.z+kernel.expedition_beach(i,1)}
        if(tryLanding(result,landing,ship,point,targets))return true
      }
      return false
    }
    if(unload(goals)||!goals.length)continue
    worldSize(view.settings)
    const target=landingTarget([ship],goals)
    const ptr=kernel.terrain_relief(ship.x,ship.z,target.x,target.z)
    if(ptr){
      const [x,z]=new Float64Array(kernel.memory.buffer,ptr,2)
      result.push({type:'move',ids:[ship.id],x,z})
    }else unload([])
  }
  if(!army.length)return
  const [first]=army
  const side=e=>kernel.expedition_home(e.x,e.z,first.x,first.z)
  const boats=visible.filter(e=>e.type==='boat')
  for(const half of [0,1]){
    const units=army.filter(e=>side(e)===half)
    if(!units.length)continue
    const foes=visible.filter(e=>e.type!=='boat'&&side(e)===half)
    if(foes.length)focus(result,units,foes)
    else scout(shoreFire(result,view,units,boats),e=>side(e)===half,view.settings.terrainKind===5&&units.length<army.length)
  }
}

function landingTarget(group,foes){
  let best=Infinity,target
  for(const enemy of foes){
    const mean=group.reduce((sum,e)=>sum+distance(e,enemy),0)/group.length
    const engaged=group.some(e=>e.order?.type==='attack'&&e.order.target===enemy.id)
    const score=kernel.expedition_target(mean,enemy.hp,enemy.maxHp,engaged)
    if(score<best||score===best&&enemy.id<target.id){best=score;target=enemy}
  }
  return target
}

export function islandOrders(result,view,plan,troops,visible,launch,focus,scout){
  const {ships,port,rally,sea,beach,origin:town}=plan
  if(!town)return stranded(result,view,ships,troops,visible,focus,scout)
  const home=e=>kernel.expedition_home(e.x,e.z,town.x,town.z)
  const defenders=troops.filter(home),away=troops.filter(e=>!home(e))
  const land=visible.filter(e=>e.type!=='boat'),boats=visible.filter(e=>e.type==='boat')
  const raid=land.filter(home),field=land.filter(e=>!home(e))
  const move=(units,point,engage=false)=>{
    const ids=units.filter(e=>e.order?.type!=='move'||distance(e.order,point)>1).map(e=>e.id)
    if(ids.length)result.push({type:'move',ids,...point,engage})
  }
  if(raid.length&&defenders.length)focus(result,defenders,raid)
  if(away.length){
    const foes=field.filter(e=>e.type==='soldier')
    const retreat=away.filter(e=>kernel.expedition_withdraw(e.hp,e.maxHp,away.length,foes.length))
    move(retreat.filter(e=>distance(e,beach)>2),beach)
    const group=away.filter(e=>!retreat.includes(e))
    if(field.length&&group.length){
      const threats=field.filter(e=>e.type==='soldier'||e.type==='priest'||e.type==='prophet')
      const workers=kernel.expedition_raid(view.tick,group.length,threats.length)?
        field.filter(e=>e.type==='villager'):[]
      const target=workers.length?landingTarget(group,workers):kernel.expedition_coordinate(view.settings.terrainKind===5,view.tick,threats.length)?
        landingTarget(group,threats):null
      focus(result,group,target?[target]:field)
    }else {
      const free=shoreFire(result,view,group,boats)
      move(free.filter(e=>!e.order||boats.some(b=>b.id===e.order.target)),{x:-town.x,z:-town.z},true)
    }
  }
  // Only the guard is free during muster. Do not issue both a boarding
  // order and an attack to the same soldier on this decision tick.
  if(!raid.length&&defenders.length&&boats.length){
    const guard=plan.guard??defenders.reduce((a,b)=>distance(a,rally)>distance(b,rally)?a:b)
    const pursuing=guard.order?.type==='attack'&&boats.some(b=>b.id===guard.order.target)
    if(!guard.order||pursuing){
      const free=shoreFire(result,view,[guard],boats)
      if(pursuing)move(free,rally)
    }
  }
  if(!ships.length)return
  const pool=defenders.slice().sort((a,b)=>Number(a===plan.guard)-Number(b===plan.guard)||
    distance(a,rally)-distance(b,rally))
  let landing
  for(const ship of ships){
    const phase=kernel.expedition_ferry(!!ship.order,ship.passengers.length>0,
      distance(ship,sea),distance(ship,port),view.tick>=launch)
    // Discriminants of terrain::expedition::Ferry.
    if(phase===1){
      const wait=ships.some(other=>!other.passengers.length)&&!raid.length&&
        kernel.expedition_convoy(view.settings.terrainKind===5,view.players[ship.owner].epoch,
          defenders.length,distance(ship,port),view.tick)
      if(!wait)move([ship],sea)
    }
    if(phase===3)move([ship],port)
    if(phase===2){
      // Probe only the filtered view. Never mutate the shared passengers.
      landing??={...view,entities:view.entities.slice()}
      const dx=beach.x-ship.x,dz=beach.z-ship.z
      for(let i=0;i<13;i++){
        const offset=kernel.shore_offset(i)/Math.hypot(dx,dz)
        const point={x:beach.x+dz*offset,z:beach.z-dx*offset}
        if(tryLanding(result,landing,ship,point))break
      }
    }
    if(phase!==4)continue
    const count=kernel.expedition_size(pool.length,raid.length>0)
    const group=pool.splice(0,count)
    const ready=group.filter(e=>withinReach(view.settings,ship,e))
    if(kernel.expedition_depart(ready.length,count,view.tick-launch))
      result.push({type:'board',ids:ready.map(e=>e.id),target:ship.id})
    else move(group.filter(e=>!ready.includes(e)),rally)
  }
}
