// River settlement scenario. All clocks are integer simulation ticks (10 Hz).
// EE catalogue IDs 308, 446, 439, 596 and 6. Costs and base HP come from
// the catalogue. Production uses a scenario speedup of 5x over nominal ms.
// Walking, harvesting, combat cadence, starting stocks and limits are tuning
// parameters pending measurements of full matches.
export const costs = {
  barracks: { wood: 225 },
  villager: { food: 50 },
  soldier: { food: 30, iron: 30 },
  research: { food: 100, wood: 100 },
  advance: { food: 1000, gold: 500, iron: 500 },
}
const duration = { barracks: 90, villager: 56, soldier: 64, research: 80, advance: 270 }
const health = { town: 4000, barracks: 1500, villager: 65, soldier: 85 }
const yields = { tree: 'wood', berries: 'food', stone: 'stone', gold: 'gold', iron: 'iron' }
const starts = [[-10,16],[10,-16],[25,23],[-25,-23],[-33,34],[33,-34],[2,38],[-2,-38]]
const mobile = e => e.type === 'villager' || e.type === 'soldier'
const radius = e => e.type === 'town' ? 3 : e.type === 'barracks' ? 2 : e.owner === -1 ? 0.8 : 0.35
const distance = (a,b) => Math.hypot(a.x-b.x, a.z-b.z)
const onMap = ({x,z}) => Number.isFinite(x) && Number.isFinite(z) &&
  Math.max(Math.abs(x),Math.abs(z)) <= 50 && (Math.abs(z) >= 4 || Math.abs(x) < 5)

function spawn(game, type, owner, x, z) {
  const maxHp = health[type] ?? (type === 'tree' ? 150 : 600)
  const entity = { id: game.nextId++, type, owner, x, z, hp: maxHp, maxHp }
  if (mobile(entity)) Object.assign(entity, { order:null, cooldown:0 })
  else if (owner >= 0) Object.assign(entity, { queue:[], buildLeft:0 })
  game.entities.push(entity)
  return entity
}

export function createGame(count=2) {
  if (!Number.isInteger(count) || count < 1 || count > starts.length) throw new RangeError('player count')
  const game = { tick:0, winner:null, players:[], entities:[], nextId:1 }
  for (let i=0; i<count; i++) {
    const [x,z] = starts[i], side = Math.sign(z)
    game.players.push({ food:1200, wood:550, stone:200, gold:500, iron:650, epoch:3, researched:false })
    const place = (type, dx, dz, owner=i) => spawn(game,type,owner,x+side*dx,z+side*dz)
    place('town',0,0)
    place('barracks',7,1)
    for (let j=0; j<4; j++) place('villager',j*1.3-1,-6)
    for (let j=0; j<2; j++) place('soldier',5+j*1.4,-3)
    place('berries',-6,-3,-1)
    place('stone',-8,3,-1)
    place('iron',3,8,-1)
    place('gold',8,6,-1)
    for (let j=0; j<12; j++) place('tree',-9+j%4*2.15,6+Math.floor(j/4)*2+j%2*0.9,-1)
  }
  return game
}

