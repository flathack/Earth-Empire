import {shiftPrice} from '../web/metallurgy.js'
import {kernel} from '../web/kernel.js'
import {buildPrice,refund,repairPayment} from '../web/construction.js'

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
  if(site.buildLeft){
    for(const key of Object.keys(shiftPrice(buildPrice(site.type,game.players[site.owner],game.forts),site.metalShift)))game.players[site.owner][key]+=refund(site,key,game.forts,game.players[site.owner])
  }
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

// Copy each result before the next Rust call reuses its output buffer.
function triple(ptr){
  return new Float64Array(kernel.memory.buffer,ptr,3)
}

export function repairQuote(maxHp,missing,workers,cost){
  const [hp,required,charge]=triple(kernel.repair_quote(maxHp,missing,workers,cost))
  return {hp,required,charge}
}

export function repair(site,workers,player,cost){
  for(const worker of workers){
    const order=worker.order
    if(!worker.hp||!site.hp||site.hp>=site.maxHp){worker.order=null;continue}
    order.elapsed=kernel.work_clock(order.elapsed??0)
    if(order.elapsed)continue
    const quotes=Object.entries(cost).map(([key,price])=>({
      key,...repairQuote(site.maxHp,site.maxHp-site.hp,workers.length,price)
    }))
    const payment=repairPayment(player,quotes)
    if(payment.some(q=>q.shortfall>0)){worker.order=null;continue}
    for(const q of payment)player[q.key]-=q.charge
    site.hp+=quotes[0].hp
  }
  if(site.hp===site.maxHp)for(const worker of workers)worker.order=null
}

// Rate per worker, one second of reference time per two simulation steps.
// Keep construction progress separate from combat damage.
export function construct(site,crew){
  if(!site.hp||!crew.length)return
  for(const worker of crew){
    const order=worker.order
    order.elapsed=kernel.work_clock(order.elapsed??0)
    if(order.elapsed)continue
    const done=site.completedHp??1
    const first=order.first===undefined?-1:order.first??0
    const [contribution,remaining,next]=triple(kernel.build_work(site.maxHp,site.buildTotal,done,crew.length,first))
    order.first=next||null
    site.hp+=contribution
    site.completedHp=done+contribution
    site.buildLeft=remaining
    if(!site.buildLeft){
      delete site.completedHp
      delete site.metalShift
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
