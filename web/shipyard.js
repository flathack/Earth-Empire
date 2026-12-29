import {kernel} from './kernel.js'
import {mutual} from './diplomacy.js'

export const operationalDock=e=>e.type==='dock'&&e.hp>0&&!e.buildLeft&&!e.planned&&!e.remembered

// Only use a player's visible contacts. The amount an allied dock can
// restore depends on private research and stays on the server.
export function repairCoverage(game,ship){
  return game.shipyard===1&&ship?.type==='boat'&&ship.hp>0&&!ship.remembered&&
    game.entities.some(dock=>operationalDock(dock)&&kernel.shipyard_covers(
      mutual(game,ship.owner,dock.owner),dock.x-ship.x,dock.z-ship.z))
}
