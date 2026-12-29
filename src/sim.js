import {civic,isTown,isDepot,staffCount} from '../web/civic.js'
import {populate,nearestDepot,deposit} from './civic.js'
import {population,populationCost} from '../web/population.js'
import {archeryRange} from '../web/archery.js'
import {damage,structureID} from './damage.js'
import {catalogue,startUpgrades,productionOptions,canBuildRange,defaultTroop} from '../web/army.js'
import {equip,completeUpgrade} from './army.js'
import {technologies,techById,available,harvestCost} from '../web/research.js'
import {advancement,settingsFor} from '../web/epochs.js'
// River settlement scenario. All clocks are integer simulation ticks (10 Hz).
// EE catalogue IDs 308, 446, 439, 596 and 6. Costs and base HP come from
// the catalogue. Production uses a scenario speedup of 5x over nominal ms.
// Walking, harvesting, combat cadence, starting stocks and limits are tuning
// parameters pending measurements of full matches.
export const costs = {
  archery:archeryRange.price, settlement:{wood:100},
  barracks: { wood: 225 },
  villager: { food: 50 },
  soldier: { food: 30, iron: 30 },
  research: { food: 100, wood: 100 },
  granary:{wood:125}, farm:{wood:50},
}
const duration = { settlement:90, archery:archeryRange.ticks, barracks: 90, villager: 56, soldier: 64, research: 80, granary:60, farm:60 }
const health = { archery:archeryRange.hp, town:civic.town.hp, settlement:civic.settlement.hp, granary:civic.granary.hp, farm:100, barracks: 1500, villager: 65, soldier: 85 }
const yields = { farm:'food', tree: 'wood', berries: 'food', stone: 'stone', gold: 'gold', iron: 'iron' }
const starts = [[-10,16],[10,-16],[25,23],[-25,-23],[-33,34],[33,-34],[2,38],[-2,-38]]
const mobile = e => e.type === 'villager' || e.type === 'soldier'
const radius = e => isDepot(e.type) ? 3 : e.type === 'barracks' || e.type==='archery' ? 2 : e.type==='farm'||e.type==='granary'?1.65:e.owner === -1 ? 0.8 : 0.35
const distance = (a,b) => Math.hypot(a.x-b.x, a.z-b.z)
const onMap = ({x,z}) => Number.isFinite(x) && Number.isFinite(z) &&
  Math.max(Math.abs(x),Math.abs(z)) <= 50 && (Math.abs(z) >= 4 || Math.abs(x) < 5)

function spawn(game, type, owner, x, z) {
  const maxHp = health[type] ?? (type==='tree'?500:type==='berries'?2500:300000)
  const entity = { id: game.nextId++, type, owner, x, z, hp: maxHp, maxHp }
  if (mobile(entity)) Object.assign(entity, { order:null, cooldown:0 })
  else if (owner >= 0) Object.assign(entity, { queue:[], buildLeft:0 })
  game.entities.push(entity)
  return entity
}

export function createGame(count=2,input) {
  const settings=settingsFor(input)
  if (!Number.isInteger(count) || count < 1 || count > starts.length) throw new RangeError('player count')
  const game = { settings,tick:0, winner:null, players:[], entities:[], nextId:1 }
  for (let i=0; i<count; i++) {
    const [x,z] = starts[i], side = Math.sign(z)
    const stock=settings.stock==='deathmatch'?
      {food:15000,wood:15000,stone:5000,gold:10000,iron:10000}:
      {food:1200,wood:550,stone:200,gold:500,iron:650}
    const tech=technologies.filter(t=>t.epoch<settings.startEpoch).map(t=>t.id)
    const upgrades=startUpgrades(settings.profile,settings.startEpoch)
    game.players.push({...stock,epoch:settings.startEpoch,tech,upgrades,researched:tech.includes('research')})
    const place = (type, dx, dz, owner=i) => spawn(game,type,owner,x+side*dx,z+side*dz)
    place('town',0,0).staff=civic.town.min
    place('barracks',7,1)
    for (let j=0; j<4; j++) place('villager',j*1.3-1,-6)
    const troop=defaultTroop(settings.profile,game.players[i])
    for (let j=0; j<2; j++) equip(place('soldier',5+j*1.4,-3),troop)
    place('berries',-6,-3,-1)
    place('stone',-8,3,-1)
    place('iron',3,8,-1)
    place('gold',8,6,-1)
    for (let j=0; j<12; j++) place('tree',-9+j%4*2.15,6+Math.floor(j/4)*2+j%2*0.9,-1)
  }
  return game
}

