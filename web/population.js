import {archery} from './archery.js'

const places=new Map(archery.map(unit=>[unit.id,unit.population]))
export const populationCost=unit=>places.get(unit)??1

// Only count the owner's visible forces and reservations. Research and
// upgrades share the same queues but do not create an additional unit.
export function population(game,owner){
  const limit=game.settings?.worldLimit
  const capacity=limit?Math.floor(limit/game.players.length):200
  let active=0,reserved=0
  for(const e of game.entities){
    if(e.owner!==owner||!e.hp)continue
    if(e.type==='villager'||e.type==='soldier')active+=populationCost(e.unit)
    for(const job of e.queue??[]){
      if(job.kind==='villager'||job.kind==='soldier')reserved+=populationCost(job.unit)
    }
  }
  return {active,reserved,capacity,free:capacity-active-reserved}
}
