import {kernel} from '../web/kernel.js'
import {cavalryById} from '../web/stable.js'
import {siegeById} from '../web/siege.js'
import {catalogue} from '../web/army.js'
import {levels} from '../web/attributes.js'
import {lowWord,highWord,thirdWord,fourthWord} from '../web/civilizations.js'
import {faithSpeed,specialist} from '../web/faith.js'
import {citizenSpeed} from '../web/medicine.js'

// The three mounted archers belong to the archery range, not the stable.
const mountedArchers=new Set(['chariot-archer','cavalry-archer','elephant-archer'])

// Pass the actual replay flags, including missing revisions on older saves.
export function landSpeed({player,settings,medicine,siege,footPace},unit){
  const brisk=footPace===1
  if(specialist(unit.type))return kernel.foot_step(faithSpeed(player,unit.type),brisk)
  if(unit.type!=='soldier')return kernel.foot_step(citizenSpeed(player,undefined,!!medicine),brisk)
  const troop=unit.unit?catalogue(settings.profile).byId.get(unit.unit):undefined
  const choice=player?.civilization,mask=choice?.mask
  const speed=kernel.land_troop_speed(troop?.object??0,siege??0,!!player?.improvements,
    levels(settings.profile,player,troop),choice?.version??0,
    lowWord(mask),highWord(mask),thirdWord(mask),fourthWord(mask))
  return kernel.foot_step(speed,brisk&&!cavalryById.has(unit.unit)&&!siegeById.has(unit.unit)&&!mountedArchers.has(unit.unit))
}
