import {kernel} from './kernel.js'

// Prices are checked separately, only once a slot is available.
export function productionOrder(length,queued=false,places=0,free=0){
  const slot=kernel.production_slot(length,queued,places,free)
  return slot<0?{reason:['queue','queued','population'][-slot-1]}:{slot}
}

// Validate before crossing the WASM boundary, where JS numbers become u32.
export function validQueueEdit(cmd){
  if(cmd.version!==1||!Array.isArray(cmd.ids)||cmd.ids.length!==1||
    !Number.isSafeInteger(cmd.ids[0])||cmd.ids[0]<=0||typeof cmd.kind!=='string'||!cmd.kind)return false
  const fields=['type','version','ids','kind']
  if(cmd.type==='dequeue'){
    if(!Number.isInteger(cmd.length)||cmd.length<1||cmd.length>8||
      !Number.isInteger(cmd.index)||cmd.index<0||cmd.index>=cmd.length||
      !(cmd.unit===null||typeof cmd.unit==='string'&&cmd.unit.length))return false
    fields.push('length','index','unit')
  }else if(cmd.type!=='trainFive')return false
  return Object.keys(cmd).every(k=>fields.includes(k))
}
