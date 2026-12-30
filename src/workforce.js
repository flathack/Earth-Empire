import {foundation,isTown} from '../web/civic.js'
import {siteLimit} from '../web/mining.js'
import {kernel} from '../web/kernel.js'
import {civilianTraining} from '../web/civilizations.js'
import {population,populationCost} from '../web/population.js'
import {buildPrice} from '../web/construction.js'
import {techById} from '../web/research.js'

const yields={berries:'food',farm:'food',iron:'iron',gold:'gold',tree:'wood',stone:'stone'}
const keys=['food','wood','stone','gold','iron']
const empty=()=>Object.fromEntries(keys.map(k=>[k,0]))

// A newly issued gather order has no returning property. Only deposit sets
// it to false, so switching sources cannot interrupt an outbound new order.
export const availableWorker=w=>!!kernel.worker_available(!!w.load,!w.order,
  w.order?.type==='gather'&&w.order.returning===false)

// population() includes paid queues and embarked troops, but not the
// commands this AI has already planned in the same decision tick.
export function remainingPlaces(view,player,orders){
  const reserved=orders.reduce((sum,o)=>sum+(o.type==='train'?populationCost(o.kind):0),0)
  return Math.max(0,population(view,player).free-reserved)
}

// Purchases are charged on enqueue. Count committed production towards the
// goal, then price only what remains after this decision's orders.
export function forecast(plan){
  const {military,growth}=workforcePlan(plan)
  return {military,growth}
}

function workforcePlan({view,player,town,barracks,troops,workers,orders,limit,troop,offers,next},funds,incoming){
  const queued=[...town.queue,...barracks.flatMap(b=>b.queue)]
  const planned=orders.filter(o=>o.type==='train')
  const free=remainingPlaces(view,player,planned)
  const pending=kind=>queued.some(j=>j.kind===kind)||orders.some(o=>o.type===kind)
  const p=view.players[player]
  const citizens=workers.length+town.queue.filter(j=>j.kind==='villager').length+
    planned.filter(o=>o.kind==='villager').length
  const army=troops.length+queued.filter(j=>j.kind==='soldier').length+
    planned.filter(o=>o.kind!=='villager'&&o.kind!=='transport').length
  const upgrades=empty()
  for(const u of offers){
    if(!troops.some(e=>e.unit===u.previous)||
       queued.some(j=>j.kind==='upgrade'&&j.unit===u.id)||
       orders.some(o=>o.type==='upgrade'&&o.kind===u.id))continue
    for(const [key,value] of Object.entries(u.upgrade.price))upgrades[key]+=value
  }
  const research=p.epoch>=3&&!p.researched&&!pending('research')?techById.get('research').price:null
  const advance=next&&!pending('advance')?next:null
  const sites=barracks.length+orders.filter(o=>o.type==='build'&&o.kind==='barracks').length
  const direct=foundation(view,player)==='town'
  const depot=view.entities.some(e=>e.owner===town.owner&&!e.buildLeft&&(e.type==='settlement'||
    direct&&e.id!==town.id&&isTown(e.type)&&e.buildTotal!==undefined))
  // The host resolves visible jobs and catalogue entries. earth-sim prices
  // the remaining population and returns the two budgets and priorities.
  const rows=[civilianTraining(p,'villager').price,troop?.price,upgrades,research,advance?.price,buildPrice('barracks',p),funds,incoming]
  const data=new Float64Array(kernel.memory.buffer,kernel.workforce_buffer(),rows.length*keys.length)
  let i=0
  for(const row of rows)for(const key of keys)data[i++]=row?.[key]??0
  kernel.workforce_plan(free,citizens,army,limit,Math.max(0,(advance?.required??0)-sites),depot,p.metallurgy===1)
  const read=row=>Object.fromEntries(keys.map((k,i)=>[k,data[row*keys.length+i]]))
  return {military:read(0),growth:read(1),weight:read(2)}
}

export function assignWork(plan,funds,resources){
  const {workers,orders,town,view}=plan
  const reserved=new Set(orders.flatMap(o=>o.ids))
  const crew=workers.filter(w=>!reserved.has(w.id))
  if(!crew.some(availableWorker))return
  const incoming=empty()
  for(const w of crew){
    if(w.order?.type==='gather'&&w.load&&w.resource in incoming)incoming[w.resource]+=w.load
  }
  const {weight}=workforcePlan(plan,funds,incoming)
  const sources=resources.filter(e=>e.hp>0&&weight[yields[e.type]]>0)
  const distance=e=>Math.hypot(e.x-town.x,e.z-town.z)
  sources.sort((a,b)=>distance(a)-distance(b)||a.id-b.id)

  // Existing work still counts when a site is no longer offered. Append
  // those targets as unavailable rows, using only the player's own view.
  const offered=sources.length
  const slots=new Map(sources.map((e,i)=>[e.id,i+1]))
  const byId=new Map(view.entities.map(e=>[e.id,e]))
  for(const w of crew){
    if(w.order?.type!=='gather'||slots.has(w.order.target))continue
    const site=byId.get(w.order.target)
    if(site&&yields[site.type])slots.set(site.id,sources.push(site))
  }
  // Allocation may grow WASM memory. Read the buffer only afterwards.
  const rows=sources.length+crew.length
  const ptr=kernel.allocation_buffer(rows)
  const data=new Uint32Array(kernel.memory.buffer,ptr,3*rows)
  sources.forEach((site,i)=>{
    data[3*i]=site.type==='farm'?5:keys.indexOf(yields[site.type])
    data[3*i+1]=i<offered
  })
  const jobs=data.subarray(3*sources.length)
  crew.forEach((w,i)=>{
    jobs[3*i]=w.order?.type==='gather'?slots.get(w.order.target)??0:0
    jobs[3*i+1]=availableWorker(w)
  })
  kernel.allocate_work(sources.length,view.players[plan.player].metallurgy===1,
    siteLimit(view,plan.player,true),siteLimit(view,plan.player,false))
  crew.forEach((w,i)=>{
    const slot=jobs[3*i+2]
    if(slot)orders.push({type:'gather',ids:[w.id],target:sources[slot-1].id})
  })
}
