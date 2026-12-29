import {costs} from './sim.js'
import {population} from '../web/population.js'
import {buildingCosts} from '../web/construction.js'
import {techById} from '../web/research.js'

const yields={berries:'food',farm:'food',iron:'iron',gold:'gold',tree:'wood',stone:'stone'}
const empty=()=>({food:0,wood:0,iron:0,gold:0,stone:0})

// A newly issued gather order has no returning property. Only deposit sets
// it to false, so switching sources cannot interrupt an outbound new order.
export const availableWorker=w=>!w.load&&(!w.order||
  w.order.type==='gather'&&w.order.returning===false)

// Purchases are charged on enqueue. Count committed production towards the
// goal, then price only what remains after this decision's orders.
export function forecast({view,player,town,barracks,troops,workers,orders,limit,troop,offers,next}){
  const military=empty(),growth=empty()
  function add(bucket,price,count=1){
    for(const [key,value] of Object.entries(price))bucket[key]+=value*count
  }
  const queued=[...town.queue,...barracks.flatMap(b=>b.queue)]
  const planned=orders.filter(o=>o.type==='train')
  let free=Math.max(0,population(view,player).free-planned.length)
  const pending=kind=>queued.some(j=>j.kind===kind)||orders.some(o=>o.type===kind)
  const p=view.players[player]
  const citizens=workers.length+town.queue.filter(j=>j.kind==='villager').length+
    planned.filter(o=>o.kind==='villager').length
  const recruits=Math.min(free,Math.max(0,6-citizens))
  add(growth,costs.villager,recruits)
  free-=recruits
  const army=troops.length+queued.filter(j=>j.kind==='soldier').length+
    planned.filter(o=>o.kind!=='villager').length
  const gap=Math.min(free,Math.max(0,limit-army))
  if(troop)add(military,troop.price,gap)
  for(const u of offers){
    if(troops.some(e=>e.unit===u.previous)&&
       !queued.some(j=>j.kind==='upgrade'&&j.unit===u.id)&&
       !orders.some(o=>o.type==='upgrade'&&o.kind===u.id))add(military,u.upgrade.price)
  }
  if(p.epoch>=3&&!p.researched&&!pending('research'))add(growth,techById.get('research').price)
  if(next&&!pending('advance')){
    add(growth,next.price)
    const sites=barracks.length+orders.filter(o=>o.type==='build'&&o.kind==='barracks').length
    add(growth,buildingCosts.barracks,Math.max(0,next.required-sites))
  }
  return {military,growth}
}

export function assignWork(plan,funds,resources){
  const {workers,orders,town,view}=plan
  const reserved=new Set(orders.flatMap(o=>o.ids))
  const candidates=workers.filter(w=>availableWorker(w)&&!reserved.has(w.id))
  if(!candidates.length)return
  const {military,growth}=forecast(plan)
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
  // Prefer supplying the next production cycle over saving for distant
  // epochs. Keep a buffer for replacements and unexpected building losses.
  const buffer={food:150,wood:175,iron:90,gold:0,stone:0}
  const weight={food:3,wood:1,iron:1.15,gold:0,stone:0}
  for(const key of Object.keys(weight)){
    const stock=funds[key]+incoming[key]
    const need=military[key]+growth[key]+buffer[key]
    if(!need)continue
    if(key==='gold'&&stock<need)weight.gold=1
    const shortage=Math.max(0,need-stock)/need
    const urgent=military[key]>stock||key==='food'&&stock<90||key==='wood'&&stock<100
    weight[key]=weight[key]*Math.min(1,need/Math.max(1,stock))+shortage*2+(urgent?3:0)
  }
  // The mining depot shortens each iron trip. Fewer workers are needed
  // once it is operational and the immediate training budget is funded.
  if(view.entities.some(e=>e.owner===town.owner&&e.type==='settlement'&&!e.buildLeft)&&
     funds.iron>=military.iron)weight.iron*=.5
  if(funds.iron+incoming.iron>=military.iron+growth.iron+buffer.iron)weight.iron=0
  if(funds.wood>=growth.wood+2*buffer.wood&&funds.iron>=growth.iron&&funds.gold>=growth.gold)weight.food*=2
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
      if(score<=1.6*weight[from]/assigned[from])continue
      assigned[from]--
      occupancy.set(w.order.target,occupancy.get(w.order.target)-1)
    }
    const key=yields[best.type]
    orders.push({type:'gather',ids:[w.id],target:best.id})
    assigned[key]++
    occupancy.set(best.id,(occupancy.get(best.id)??0)+1)
  }
}