function pay(player,kind,price=costs[kind]) {
  const entries = Object.entries(price)
  if (entries.some(([key,n]) => player[key]<n)) return false
  for (const [key,n] of entries) player[key]-=n
  return true
}

export function command(game,owner,cmd) {
  if (game.winner !== null) return 'finished'
  if (!Number.isInteger(owner) || !game.players[owner] || !cmd ||
      !Array.isArray(cmd.ids) || !cmd.ids.length || cmd.ids.length>200) return 'invalid'
  const ids = new Set(cmd.ids)
  const units = game.entities.filter(e => ids.has(e.id))
  if (units.length !== ids.size || units.some(e => e.owner!==owner)) return 'ownership'
  const { type, kind, x, z } = cmd
  const p = game.players[owner]
  const target = game.entities.find(e=>e.id===cmd.target)
  if(type==='rally'){
    const [site]=units
    if(units.length!==1||!['town','capital','barracks','archery'].includes(site.type)||site.buildLeft)return 'site'
    if(kind==='clear'){delete site.rally;return null}
    if(cmd.target!==undefined){
      if(!isTown(site.type)||!target?.hp||!Object.hasOwn(yields,target.type))return 'target'
      if(target.type==='farm'&&(target.owner!==owner||target.buildLeft))return 'target'
      site.rally={type:'gather',target:target.id,x:target.x,z:target.z}
    }else{
      if(!onMap(cmd))return 'position'
      site.rally={type:'move',x,z}
    }
    return null
  }
  if(type==='cancel'){
    const [site]=units
    const job=site.queue?.[0]
    if(units.length!==1||!job||job.kind!==kind)return 'site'
    const price=job.paid??(kind==='advance'?advancement(p,game.settings)?.price:techById.get(kind)?.price??costs[kind])
    if(!price)return 'invalid'
    // Scenario policy until the exact refund is measured in a running match.
    for(const [key,value] of Object.entries(price))p[key]+=value
    site.queue.shift()
    return null
  }
  if(type==='upgrade'){
    const [site]=units
    if(!p.upgrades||units.length!==1||!['barracks','archery'].includes(site.type)||site.buildLeft)return 'site'
    if(site.queue.length>=8)return 'queue'
    const unit=productionOptions(game.settings,p,site.type).upgrade.find(u=>u.id===kind)
    if(!unit)return 'epoch'
    if(game.entities.some(e=>e.owner===owner&&e.queue?.some(q=>q.kind==='upgrade'&&q.unit===kind)))return 'queued'
    const {price,ticks}=unit.upgrade
    if(!pay(p,kind,price))return 'resources'
    site.queue.push({kind:'upgrade',unit:kind,paid:price,left:ticks,total:ticks})
    return null
  }
  if (['research','advance','train'].includes(type)) {
    const site = units[0]
    let troop
    if(type==='train'&&kind!=='villager'&&p.upgrades){
      const profile=game.settings.profile
      troop=kind==='soldier'?defaultTroop(profile,p):productionOptions(game.settings,p,site.type).train.find(u=>u.id===kind)
      if(!troop)return 'invalid'
    }
    const job = troop?'soldier':type==='train' ? kind : type==='research' ? kind??'research' : type
    const tech=type==='research'?techById.get(job):null
    if(type==='research'&&(!tech||(!p.tech&&job!=='research')))return 'invalid'
    if (type==='train' && !['villager','soldier'].includes(job)) return 'invalid'
    const militarySite=troop && catalogue(game.settings.profile).foot.includes(troop)?'archery':'barracks'
    const requiredSite=tech?.site??(job==='soldier'?militarySite:'town')
    if (units.length!==1 || (site.type==='capital'?'town':site.type)!==requiredSite || site.buildLeft) return 'site'
    if (site.queue.length>=8) return 'queue'
    if (type!=='train' && site.queue.some(item=>item.kind===job)) return 'queued'
    if(tech&&p.tech){
      if(!available(p,tech))return 'epoch'
      if(game.entities.some(e=>e.owner===owner&&e.queue?.some(q=>q.kind===job)))return 'queued'
    }
    if (job==='research' && p.researched) return 'researched'
    const next=job==='advance'?advancement(p,game.settings):null
    if(job==='advance'&&game.entities.some(e=>e.owner===owner&&e.queue?.some(q=>q.kind==='advance')))return 'queued'
    if (job==='advance' && (!next ||
        game.entities.filter(e=>e.owner===owner && e.type==='barracks' && !e.buildLeft).length<next.required)) return 'prerequisite'
    if(type==='train' && population(game,owner).free<populationCost(troop?.id))return 'population'
    if (!pay(p,job,troop?.price??next?.price??tech?.price)) return 'resources'
    const ticks=troop?.ticks??next?.ticks??tech?.ticks??duration[job]
    const entry={kind:job,left:ticks,total:ticks}
    if(troop)Object.assign(entry,{unit:troop.id,paid:troop.price})
    if(next && game.settings)site.queue.splice(1,0,entry)
    else site.queue.push(entry)
    return null
  }
  if (!units.every(mobile)) return 'unit'
  let order
  if(type==='populate'){
    if(!units.every(e=>e.type==='villager'))return 'villager'
    if(!target||target.owner!==owner||!civic[target.type]||target.buildLeft)return 'site'
    if(staffCount(target)>=civic[target.type].max)return 'staffFull'
    order={type,target:target.id}
  }else if (type==='move') {
    if (!onMap(cmd)) return 'position'
    order = {type,x,z}
  } else if (type==='attack') {
    if (!target || target.owner===owner || target.owner===-1) return 'target'
    if(!units.some(e=>hit(game,e,target)>0))return 'targetClass'
    order = {type,target:target.id}
  } else if (type==='build' || type==='gather') {
    if (!units.every(e=>e.type==='villager')) return 'villager'
    if (type==='gather') {
      if (!target) return 'target'
      if(target.type==='farm'){
        if(target.owner!==owner||target.buildLeft||units.length!==1||
          !game.entities.some(e=>e.id===target.granary&&e.hp>0))return 'target'
        if(game.entities.some(e=>e.order?.type==='gather'&&e.order.target===target.id&&!ids.has(e.id)))return 'occupied'
      }else if(target.owner!==-1)return 'target'
      if(game.settings && ['stone','iron','gold'].includes(target.type)){
        const assigned=game.entities.filter(e=>e.order?.type==='gather'&&e.order.target===target.id&&!ids.has(e.id))
        if(assigned.length+units.length>6)return 'miners'
      }
      order = {type,target:target.id}
    } else if (target?.owner===owner && target.buildLeft) {
      order = {type,target:target.id}
    } else {
      const structure=kind??'barracks'
      if(!['farm','granary','barracks','archery','settlement'].includes(structure))return 'invalid'
      if(structure==='archery'?!canBuildRange(p):['farm','granary'].includes(structure) && (p.epoch<3||!game.settings))return 'epoch'
      const r=radius({type:structure,owner})
      if (!onMap(cmd) || Math.abs(z)<6 ||
          Math.max(Math.abs(x),Math.abs(z))>48) return 'position'
      let granary
      if(structure==='farm'){
        granary=game.entities.find(e=>e.type==='granary'&&e.owner===owner&&!e.buildLeft&&
          distance(e,cmd)<=6&&game.entities.filter(plot=>plot.granary===e.id).length<8)
        if(!granary)return 'granary'
      }
      if (game.entities.some(e=>!mobile(e) && distance(e,cmd)<radius(e)+r+.25)) return 'occupied'
      // Reserve all relocation spots before charging. A new foundation must
      // never displace opponents or strand its own builders inside the wall.
      const moves = new Map()
      for (const e of game.entities) {
        if (structure==='farm'||!mobile(e) || distance(e,cmd)>=r+radius(e)) continue
        if (e.owner!==owner) return 'occupied'
        const spot = freeExit(game,{x,z,type:structure},moves,e)
        if (!spot) return 'occupied'
        moves.set(e,spot)
      }
      if (!pay(p,structure)) return 'resources'
      for (const [e,spot] of moves) Object.assign(e,spot)
      const site = spawn(game,structure,owner,x,z)
      if(civic[structure])site.staff=0
      if(granary)site.granary=granary.id
      site.buildLeft = site.buildTotal = duration[structure]
      site.hp = 1
      order = {type,target:site.id}
    }
  } else return 'invalid'
  // Stable entity order makes the formation independent of selection order.
  const columns = Math.ceil(Math.sqrt(units.length))
  const rows = Math.ceil(units.length/columns)
  for (const [i,e] of units.entries()) {
    if(type==='attack'&&!hit(game,e,target))continue
    e.order = {...order}
    if (type==='move' && units.length>1) {
      const row = Math.floor(i/columns)
      const width = Math.min(columns,units.length-row*columns)
      const slot = {
        x:x+1.25*(i%columns-(width-1)/2),
        z:z+1.25*(row-(rows-1)/2),
      }
      if (onMap(slot)) Object.assign(e.order,slot)
    }
  }
  return null
}

