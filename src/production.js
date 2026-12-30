import {kernel} from '../web/kernel.js'
import {resources} from '../web/tribute.js'

// Synchronous scratch space in production::orders. Read the entire receipt
// before any further kernel call can reuse the buffer.
function prepare(player,price){
  const data=new Float64Array(kernel.memory.buffer,kernel.order_buffer(),10)
  for(const [i,key] of resources.entries()){
    data[i]=player[key]
    data[i+5]=price[key]??0
  }
  return data
}

function settle(player,data){
  for(const [i,key] of resources.entries())player[key]=data[i]
}

export function enqueue(player,queue,slot,entry,price,{batch=false,unique=false,places=0,free=0,details}={}){
  const data=prepare(player,price)
  const count=kernel.order_purchase(queue.length,batch,unique,places,free,player.metallurgy===1)
  if(!count)return 'resources'
  const jobs=Array.from({length:count},(_,i)=>{
    const job={...entry}
    if(data[5+i])job.metalShift=data[5+i]
    // Replay hashes include key order. Training metadata follows the shift.
    return Object.assign(job,details)
  })
  settle(player,data)
  queue.splice(slot,0,...jobs)
  return null
}

export function refund(player,queue,index,cmd,price){
  if(!price)return 'invalid'
  const job=queue[index],legacy=cmd.type==='cancel'
  const data=prepare(player,price)
  const slot=kernel.order_refund(job.metalShift??0,queue.length,legacy?queue.length:cmd.length,
    index,legacy||(job.unit??null)===cmd.unit)
  if(slot<0)return slot===-1?'site':'invalid'
  settle(player,data)
  queue.splice(slot,1)
  return null
}
