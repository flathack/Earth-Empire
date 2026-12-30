import {kernel} from './kernel.js'

// Prices are checked separately, only once a slot is available.
export function productionOrder(length,queued=false,places=0,free=0){
  const slot=kernel.production_slot(length,queued,places,free)
  return slot<0?{reason:['queue','queued','population'][-slot-1]}:{slot}
}
