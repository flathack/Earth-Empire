import {kernel} from './kernel.js'
import {isDepot} from './civic.js'

export const palisadesPreset=(profile,preset)=>!!kernel.palisades_preset(profile==='AoC',preset??0)
export const palisadesKind=type=>isDepot(type)?1:type==='tower'?2:0

export function palisadesAvailable(game,target,siegeOrFire=false){
  const p=game?.players?.[target?.owner]
  if(!p?.palisades)return 0
  return kernel.palisades_armor(p.palisades,game.settings?.profile==='AoC',
    p.civilization?.preset??0,p.epoch??0,palisadesKind(target.type),!!siegeOrFire)
}

export const palisadesReady=(casts,tick)=>!casts?.length||!!kernel.palisades_ready(tick-casts.at(-1).tick)
export const validPalisadesOrder=cmd=>cmd.version===1&&Array.isArray(cmd.ids)&&cmd.ids.length===1&&
  Number.isSafeInteger(cmd.ids[0])&&cmd.ids[0]>0&&cmd.target===undefined

// The 120-tick protection and 100-tick cooldown allow at most two simultaneous targets.
export const nextCasts=(casts=[],tick,id)=>[...casts.slice(-1),{tick,id}]

export function palisadesArmor(game,target,siegeOrFire=false){
  const casts=game.players[target.owner]?.palisadeCasts
  if(!casts?.some(c=>c.id===target.id&&kernel.palisades_active(game.tick-c.tick)))return 0
  return palisadesAvailable(game,target,siegeOrFire)
}

export function palisadesHint(lang){
  const bonus=kernel.palisades_armor(1,true,12,1,1,false)
  return lang==='de'
    ?`Palisaden · In Epoche I–VI erhält ein gewähltes Zentrum oder ein Wachturm für 12 s +${bonus} Rüstung. Nach 10 s erneut verfügbar. Belagerungswaffen und Feuer umgehen den Bonus.`
    :`Palisades · In epochs I–VI, protect one civic centre or watchtower with +${bonus} armor for 12 s. Recharges in 10 s. Siege weapons and fire bypass the bonus.`
}

export const palisadesLabel=(lang,bonus)=>lang==='de'
  ?`Palisaden +${bonus} Rüstung`
  :`Palisades +${bonus} armor`