// Production and relocation use the same clearance as walking. Wait when
// the exits are blocked rather than spawning on top of a unit or in water.
function freeExit(game,site,moves,worker) {
  const offset=worker ? Math.atan2(worker.z-site.z,worker.x-site.x) : 0
  for (let i=0;i<24;i++) {
    const angle=offset+Math.ceil(i/2)*(i%2 ? 1 : -1)*Math.PI/12
    const r=radius(site)+0.6
    const spot={x:site.x+r*Math.cos(angle),z:site.z+r*Math.sin(angle)}
    if (onMap(spot) && game.entities.every(e=>e===worker || !e.hp ||
        distance(spot,moves?.get(e)??e)>=radius(e)+0.36)) return spot
  }
  return null
}

// A visibility graph around circular building footprints and the two banks.
// Each edge is checked over its entire length, including entry and exit from
// the ford. Navigation data are derived from geometry and never saved.
const navCache=new WeakMap()
function navigation(game) {
  const buildings=game.entities.filter(e=>e.owner>=0 && !mobile(e) && e.type!=='farm')
  const cached=navCache.get(game)
  if (cached && buildings.length===cached.buildings.length &&
      buildings.every((e,i)=>e===cached.buildings[i])) return cached
  const nodes=[]
  for (const x of [-4.9,0,4.9]) for (const z of [-4,4]) nodes.push({x,z})
  for (const b of buildings) {
    // The chord between adjacent points must clear the inflated radius.
    const r=(radius(b)+0.36)/Math.cos(Math.PI/12)
    for (let i=0;i<12;i++) {
      const angle=Math.PI*i/6
      const node={x:b.x+r*Math.cos(angle),z:b.z+r*Math.sin(angle)}
      if (onMap(node)) nodes.push(node)
    }
  }
  const nav={buildings,nodes,edges:new Map()}
  navCache.set(game,nav)
  return nav
}

