import {thirdWord} from './civilizations.js'
import {kernel} from './kernel.js'
import {catalogue} from './army.js'

export const hasRefits=revision=>revision===4||revision===5||revision===6
export const automaticLanding=revision=>revision===2||revision===3||hasRefits(revision)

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

function hull(game,level,third){
  return {hp:kernel.civ_ferry(third,3,kernel.ferry_hp(level)),slots:kernel.ferry_slots(level),
    speed:game.transport>=5?kernel.civ_ferry(third,2,kernel.ferry_speed(level)):null}
}

export function ferryStats(game,owner){
  if(!hasRefits(game.transport))return {wood:kernel.transport_wood(),ticks:kernel.transport_ticks(),
    hp:kernel.transport_hp(),slots:kernel.transport_limit(game.transport)}
  const p=game.players[owner],third=thirdWord(p.civilization?.mask)
  return {wood:kernel.civ_ferry(third,1,kernel.ferry_wood()),ticks:kernel.civ_ferry(third,0,kernel.ferry_ticks()),
    ...hull(game,p.ferryLevel??0,third)}
}

export function ferryUpgrade(game,owner){
  if(!hasRefits(game.transport))return null
  const p=game.players[owner],level=p.ferryLevel??0
  const wood=kernel.ferry_upgrade(p.epoch,game.settings.profile==='AoC',level)
  return wood?{wood,ticks:kernel.ferry_upgrade_ticks(),...hull(game,level+1,thirdWord(p.civilization?.mask))}:null
}
