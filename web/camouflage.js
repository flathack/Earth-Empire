import {kernel} from './kernel.js'
import {catalogue} from './army.js'

export const camouflageWait=(profile,preset)=>kernel.camouflage_wait(1,profile==='AoC',preset??0)
export const camouflageUnit=e=>e.type==='soldier'&&!!kernel.camouflage_unit(catalogue('AoC').byId.get(e.unit)?.object??0)

export function camouflageHint(lang){
  const wait=camouflageWait('AoC',9)
  const radius=kernel.camouflage_radius(wait)
  return lang==='de'
    ?`Tarnung · Fußschützen und ausgewählte Geschütze tarnen sich nach ${wait/10} s Ruhe. Bewegung oder Angriff beendet die Tarnung. Gegner entdecken sie auf ${radius} m.`
    :`Camouflage · Foot archers, ranged infantry and selected guns cloak after ${wait/10} s at rest. Movement or attack breaks cover. Enemies detect them within ${radius} m.`
}

export function camouflageStatus(lang,e){
  const state=e.cover??0,wait=camouflageWait('AoC',9)
  if(state>wait)return lang==='de'?'Tarnung endet':'Breaking cover'
  if(state===wait)return lang==='de'?'Getarnt':'Camouflaged'
  if(!state)return lang==='de'?'Tarnung in Ruhe':'Camouflages at rest'
  return (lang==='de'?'Tarnung in ':'Camouflage in ')+Math.ceil((wait-state)/10)+' s'
}
