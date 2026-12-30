import {kernel} from './kernel.js'
import {catalogue} from './army.js'

export const automaticLanding=revision=>revision===2||revision===3

// Keep the passenger list authoritative. Never trust a cached slot count.
export function cargoSlots(game,units){
  const {byId}=catalogue(game.settings.profile)
  let slots=0
  for(const unit of units){
    const object=unit.type==='soldier'?byId.get(unit.unit)?.object:32
    slots+=kernel.transport_slots(game.transport,object)
  }
  return slots
}
