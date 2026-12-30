import {kernel} from '../web/kernel.js'
import {mutual} from '../web/diplomacy.js'
import {isStrategist} from '../web/warriors.js'

const patients=new Set(['soldier','villager','dog','priest','prophet'])
export function fieldCare(game){
  for(const hero of game.entities){
    if(!hero.hp||!isStrategist(hero.unit))continue
    let best,amount=0
    for(const unit of game.entities){
      if(unit===hero||unit.owner<0||!patients.has(unit.type)||unit.hp>=unit.maxHp||
        !mutual(game,hero.owner,unit.owner))continue
      const gain=kernel.strategist_care(unit.x-hero.x,unit.z-hero.z,unit.hp,unit.maxHp)
      if(gain>amount){
        best=unit
        amount=gain
      }
    }
    if(best)best.hp+=amount
  }
}
