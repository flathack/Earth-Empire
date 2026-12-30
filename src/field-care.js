import {kernel} from '../web/kernel.js'
import {mutual} from '../web/diplomacy.js'
import {isStrategist,patients,healingState} from '../web/warriors.js'

export function fieldCare(game,byId=new Map(game.entities.map(e=>[e.id,e]))){
  const treated=game.heroes>=4?new Map():null
  // Reserve directed patients before any automatic choice, independent of entity order.
  const directed=new Set()
  if(game.heroes===5)for(const hero of game.entities){
    if(hero.order?.type!=='heal')continue
    directed.add(hero)
    const unit=byId.get(hero.order.target)
    const state=healingState(game,hero,unit)
    if(!state){hero.order=null;continue}
    if(state!==2||treated.has(unit))continue
    treated.set(unit,unit.hp)
    unit.hp+=kernel.strategist_care(unit.x-hero.x,unit.z-hero.z,unit.hp,unit.maxHp)
    if(unit.hp>=unit.maxHp)hero.order=null
  }
  for(const hero of game.entities){
    if(directed.has(hero)||!hero.hp||!isStrategist(hero.unit))continue
    let best,amount=0
    for(const unit of game.entities){
      if(unit===hero||treated?.has(unit)||unit.owner<0||!patients.has(unit.type)||unit.hp>=unit.maxHp||
        !mutual(game,hero.owner,unit.owner))continue
      const gain=kernel.strategist_care(unit.x-hero.x,unit.z-hero.z,unit.hp,unit.maxHp)
      if(gain>amount){
        best=unit
        amount=gain
      }
    }
    if(best){
      treated?.set(best,best.hp)
      best.hp+=amount
    }
  }
  return treated
}
