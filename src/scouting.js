import {kernel} from '../web/kernel.js'
import {worldSize,isGenerated,hasRiver} from '../web/terrain-rules.js'
import {loadVision} from './visibility.js'

export function explore(view,origin,units,patrol){
  const scout=units[0],settings=view.settings
  worldSize(settings)
  loadVision(view.vision)
  const ptr=kernel.scout_goal(scout.x,scout.z,origin.x,origin.z,
    isGenerated(settings),hasRiver(settings),!!patrol,view.tick,scout.id)
  if(!ptr)return null
  const [x,z]=new Float64Array(kernel.memory.buffer,ptr,2)
  return {x,z}
}
