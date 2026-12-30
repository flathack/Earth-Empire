import {camouflageUnit} from '../web/camouflage.js'
import {kernel} from '../web/kernel.js'

// Advance together after combat. No earlier actor gains an advantage on
// the last idle tick. New recruits start counting on the following tick.
export function updateCover(game,actors,moved){
  for(const e of actors){
    if(!e.hp||!game.players[e.owner]?.camouflage||!camouflageUnit(e))continue
    const active=moved.has(e)||e.shot?.tick===game.tick||e.order?.type==='attack'||
      !!(e.order?.engage&&e.order.target!==undefined)
    const next=kernel.camouflage_step(e.cover??0,active)
    if(next)e.cover=next
    else if(e.cover)delete e.cover
  }
}

export function validCover(game,e){
  if(Array.isArray(e.passengers)&&e.passengers.some(u=>u?.cover!==undefined))return false
  if(e.cover===undefined)return true
  return game.players[e.owner]?.camouflage===1&&camouflageUnit(e)&&
    Number.isSafeInteger(e.cover)&&e.cover>0&&e.cover<=game.tick&&e.cover<=0xffffffff&&
    !!kernel.camouflage_valid(e.cover)
}
