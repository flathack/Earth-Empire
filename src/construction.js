import {buildingCosts,refund} from '../web/construction.js'

export function schedule(worker,site,append){
  const current=worker.order
  if(current?.type!=='build'){
    worker.order={type:'build',target:site}
    return
  }
  const queue=[current.target,...current.pending??[]].filter(id=>id!==site)
  if(append)queue.push(site)
  else queue.unshift(site)
  worker.order={type:'build',target:queue.shift()}
  if(queue.length)worker.order.pending=queue
}

export function resume(worker,previous){
  if(!previous.pending?.length)return
  const [target,...pending]=previous.pending
  worker.order={type:'build',target}
  if(pending.length)worker.order.pending=pending
}

export function removeSite(game,site){
  for(const key of Object.keys(buildingCosts[site.type]))game.players[site.owner][key]+=refund(site,key)
  site.hp=0
  for(const unit of game.entities){
    const order=unit.order
    if(!order)continue
    if(order.target===site.id){
      unit.order=null
      if(order.type==='build')resume(unit,order)
    }else if(order.pending?.includes(site.id)){
      order.pending=order.pending.filter(id=>id!==site.id)
      if(!order.pending.length)delete order.pending
    }
  }
  game.entities=game.entities.filter(e=>e!==site)
}

// The extracted unit interval is 1000 ms, or two river-scenario ticks.
// Each worker pays separately for the HP it actually restores. The original
// availability check has a small tolerance absent in the final debit.
export function repairQuote(maxHp,missing,workers,wood){
  const base=Math.ceil(maxHp/100)
  const hp=Math.min(missing,Math.ceil(base*3/(workers+2)))
  const raw=wood*Math.fround(hp/maxHp)
  return {hp,required:Math.trunc(raw+.0001),charge:Math.trunc(raw)}
}

export function repair(site,workers,player,cost){
  for(const worker of workers){
    const order=worker.order
    if(!worker.hp||!site.hp||site.hp>=site.maxHp){worker.order=null;continue}
    order.elapsed=(order.elapsed??0)+1
    if(order.elapsed<2)continue
    order.elapsed=0
    const quotes=Object.entries(cost).map(([key,price])=>({
      key,...repairQuote(site.maxHp,site.maxHp-site.hp,workers.length,price)
    }))
    if(quotes.some(q=>player[q.key]<q.required)){worker.order=null;continue}
    for(const q of quotes)player[q.key]-=q.charge
    site.hp+=quotes[0].hp
  }
  if(site.hp===site.maxHp)for(const worker of workers)worker.order=null
}

// Rate per worker, one second of reference time per two simulation steps.
// Keep construction progress separate from combat damage.
export function construct(site,crew){
  if(!site.hp||!crew.length)return
  const n=crew.length
  const ms=site.buildTotal*500
  const amount=Math.ceil(Math.fround(1000*Math.fround(site.maxHp/(ms*3/(n+2)))/n))
  for(const worker of crew){
    const order=worker.order
    order.elapsed=(order.elapsed??0)+1
    if(order.elapsed<2)continue
    order.elapsed=0
    const advance=Math.max(0,order.first==null?amount:amount*2-order.first)
    if(order.first===undefined)order.first=amount
    else order.first=null
    const done=site.completedHp??1
    const contribution=Math.min(site.maxHp-done,advance)
    site.hp+=contribution
    site.completedHp=done+contribution
    site.buildLeft=Math.ceil(site.buildTotal*(site.maxHp-site.completedHp)/(site.maxHp-1))
    if(!site.buildLeft){
      delete site.completedHp
      let farmer=site.type==='farm'
      for(const unit of crew){
        const previous=unit.order
        unit.order=null
        resume(unit,previous)
        if(farmer&&!unit.order){
          unit.order={type:'gather',target:site.id}
          farmer=false
        }
      }
      break
    }
  }
}
