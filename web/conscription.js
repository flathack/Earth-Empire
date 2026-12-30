import {kernel} from './kernel.js'

export function canConscript(game,hero,target){
  if(!hero?.hp||!target?.hp||target.remembered||!game.mission?.consul)return false
  return kernel.conscription_result(game.scenario??game.mission.version,game.settings.profile==='AoC',
    hero.owner===0&&hero.unit==='caesar'&&hero.id===game.mission.consul,
    target.owner===hero.owner&&target.type==='villager',!!target.load,
    target.x-hero.x,target.z-hero.z)===96
}
