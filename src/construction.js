import {shiftPrice} from '../web/metallurgy.js'
import {kernel} from '../web/kernel.js'
import {buildPrice,refund} from '../web/construction.js'
import {resources} from '../web/tribute.js'

const HEADER=16

function writeQueue(pending){
  const len=pending?.length??0
  const ptr=kernel.build_queue_buffer(len)
  if(len)new Uint32Array(kernel.memory.buffer,ptr,len).set(pending)
  return len
}

function readQueue(count){
  return new Uint32Array(kernel.memory.buffer,kernel.build_queue_buffer(0),count)
}

export function schedule(worker,site,append){
  const current=worker.order,active=current?.type==='build'
  const len=writeQueue(active?current.pending:null)
  const count=kernel.build_queue_schedule(active,active?current.target:0,len,site,!!append)
  if(!count){worker.order=null;return}
  const out=readQueue(count)
  const order={type:'build',target:out[0]}
  if(count>1)order.pending=Array.from(out.subarray(1))
  worker.order=order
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
    if(order.type==='build'&&(order.target===site.id||order.pending?.includes(site.id))){
      const len=writeQueue(order.pending)
      const count=kernel.build_queue_remove(order.target,len,site.id)
      if(!count){unit.order=null;continue}
      const out=readQueue(count)
      if(out[0]!==order.target){
        unit.order={type:'build',target:out[0]}
        if(count>1)unit.order.pending=Array.from(out.subarray(1))
      }else if(count>1)order.pending=Array.from(out.subarray(1))
      else delete order.pending
    }else if(order.target===site.id){
      unit.order=null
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
  if(!workers.length)return
  const size=HEADER+3*workers.length
  const buf=new Float64Array(kernel.memory.buffer,kernel.crew_buffer(workers.length),size)
  buf[0]=site.hp
  buf[1]=site.maxHp
  for(const [i,key] of resources.entries()){
    buf[2+i]=player[key]??0
    buf[7+i]=cost[key]??0
  }
  for(const [i,worker] of workers.entries()){
    const base=HEADER+3*i
    buf[base]=worker.hp?1:0
    buf[base+1]=worker.order?.elapsed??0
    buf[base+2]=0
  }
  const changed=kernel.repair_step(workers.length,player.metallurgy===1)
  // Reacquire the view after WASM calls that can grow linear memory.
  const out=new Float64Array(kernel.memory.buffer,kernel.crew_buffer(workers.length),size)
  if(changed){
    site.hp=out[0]
    const mask=out[12]>>>0
    for(const [i,key] of resources.entries()){
      if(mask&(1<<i))player[key]=out[2+i]
    }
  }
  for(const [i,worker] of workers.entries()){
    const base=HEADER+3*i
    if(out[base])worker.order=null
    else worker.order.elapsed=out[base+1]
  }
}

// Rate per worker, one second of reference time per two simulation steps.
// Keep construction progress separate from combat damage.
export function construct(site,crew){
  if(!site.hp||!crew.length)return
  const size=HEADER+3*crew.length
  const buf=new Float64Array(kernel.memory.buffer,kernel.crew_buffer(crew.length),size)
  buf[0]=site.hp
  buf[1]=site.maxHp
  buf[2]=site.buildTotal
  buf[3]=site.completedHp??1
  buf[4]=site.buildLeft??0
  for(const [i,worker] of crew.entries()){
    const order=worker.order,base=HEADER+3*i
    buf[base]=order.elapsed??0
    buf[base+1]=order.first===undefined?-1:order.first??0
    buf[base+2]=order.pending?.length?1:0
  }
  const completed=kernel.construct_step(crew.length,site.type==='farm')
  const out=new Float64Array(kernel.memory.buffer,kernel.crew_buffer(crew.length),size)
  if(completed){
    site.hp=out[0]
    site.buildLeft=0
    delete site.completedHp
    delete site.metalShift
    for(const [i,unit] of crew.entries()){
      const action=out[HEADER+3*i+2]
      const previous=unit.order
      unit.order=null
      if(action===1)resume(unit,previous)
      else if(action===2)unit.order={type:'gather',target:site.id}
    }
    return
  }
  if(out[5]){
    site.hp=out[0]
    site.completedHp=out[3]
    site.buildLeft=out[4]
  }
  for(const [i,worker] of crew.entries()){
    const order=worker.order,base=HEADER+3*i
    order.elapsed=out[base]
    if(out[base+1]>=0)order.first=out[base+1]||null
  }
}
