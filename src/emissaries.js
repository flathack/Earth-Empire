import {mutual} from '../web/diplomacy.js'
import {emissaryRadius} from '../web/emissaries.js'
import {kernel} from '../web/kernel.js'
import {isPlayerRole} from '../web/population.js'

// Live positions, including allied detectors. A priest can enter or leave
// detection between two actors in the same tick. Never cache across attacks.
export function concealed(game,viewer,target){
  if(target?.type!=='priest'||target.owner===viewer)return false
  const p=game.players[target.owner]
  if(!p?.emissaries)return false
  const radius=emissaryRadius(game.settings.profile,p.civilization.preset,p.emissaries)
  if(!radius)return false
  if(viewer===undefined)return true
  if(mutual(game,viewer,target.owner))return false
  for(const e of game.entities){
    if(e.owner<0||!e.hp||e.planned||Math.abs(e.x-target.x)>radius||Math.abs(e.z-target.z)>radius)continue
    if(game.roles&&!isPlayerRole(game.roles[e.owner]))continue
    if(mutual(game,viewer,e.owner)&&kernel.emissary_detected(radius,e.x-target.x,e.z-target.z))return false
  }
  return true
}