function clear(nav,a,b) {
  const dx=b.x-a.x, dz=b.z-a.z
  if (Math.min(a.z,b.z)<4 && Math.max(a.z,b.z)>-4 && dz) {
    for (const bank of [-4,4]) {
      const t=(bank-a.z)/dz
      if (t>=0 && t<=1 && Math.abs(a.x+t*dx)>=5) return false
    }
  }
  const len=dx*dx+dz*dz
  for (const site of nav.buildings) {
    if (site===b) continue
    const x=site.x-a.x,z=site.z-a.z
    const t=len ? Math.max(0,Math.min(1,(x*dx+z*dz)/len)) : 0
    if ((x-t*dx)**2+(z-t*dz)**2 < (radius(site)+0.35)**2) return false
  }
  return true
}

// A* with lazy adjacency. Open nodes are iterated in insertion order, giving
// stable tie breaks even when rebuilding the cache after a save/load.
function route(nav,start,end) {
  const open=new Set([start]), cost=new Map([[start,0]]), previous=new Map()
  while (open.size) {
    let next, best=Infinity
    for (const node of open) {
      const estimate=cost.get(node)+distance(node,end)
      if (estimate<best) { next=node; best=estimate }
    }
    open.delete(next)
    if (clear(nav,next,end)) {
      const path=[]
      for (let n=next;n!==start;n=previous.get(n)) path.push({x:n.x,z:n.z})
      return path
    }
    let edges=nav.edges.get(next)
    if (!edges) {
      edges=nav.nodes.filter(n=>n!==next && clear(nav,next,n))
      if (next!==start) nav.edges.set(next,edges)
    }
    for (const node of edges) {
      const g=cost.get(next)+distance(next,node)
      if (g>=(cost.get(node)??Infinity)) continue
      previous.set(node,next)
      cost.set(node,g)
      open.add(node)
    }
  }
  return null
}