function pay(player,kind) {
  const entries = Object.entries(costs[kind])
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
  if (['research','advance','train'].includes(type)) {
    const site = units[0]
    const job = type==='train' ? kind : type
    if (type==='train' && !['villager','soldier'].includes(job)) return 'invalid'
    if (units.length!==1 || site.type!==(job==='soldier'?'barracks':'town') || site.buildLeft) return 'site'
    if (site.queue.length>=8) return 'queue'
    if (type!=='train' && site.queue.some(item=>item.kind===job)) return 'queued'
    if (job==='research' && p.researched) return 'researched'
    if (job==='advance' && (p.epoch!==3 ||
        game.entities.filter(e=>e.owner===owner && e.type==='barracks' && !e.buildLeft).length<2)) return 'prerequisite'
    if (type==='train' && game.entities.reduce((n,e)=>n+(e.owner!==owner ? 0 : mobile(e) ? 1 :
        e.queue.filter(j=>j.kind==='villager'||j.kind==='soldier').length),0)>=200) return 'population'
    if (!pay(p,job)) return 'resources'
    site.queue.push({ kind:job, left:duration[job], total:duration[job] })
    return null
  }
  if (!units.every(mobile)) return 'unit'
  let order
  if (type==='move') {
    if (!onMap(cmd)) return 'position'
    order = {type,x,z}
  } else if (type==='attack') {
    if (!target || target.owner===owner || target.owner===-1) return 'target'
    order = {type,target:target.id}
  } else if (type==='build' || type==='gather') {
    if (!units.every(e=>e.type==='villager')) return 'villager'
    if (type==='gather') {
      if (!target || target.owner!==-1) return 'target'
      order = {type,target:target.id}
    } else if (target?.owner===owner && target.buildLeft) {
      order = {type,target:target.id}
    } else {
      if ((kind!==undefined && kind!=='barracks') || !onMap(cmd) || Math.abs(z)<6 ||
          Math.max(Math.abs(x),Math.abs(z))>48) return 'position'
      if (game.entities.some(e=>!mobile(e) && distance(e,cmd)<radius(e)+2.25)) return 'occupied'
      // Reserve all relocation spots before charging. A new foundation must
      // never displace opponents or strand its own builders inside the wall.
      const moves = new Map()
      for (const e of game.entities) {
        if (!mobile(e) || distance(e,cmd)>=2+radius(e)) continue
        if (e.owner!==owner) return 'occupied'
        const spot = freeExit(game,{x,z,type:'barracks'},moves,e)
        if (!spot) return 'occupied'
        moves.set(e,spot)
      }
      if (!pay(p,'barracks')) return 'resources'
      for (const [e,spot] of moves) Object.assign(e,spot)
      const site = spawn(game,'barracks',owner,x,z)
      site.buildLeft = site.buildTotal = duration.barracks
      site.hp = 1
      order = {type,target:site.id}
    }
  } else return 'invalid'
  // Stable entity order makes the formation independent of selection order.
  const columns = Math.ceil(Math.sqrt(units.length))
  const rows = Math.ceil(units.length/columns)
  for (const [i,e] of units.entries()) {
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
  const buildings=game.entities.filter(e=>e.owner>=0 && !mobile(e))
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

function work(game,e,byId,nav) {
  const a=e.order, p=game.players[e.owner]
  const target=byId.get(a.target)
  if (a.type==='move') {
    if (approach(nav,e,a,0.01)) e.order=null
    return
  }
  if (a.type==='gather' && (a.returning || e.load && (!target?.hp || e.resource!==yields[target.type]))) {
    const town=game.entities.find(t=>t.type==='town' && t.owner===e.owner && t.hp>0)
    if (!town) e.order=null
    else if (approach(nav,e,town,radius(town)+0.4)) {
      p[e.resource]+=e.load
      e.load=0
      a.returning=false
    }
    return
  }
  if (!target?.hp || a.type==='build' && !target.buildLeft) {e.order=null;return}
  if (!approach(nav,e,target,radius(target)+0.7)) return
  if (a.type==='attack') {
    if (!e.cooldown) {
      target.hp=Math.max(0,target.hp-(e.type==='soldier'?15:5))
      e.cooldown=10
      if (target.hp && target.type==='soldier' && !target.order) target.order={type:'attack',target:e.id}
    }
  } else if (a.type==='build') {
    const previous=Math.floor((target.maxHp-1)*target.buildLeft/target.buildTotal)
    target.buildLeft--
    target.hp+=previous-Math.floor((target.maxHp-1)*target.buildLeft/target.buildTotal)
    if (!target.buildLeft) e.order=null
  } else {
    e.resource=yields[target.type]
    // Hand Axe effect 827 reduces the time per wood unit by 15%.
    const interval=e.resource==='wood' && p.researched ? 17 : 20
    a.effort=(a.effort??0)+10
    if (a.effort>=interval) {
      a.effort-=interval
      e.load=(e.load??0)+1
      target.hp--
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
    if (job.kind==='research') p.researched=true
    else if (job.kind==='advance') p.epoch=4
    else spawn(game,job.kind,e.owner,exit.x,exit.z)
  }
  game.entities=game.entities.filter(e=>e.hp>0)
  const alive=new Set(game.entities.filter(e=>e.owner>=0).map(e=>e.owner))
  if (game.players.length>1 && alive.size===1) game.winner=alive.values().next().value
}
