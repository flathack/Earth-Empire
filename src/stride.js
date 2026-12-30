import {kernel} from '../web/kernel.js'
import {catalogue} from '../web/army.js'
import {levels} from '../web/attributes.js'
import {lowWord,highWord,thirdWord,fourthWord} from '../web/civilizations.js'
import {faithSpeed,specialist} from '../web/faith.js'
import {citizenSpeed} from '../web/medicine.js'

// Pass the actual replay flags, including missing revisions on older saves.
export function landSpeed({player,settings,medicine,siege},unit){
  if(specialist(unit.type))return faithSpeed(player,unit.type)
  if(unit.type!=='soldier')return citizenSpeed(player,undefined,!!medicine)
  const troop=unit.unit?catalogue(settings.profile).byId.get(unit.unit):undefined
  const choice=player?.civilization,mask=choice?.mask
  return kernel.land_troop_speed(troop?.object??0,siege??0,!!player?.improvements,
    levels(settings.profile,player,troop),choice?.version??0,
    lowWord(mask),highWord(mask),thirdWord(mask),fourthWord(mask))
}