function approach(nav,unit,target,reach) {
  const order=unit.order
  if (target===order) {
    // A formation slot can fall inside a building. Stop at its perimeter.
    const occupied=nav.buildings.find(b=>distance(b,target)<radius(b)+0.35)
    if (occupied) { target=occupied; reach=radius(occupied)+0.4 }
  }
  const d=distance(unit,target)
  if (d<=reach+1e-8) {
    delete order.path
    return true
  }
  let dest=target
  if (clear(nav,unit,target)) delete order.path
  else {
    let waypoint=order.path?.at(-1)
    if (!waypoint || !clear(nav,unit,waypoint)) {
      order.path=route(nav,unit,target)
      waypoint=order.path?.at(-1)
      if (!waypoint) {unit.order=null;return false}
    }
    dest=waypoint
  }
  const len=distance(unit,dest)
  const speed=unit.type==='soldier'?0.45:0.36
  const remaining=dest===target ? len-reach : len
  if (dest!==target && remaining<=speed) {
    unit.x=dest.x
    unit.z=dest.z
    order.path.pop()
  } else {
    const k=Math.min(speed,remaining)/len
    unit.x+=(dest.x-unit.x)*k
    unit.z+=(dest.z-unit.z)*k
  }
  return false
}

function hit(game,attacker,target){
  if(!game.players[attacker.owner].upgrades)return attacker.type==='soldier'?15:5
  const profile=game.settings.profile
  const {byId}=catalogue(profile)
  const object=e=>e.unit?byId.get(e.unit)?.object:structureID(profile,e.type)
  return damage(profile,object(attacker),object(target),{morale:target.morale??0})
}

