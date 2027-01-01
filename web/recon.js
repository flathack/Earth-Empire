import {kernel} from './kernel.js'
import {cavalryById} from './stable.js'

export const reconPreset=(profile,preset)=>!!kernel.recon_preset(profile==='AoC',preset??0)
export const validRecon=cmd=>cmd.version===1&&Array.isArray(cmd.ids)&&cmd.ids.length===1&&
  Number.isSafeInteger(cmd.ids[0])&&cmd.ids[0]>0&&cmd.target===undefined
export const reconReady=(cast,tick)=>!cast||!!kernel.recon_ready(tick-cast.tick)

export function reconSight(e,p,tick){
  if(p?.recon!==1||e?.type!=='soldier'||!reconPreset(p.civilization?.profile,p.civilization?.preset))return 0
  const cast=p.reconCast
  const elapsed=cast&&cast.id===e.id&&tick>=cast.tick?tick-cast.tick:0xffffffff
  return kernel.recon_sight(p.epoch,cavalryById.get(e.unit)?.object??0,elapsed)
}

export const reconHint=lang=>lang==='de'
  ?'Aufklärung in Epoche VII–IX. Kürassiere, Karabiniere und Dragoner sehen 22 m. Ein ausgewählter Reiter sieht 10 s lang 32 m. Nach 12 s erneut verfügbar.'
  :'Reconnaissance in epochs VII–IX. Cuirassiers, carabineers and dragoons see 22 m. One selected rider sees 32 m for 10 s. Recharges in 12 s.'
