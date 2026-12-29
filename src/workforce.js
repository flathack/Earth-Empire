import {kernel} from '../web/kernel.js'
import {civilianTraining} from '../web/civilizations.js'
import {population} from '../web/population.js'
import {buildingCosts} from '../web/construction.js'
import {techById} from '../web/research.js'

const yields={berries:'food',farm:'food',iron:'iron',gold:'gold',tree:'wood',stone:'stone'}
const keys=['food','wood','stone','gold','iron']
const empty=()=>Object.fromEntries(keys.map(k=>[k,0]))

// A newly issued gather order has no returning property. Only deposit sets
// it to false, so switching sources cannot interrupt an outbound new order.
export const availableWorker=w=>!!kernel.worker_available(!!w.load,!w.order,
  w.order?.type==='gather'&&w.order.returning===false)

// Purchases are charged on enqueue. Count committed production towards the
// goal, then price only what remains after this decision's orders.
export function forecast(plan){
  const {military,growth}=workforcePlan(plan)
  return {military,growth}
}

function workforcePlan({view,player,town,barracks,troops,workers,orders,limit,troop,offers,next},funds,incoming){
  const queued=[...town.queue,...barracks.flatMap(b=>b.queue)]
  const planned=orders.filter(o=>o.type==='train')
  const free=Math.max(0,population(view,player).free-planned.length)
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
  const depot=view.entities.some(e=>e.owner===town.owner&&e.type==='settlement'&&!e.buildLeft)
  // The host resolves visible jobs and catalogue entries. earth-sim prices
  // the remaining population and returns the two budgets and priorities.
  const rows=[civilianTraining(p,'villager').price,troop?.price,upgrades,research,advance?.price,buildingCosts.barracks,funds,incoming]
  const data=new Float64Array(kernel.memory.buffer,kernel.workforce_buffer(),rows.length*keys.length)
  let i=0
  for(const row of rows)for(const key of keys)data[i++]=row?.[key]??0
  kernel.workforce_plan(free,citizens,army,limit,Math.max(0,(advance?.required??0)-sites),depot)
  const read=row=>Object.fromEntries(keys.map((k,i)=>[k,data[row*keys.length+i]]))
  return {military:read(0),growth:read(1),weight:read(2)}
}

export function assignWork(plan,funds,resources){
  const {workers,orders,town,view}=plan
  const reserved=new Set(orders.flatMap(o=>o.ids))
  const candidates=workers.filter(w=>availableWorker(w)&&!reserved.has(w.id))
  if(!candidates.length)return
  const assigned=empty(),incoming=empty(),occupancy=new Map()
  const byId=new Map(view.entities.map(e=>[e.id,e]))
  for(const w of workers){
    if(reserved.has(w.id)||w.order?.type!=='gather')continue
    const id=w.order.target,key=yields[byId.get(id)?.type]
    if(w.load&&w.resource in incoming)incoming[w.resource]+=w.load
    if(!key)continue
    assigned[key]++
    occupancy.set(id,(occupancy.get(id)??0)+1)
  }
  const {weight}=workforcePlan(plan,funds,incoming)
  const sources=resources.filter(e=>e.hp>0&&weight[yields[e.type]]>0)
  const distance=e=>Math.hypot(e.x-town.x,e.z-town.z)
  sources.sort((a,b)=>distance(a)-distance(b)||a.id-b.id)
  for(const w of candidates){
    const from=yields[byId.get(w.order?.target)?.type]
    if(from==='food'&&byId.get(w.order.target).type==='farm')continue
    let best,score=0
    for(const site of sources){
      const key=yields[site.type]
      if(key===from||(occupancy.get(site.id)??0)>=6&&['iron','gold','stone'].includes(site.type))continue
      const value=weight[key]/(1+assigned[key])
      if(value>score){best=site;score=value}
    }
    if(!best)continue
    // Require a material gain to disturb an existing assignment. Count
    // earlier switches in this decision before routing the next worker.
    if(from){
      if(!kernel.worker_switch(score,weight[from],assigned[from]))continue
      assigned[from]--
      occupancy.set(w.order.target,occupancy.get(w.order.target)-1)
    }
    const key=yields[best.type]
    orders.push({type:'gather',ids:[w.id],target:best.id})
    assigned[key]++
    occupancy.set(best.id,(occupancy.get(best.id)??0)+1)
  }
}
