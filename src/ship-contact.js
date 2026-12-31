import {shoreObserver} from '../web/shore-sites.js'
import {concealed,detectors} from './emissaries.js'
import {worldSize} from '../web/terrain-rules.js'

// Use only within a single synchronous movement or launch. Sight and sonar
// can change between two ships in the same tick.
export function shipContact(game,owner){
  let sees,detect
  return ship=>{
    if(ship.owner===owner)return true
    if(!(game.shoreSites>=7)||ship.planned||ship.remembered)return false
    sees??=shoreObserver(game,owner)
    if(!sees(ship))return false
    if(ship.hunter)detect??=detectors(game,owner,worldSize(game.settings))
    return !concealed(game,owner,ship,detect)
  }
}
