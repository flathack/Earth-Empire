import {cavalry} from './stable.js'
import {populationDelta} from './wonder-effects.js'
import {specialist} from './faith.js'
import {medicalRank} from './medicine.js'
import {modified} from './civilizations.js'
import {kernel} from './kernel.js'
import {archery} from './archery.js'

const places=new Map([...archery,...cavalry].map(unit=>[unit.id,unit.population]))
export const populationCost=unit=>places.get(unit)??1
export const isPlayerRole=role=>role==='human'||role==='computer'

// Only count the owner's visible forces and reservations. Research and
// upgrades share the same queues but do not create an additional unit.
export function population(game,owner){
  const limit=game.settings?.worldLimit
  // The world limit is split at launch (manual p. 88). A later resignation
  // does not change the remaining players' capacities.
  if(game.roles&&!isPlayerRole(game.roles[owner]))
    return {active:0,reserved:0,capacity:0,free:0}
  const base=kernel.population_limit(limit??0,game.roles?.filter(isPlayerRole).length??game.players.length)
  const capacity=modified(game.players[owner],'population',base)
    +(game.medicine?kernel.medical_population(medicalRank(game.players[owner],'population')):0)
    +populationDelta(game,owner)
  const wing=game.wings?.[owner]?.wing
  const flight=game.flight?.owner===owner?game.flight:null
  let active=(wing?.planes??flight?.planes??[]).filter(p=>p.hp>0).length
  let reserved=wing?wing.bases.filter(b=>b.alive&&b.job&&!b.job.upgrade).length:
    flight?.jobs.filter(j=>!j.upgrade).length??0
  for(const e of game.entities){
    if(e.owner!==owner||!e.hp)continue
    if(specialist(e.type)||e.type==='boat'||e.type==='villager'||e.type==='soldier')active+=populationCost(e.unit)
    for(const passenger of e.passengers??[])active+=populationCost(passenger.unit)
    for(const job of e.queue??[]){
      if(specialist(job.kind)||job.kind==='boat'||job.kind==='transport'||job.kind==='warRaft'||job.kind==='hunter'||job.kind==='villager'||job.kind==='soldier')reserved+=populationCost(job.unit)
    }
  }
  return {active,reserved,capacity,free:capacity-active-reserved}
}
