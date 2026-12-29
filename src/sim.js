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
      if (!pay(p,'barracks')) return 'resources'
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

// Route across the single ford. Approach the bank on the current side before
// entering the channel, and stay in the channel until reaching the far bank.
function approach(unit,target,reach) {
  let dest = target
  if (Math.abs(unit.x)>=5 && Math.sign(unit.z)*target.z<4)
    dest={x:0,z:Math.sign(unit.z)*4}
  else if (Math.abs(target.x)>=5 && Math.sign(target.z)*unit.z<4)
    dest={x:0,z:Math.sign(target.z)*4}
  const d=distance(unit,dest)
  if (dest===target && d<=reach) return true
  const k=Math.min(1,(unit.type==='soldier'?0.45:0.36)/d)
  unit.x+=(dest.x-unit.x)*k
  unit.z+=(dest.z-unit.z)*k
  return false
}

function work(game,e,byId) {
  const a=e.order, p=game.players[e.owner]
  const target=byId.get(a.target)
  if (a.type==='move') {
    if (approach(e,a,0.01)) e.order=null
    return
  }
  if (a.type==='gather' && (a.returning || e.load && (!target?.hp || e.resource!==yields[target.type]))) {
    const town=game.entities.find(t=>t.type==='town' && t.owner===e.owner && t.hp>0)
    if (!town) e.order=null
    else if (approach(e,town,radius(town)+0.4)) {
      p[e.resource]+=e.load
      e.load=0
      a.returning=false
    }
    return
  }
  if (!target?.hp || a.type==='build' && !target.buildLeft) {e.order=null;return}
  if (!approach(e,target,radius(target)+0.7)) return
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
  for (const e of byId.values()) {
    if (!e.hp || e.owner===-1) continue
    if (e.cooldown) e.cooldown--
    if (e.order) work(game,e,byId)
    const job=e.queue?.[0]
    if (!job || --job.left>0) continue
    e.queue.shift()
    const p=game.players[e.owner]
    if (job.kind==='research') p.researched=true
    else if (job.kind==='advance') p.epoch=4
    else spawn(game,job.kind,e.owner,e.x+(e.x>0?-1:1)*(radius(e)+0.75),e.z)
  }
  game.entities=game.entities.filter(e=>e.hp>0)
  const alive=new Set(game.entities.filter(e=>e.owner>=0).map(e=>e.owner))
  if (game.players.length>1 && alive.size===1) game.winner=alive.values().next().value
}
