import {kernel} from '../web/kernel.js'
import {barracksOptions,catalogue} from '../web/army.js'
import {worldSize,isGenerated,landPoint} from '../web/terrain-rules.js'
import {effectiveRange} from './sim.js'
import {checkSite,footprint} from '../web/construction.js'
import {damage,structureID} from './damage.js'
import {disembark} from './transport.js'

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
  if(!town||!view.transport||!isGenerated(settings)||settings.mapPlayers!==2||
    ![4,5].includes(settings.terrainKind))return
  const dock=own.find(e=>e.type==='dock')
  const ship=own.find(e=>e.transport)
  let routes=plans.get(town)
  if(!routes||routes.settings!==settings){
    routes={settings,points:[]}
    plans.set(town,routes)
  }
  for(let i=0;i<8;i++){
    if(!(i in routes.points))routes.points[i]=route(town,settings,i)
    const points=routes.points[i]
    if(!points)continue
    if(dock?distance(dock,points.site)>.01:
      checkSite(view.entities,town.owner,'dock',points.site,settings).error)continue
    return {...points,dock,ship}
  }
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
      if(!kernel.expedition_shot(d,range+footprint(boat),nearest))continue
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

export function islandOrders(result,view,plan,town,troops,visible,launch,focus){
  const {ship,port,rally,sea,beach}=plan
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
    if(field.length&&group.length)focus(result,group,field)
    else {
      const free=shoreFire(result,view,group,boats)
      move(free.filter(e=>!e.order||boats.some(b=>b.id===e.order.target)),{x:-town.x,z:-town.z},true)
    }
  }
  // Only the guard is free during muster. Do not issue both a boarding
  // order and an attack to the same soldier on this decision tick.
  if(!raid.length&&defenders.length&&boats.length){
    const guard=defenders.reduce((a,b)=>distance(a,rally)>distance(b,rally)?a:b)
    const pursuing=guard.order?.type==='attack'&&boats.some(b=>b.id===guard.order.target)
    if(!guard.order||pursuing){
      const free=shoreFire(result,view,[guard],boats)
      if(pursuing)move(free,rally)
    }
  }
  if(!ship)return
  const phase=kernel.expedition_ferry(!!ship.order,ship.passengers.length>0,
    distance(ship,sea),distance(ship,port),view.tick>=launch)
  // Discriminants of terrain::expedition::Ferry.
  if(phase===1)return move([ship],sea)
  if(phase===3)return move([ship],port)
  if(phase===2){
    // Probe only the filtered view. Never mutate the shared passengers.
    const copy={...ship,passengers:ship.passengers.map(e=>({...e}))}
    const dx=beach.x-ship.x,dz=beach.z-ship.z
    for(let i=0;i<13;i++){
      const offset=kernel.shore_offset(i)/Math.hypot(dx,dz)
      const point={x:beach.x+dz*offset,z:beach.z-dx*offset}
      if(!disembark({...view,entities:view.entities.slice()},[copy],point)){
        result.push({type:'disembark',ids:[ship.id],...point})
        break
      }
    }
    return
  }
  if(phase!==4)return
  const count=kernel.expedition_size(defenders.length,raid.length>0)
  const group=defenders.sort((a,b)=>distance(a,rally)-distance(b,rally)).slice(0,count)
  const ready=group.filter(e=>kernel.shore_transfer(ship.x,ship.z,e.x,e.z,false)&&landPoint(view.settings,e.x,e.z,.35))
  if(kernel.expedition_depart(ready.length,count,view.tick-launch))
    result.push({type:'board',ids:ready.map(e=>e.id),target:ship.id})
  else move(group.filter(e=>!ready.includes(e)),rally)
}
