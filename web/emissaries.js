import {kernel} from './kernel.js'

export const emissaryRadius=(profile,preset,revision=1)=>
  kernel.emissary_radius(revision,profile==='AoC',preset??0)

export function emissaryHint(lang){
  const radius=emissaryRadius('AoC',15)
  return lang==='de'
    ?`Gesandte · Priester sind auch bei Bekehrungen getarnt. Gegnerische Einheiten und Gebäude entdecken sie auf ${radius} m. Flächenschaden trifft sie weiterhin.`
    :`Emissaries · Priests stay cloaked even during conversions. Enemy units and buildings detect them within ${radius} m. Area damage still affects them.`
}
