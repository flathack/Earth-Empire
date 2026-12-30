import {mutual} from '../web/diplomacy.js'
import {emissaryRadius} from '../web/emissaries.js'
import {kernel} from '../web/kernel.js'
import {isPlayerRole} from '../web/population.js'

// Live positions, including allied detectors. A unit can enter or leave
// detection between two actors in the same tick. Never cache across attacks.
export function concealed(game,viewer,target,detect){
  if(!target||target.owner===viewer)return false
  let radius
  if(target.type==='priest'){
    const p=game.players[target.owner]
    if(!p?.emissaries)return false
    radius=emissaryRadius(game.settings.profile,p.civilization.preset,p.emissaries)
  }else if(target.cover&&game.players[target.owner]?.camouflage===1){
    radius=kernel.camouflage_radius(target.cover)
  }else return false
  if(!radius)return false
  if(viewer===undefined)return true
  if(mutual(game,viewer,target.owner))return false
  if(detect)return !detect(target,radius)
  for(const e of game.entities){
    if(e.owner<0||!e.hp||e.planned||Math.abs(e.x-target.x)>radius||Math.abs(e.z-target.z)>radius)continue
    if(game.roles&&!isPlayerRole(game.roles[e.owner]))continue
    if(mutual(game,viewer,e.owner)&&kernel.emissary_detected(radius,e.x-target.x,e.z-target.z))return false
  }
  return true
}

// Scoped to one synchronous view or fog update. Build only on the first
// concealed contact. Live combat continues to sample current positions.
export function detectors(game,viewer,width){
  let loaded
  return (target,radius)=>{
    if(loaded!==radius){
      kernel.detection_reset(width)
      for(const e of game.entities){
        if(e.owner<0||!e.hp||e.planned||game.roles&&!isPlayerRole(game.roles[e.owner]))continue
        if(mutual(game,viewer,e.owner))kernel.detection_add(e.x,e.z,radius)
      }
      loaded=radius
    }
    return kernel.detection_sees(target.x,target.z)
  }
}
