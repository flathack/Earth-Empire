import {kernel} from './kernel.js'

export const insurancePreset=(profile,preset)=>kernel.insurance_percent(1,profile==='AoC',preset??0)>0

export function insuranceHint(lang){
  const rate=kernel.insurance_percent(1,true,5)
  return lang==='de'
    ?`Versicherung · Bei Verlust bezahlter Einheiten und Gebäude erhältst du ${rate} % je Rohstoff zurück, abgerundet. Abbruch und Besiedlung zählen nicht.`
    :`Insurance · Recover ${rate}% of each resource paid for lost units and buildings, rounded down. Cancellations and staffing do not count.`
}
