import {farmOrder} from './bot-farms.js'
import {checkSite} from '../web/construction.js'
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

// Manual p. 30 describes Medium as the default. AoC readme_aoc.txt
// (Difficulty Settings) specifies relative aggression and frequency. Neither
// source nor the extracted unit AI transitions gives strategic wave timings.
// These 10 Hz river-scenario timings and army sizes are provisional for both
// profiles. They do not alter economic costs or the rate of production.
const easy={launch:900,limit:8}
const medium={launch:600,limit:10}
const hard={launch:300,limit:14}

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

// Place a depot just beyond a worked mine. The mineral deposit bonus
// requires a source within sqrt(20) metres. Leave the town side open for
// miners and test every candidate against the same rules as human orders.
function miningSite(view,town,workers,resources,own,visible){
  const depots=own.filter(e=>isDepot(e.type))
  if(depots.length>=2)return
  const mines=resources.filter(e=>['iron','gold','stone'].includes(e.type)&&
    e.hp>=100&&distance(town,e)>=8&&e.z*town.z>0&&
    !visible.some(enemy=>distance(enemy,e)<12))
  for(const mine of mines){
    const miner=workers.find(w=>w.order?.type==='gather'&&w.order.target===mine.id&&!w.load)
    if(!miner)continue
    const bearing=Math.atan2(mine.z-town.z,mine.x-town.x)
    for(const offset of [0,1,-1,2,-2,3,-3,4,-4]){
      const angle=bearing+offset*Math.PI/8
      const x=mine.x+4.25*Math.cos(angle),z=mine.z+4.25*Math.sin(angle)
      const index=Math.floor(z+50)*100+Math.floor(x+50)
      if(view.vision[index]!=='2'||checkSite(view.entities,town.owner,'settlement',{x,z}).error)continue
      return {type:'build',ids:[miner.id],kind:'settlement',x,z}
    }
  }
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

function focus(result,army,visible) {
  const priority=Math.min(...visible.map(e=>threat[e.type]))
  const target=nearest(army[0],visible.filter(e=>threat[e.type]===priority))
  const ids=army.filter(e=>e.order?.type!=='attack' || e.order.target!==target.id).map(e=>e.id)
  if (ids.length) result.push({type:'attack',ids,target:target.id})
}

function deploy(result,view,{level,army,town,barracks,enemies,visible}) {
  if (!army.length) return
  const nearby=town&&level!==medium?visible.filter(e=>distance(e,town)<=17):[]
  if (level===easy && town) {
    // Defend immediately, otherwise keep a guard and dispatch occasional
    // waves. Existing attacks finish before the next target is considered.
    if (nearby.length) return focus(result,army,nearby)
    if (view.tick<level.launch || view.tick%(visible.length?30:100)!==0) return
    const guard=army.length>2?nearest(town,army):null
    army=army.filter(e=>e!==guard&&e.order?.type!=='attack')
    if (!army.length) return
  }
  if (visible.length) {
    // Avoid pulling the entire assault back across the river to chase a
    // single raider. Split only if there are also confirmed targets ahead.
    if (level===hard && army.length>=4 && nearby.length && nearby.length<visible.length) {
      const field=visible.filter(e=>!nearby.includes(e))
      const ordered=army.slice().sort((a,b)=>distance(a,town)-distance(b,town))
      const defenders=Math.min(Math.floor(army.length/2),nearby.length+1)
      focus(result,ordered.slice(0,defenders),nearby)
      focus(result,ordered.slice(defenders),field)
    } else focus(result,army,visible)
  } else if (view.tick>=level.launch || !town) {
    const ready=army.filter(e=>!e.order)
    if (ready.length) {
      const origin=town??barracks[0]??army[0]
      const goal=nearest(ready[0],enemies) ?? explore(view,origin,ready)
      const move={type:'move',ids:ready.map(e=>e.id),x:goal.x,z:goal.z}
      if (level===hard) move.engage=true
      result.push(move)
    }
  }
}

export function botCommands(view,player) {
  const p=view.players[player]
  if (!p || p.resigned || view.winner!==null) return []
  const difficulty=view.settings?.difficulty
  const level=difficulty==='easy'?easy:difficulty==='hard'?hard:medium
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
  const building=own.find(e=>e.buildLeft)
  if(town&&!building&&workers.length){
    const order=farmOrder(view,town,own,workers,resources)
    if(order&&(order.type==='gather'||pay(order.kind)))result.push(order)
  }
  const idle=workers.filter(e=>!e.order&&result[0]?.ids[0]!==e.id)
  if(town&&!result.length&&!building&&workers.length>=4&&barracks.length>=2&&
    funds.wood>=costs.settlement.wood+(barracks.length<required?costs.barracks.wood:0)){
    const site=miningSite(view,town,workers,resources,own,visible)
    if(site&&pay('settlement'))result.push(site)
  }
  if (town && idle.length) {
    if (building && !workers.some(e=>e.order?.type==='build' && e.order.target===building.id)) {
      result.push({ type:'build',ids:[idle.shift().id],target:building.id })
    } else if (!result.length&&barracks.length<required) {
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
    if (b.buildLeft || b.queue.length || strength>=level.limit) continue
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
  deploy(result,view,{level,army,town,barracks,enemies,visible})
  return result
}