function work(game,e,byId,nav) {
  const a=e.order, p=game.players[e.owner]
  const target=byId.get(a.target)
  if (a.type==='move') {
    if (approach(nav,e,a,0.01)) e.order=null
    return
  }
  if (a.type==='gather' && (a.returning || e.load && (!target?.hp || e.resource!==yields[target.type]))) {
    const store=target?.type==='farm'?byId.get(target.granary):null
    const town=store?.hp&&e.resource==='food'?store:nearestDepot(game,e)
    if (!town) e.order=null
    else if (approach(nav,e,town,radius(town)+0.4)) {
      deposit(p,e,town,target)
      delete e.source
      e.load=0
      a.returning=false
    }
    return
  }
  if (!target?.hp || a.type==='build' && !target.buildLeft) {e.order=null;return}
  if(a.type==='gather'&&target.type==='farm'&&!byId.get(target.granary)?.hp){e.order=null;return}
  const weapon=a.type==='attack'&&e.unit?catalogue(game.settings.profile).byId.get(e.unit):null
  const reach=weapon?radius(target)+Math.max(.7,weapon.range):
    target.type==='farm'?.5:radius(target)+.7
  if (!approach(nav,e,target,reach)) return
  if(a.type==='populate')populate(e,target)
  else if (a.type==='attack') {
    if (!e.cooldown) {
      const points=hit(game,e,target)
      if(!points){e.order=null;return}
      target.hp=Math.max(0,target.hp-points)
      // Same accelerated scenario clock as production (2 ticks per raw second).
      e.cooldown=weapon?Math.max(1,Math.round(weapon.interval*2)):10
      if(weapon&&weapon.range>1.5)e.shot={tick:game.tick,target:target.id}
      if (target.hp && target.type==='soldier' && !target.order && hit(game,target,e))
        target.order={type:'attack',target:e.id}
    }
  } else if (a.type==='build') {
    const previous=Math.floor((target.maxHp-1)*target.buildLeft/target.buildTotal)
    target.buildLeft--
    target.hp+=previous-Math.floor((target.maxHp-1)*target.buildLeft/target.buildTotal)
    if (!target.buildLeft) e.order=target.type==='farm'?{type:'gather',target:target.id}:null
  } else {
    e.resource=yields[target.type]
    // Hand Axe effect 827 reduces the time per wood unit by 15%.
    const interval=harvestCost(p,target.type)/(p.tech?1:100)
    a.effort=(a.effort??0)+(p.tech?1000:10)
    if (a.effort>=interval) {
      a.effort-=interval
      if(game.entities.some(site=>site.owner===e.owner&&site.staff!==undefined)){
        if(!e.load)e.source=target.id
        else if(e.source!==target.id)e.source=null
      }
      e.load=(e.load??0)+1
      if(target.type!=='farm')target.hp--
      if (e.load>=10 || !target.hp) a.returning=true
    }
  }
}

export function step(game) {
  if (game.winner!==null) return
  game.tick++
  const byId=new Map(game.entities.map(e=>[e.id,e]))
  const nav=navigation(game)
  for (const e of byId.values()) {
    if (!e.hp || e.owner===-1) continue
    if (e.cooldown) e.cooldown--
    if (e.order) work(game,e,byId,nav)
    const job=e.queue?.[0]
    if (!job || --job.left>0) continue
    let exit
    if (job.kind==='villager' || job.kind==='soldier') {
      exit=freeExit(game,e)
      if (!exit) { job.left=1; continue }
    }
    e.queue.shift()
    const p=game.players[e.owner]
    if (techById.has(job.kind)) {
      p.tech?.push(job.kind)
      if(job.kind==='research')p.researched=true
    }
    else if (job.kind==='advance') p.epoch++
    else if(job.kind==='upgrade')completeUpgrade(game,e.owner,job.unit)
    else {
      const recruit=spawn(game,job.kind,e.owner,exit.x,exit.z)
      if(job.unit)equip(recruit,catalogue(game.settings.profile).byId.get(job.unit))
      // Recheck exhausted sources and worker limits at graduation. On a
      // rejected assignment the recruit stays idle at the safe exit.
      if(e.rally)command(game,e.owner,{...e.rally,ids:[recruit.id]})
    }
  }
  game.entities=game.entities.filter(e=>e.hp>0)
  const alive=new Set(game.entities.filter(e=>e.owner>=0&&!['farm','granary'].includes(e.type)).map(e=>e.owner))
  if (game.players.length>1 && alive.size===1) game.winner=alive.values().next().value
}
