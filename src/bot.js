import {isTown,isDepot} from '../web/civic.js'
import {barracksOptions,defaultTroop} from '../web/army.js'
import {advancement} from '../web/epochs.js'
import { costs, hostile } from './sim.js'

// River scenario opponent. Decisions depend solely on the current player's
// view. All orders still go through the normal server checks, costs and queues.
const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z)
const nearest = (from,items) => items.reduce((best,e) =>
  !best || distance(from,e)<distance(from,best) ? e : best, null)
const resource = { berries:'food', iron:'iron', tree:'wood', gold:'gold', stone:'stone' }
const threat = { soldier:0, villager:1, barracks:2, archery:2, house:3, town:3, capital:3, settlement:4, granary:4, farm:5 }

function siteFor(town,entities) {
  const side=Math.sign(town.z)
  for (const [dx,dz] of [[0,-8],[-6,-7],[6,-7],[-12,0],[12,0],[0,13]]) {
    const x=town.x+side*dx, z=town.z+side*dz
    if (Math.abs(x)>48 || Math.abs(z)>48 || Math.abs(z)<6) continue
    const site={x,z}
    if (entities.every(e=>distance(e,site)>=(isDepot(e.type)?5.25:
        e.type==='barracks'||e.type==='archery'?4.25:e.owner<0?3.05:2.35))) return site
  }
  return null
}

function explore(view,origin,units) {
  // Probe the far bank opposite our own base first. If empty, sweep unexplored
  // land. No map of player starts or hidden entity positions is available.
  function unknown(x,z) {
    return view.vision[(z+50)*100+x+50]==='0'
  }
  const x=Math.round(-origin.x), z=Math.round(-origin.z)
  if (unknown(x,z)) return {x,z}
  const frontier=[]
  for(let z=-44; z<=44; z+=11) {
    if (!z) continue
    for(let x=-44; x<=44; x+=11) if (unknown(x,z)) frontier.push({x,z})
  }
  return nearest(units[0],frontier) ?? {x,z}
}

export function botCommands(view,player) {
  const p=view.players[player]
  if (!p || p.resigned || view.winner!==null) return []
  const own=view.entities.filter(e=>e.owner===player)
  const town=own.find(e=>isTown(e.type))
  const barracks=own.filter(e=>e.type==='barracks')
  const workers=own.filter(e=>e.type==='villager')
  const troops=own.filter(e=>e.type==='soldier')
  const enemies=view.entities.filter(e=>hostile(view,player,e.owner))
  const visible=enemies.filter(e=>!e.remembered)
  const resources=view.entities.filter(e=>e.owner===-1 && !e.remembered)
  const result=[]
  const next=advancement(p,view.settings)
  const required=next?.required??2
  const funds={...p}
  const pay = (kind,price) => {
    const entries=Object.entries(price??(kind==='advance'?next.price:costs[kind]))
    if (!entries.every(([key,n])=>funds[key]>=n)) return false
    for (const [key,n] of entries) funds[key]-=n
    return true
  }
  const idle=workers.filter(e=>!e.order)
  const building=barracks.find(e=>e.buildLeft)
  if (town && idle.length) {
    if (building && !workers.some(e=>e.order?.type==='build' && e.order.target===building.id)) {
      result.push({ type:'build',ids:[idle.shift().id],target:building.id })
    } else if (barracks.length<required) {
      const site=siteFor(town,view.entities)
      if (site && pay('barracks')) result.push({ type:'build',ids:[idle.shift().id],kind:'barracks',...site })
    }
    // Allocate by desired worker shares. Count current trips, including workers
    // carrying goods back to the town, to avoid disrupting deliveries.
    const desired={ food:3, iron:2, wood:barracks.length<required?2:1, gold:next&&p.gold<next.price.gold?2:0, stone:0 }
    const assigned={food:0,iron:0,wood:0,gold:0,stone:0}
    for(const w of workers) {
      const src=resources.find(e=>w.order?.target===e.id)
      if(src) assigned[resource[src.type]]++
    }
    for (const w of idle) {
      const choices=resources.filter(e=>desired[resource[e.type]]>0)
      const score=e=>desired[resource[e.type]]/(1+assigned[resource[e.type]])
      choices.sort((a,b)=>score(b)-score(a) || distance(a,town)-distance(b,town))
      const src=choices[0]
      if (!src) break
      result.push({type:'gather',ids:[w.id],target:src.id})
      assigned[resource[src.type]]++
    }
  }

  if (town && !town.queue.length) {
    if (p.epoch>=3 && !p.researched && pay('research')) result.push({type:'research',ids:[town.id]})
    else if (next && barracks.filter(b=>!b.buildLeft).length>=required && pay('advance'))
      result.push({type:'advance',ids:[town.id]})
    else if (workers.length<6 && (workers.length<3 || p.epoch>=4) && pay('villager'))
      result.push({type:'train',ids:[town.id],kind:'villager'})
  }
  let strength=troops.length+barracks.reduce((n,b)=>n+b.queue.length,0)
  const profile=view.settings?.profile
  const troop=p.upgrades&&defaultTroop(profile,p)
  const offers=p.upgrades?barracksOptions(profile,p).upgrade:[]
  const busy=new Set(barracks.flatMap(b=>b.queue.filter(j=>j.kind==='upgrade').map(j=>j.unit)))
  for (const b of barracks) {
    if (b.buildLeft || b.queue.length || strength>=10) continue
    if (next && p.epoch<=3 && !town?.queue.some(j=>j.kind==='advance') && strength>=5 &&
        !visible.length && town) continue
    const upgrade=offers.find(u=>!busy.has(u.id)&&troops.some(t=>t.unit===u.previous))
    if(upgrade&&pay('upgrade',upgrade.upgrade.price)){
      result.push({type:'upgrade',ids:[b.id],kind:upgrade.id})
      busy.add(upgrade.id)
      continue
    }
    if (pay('soldier',troop?.price)) {
      result.push({type:'train',ids:[b.id],kind:troop?.id??'soldier'})
      strength++
    }
  }

  const army=!town && !troops.length ? workers : troops
  if (!army.length) return result
  const origin=town ?? barracks[0] ?? army[0]
  if (visible.length) {
    // Focus fire on the nearest threat of the highest priority.
    const priority=Math.min(...visible.map(e=>threat[e.type]))
    const target=nearest(army[0],visible.filter(e=>threat[e.type]===priority))
    const ids=army.filter(e=>e.order?.type!=='attack' || e.order.target!==target.id).map(e=>e.id)
    if (ids.length) result.push({type:'attack',ids,target:target.id})
  } else if (view.tick>=600 || !town) {
    const ready=army.filter(e=>!e.order)
    if (ready.length) {
      const goal=nearest(ready[0],enemies) ?? explore(view,origin,ready)
      result.push({type:'move',ids:ready.map(e=>e.id),x:goal.x,z:goal.z})
    }
  }
  return result
}
