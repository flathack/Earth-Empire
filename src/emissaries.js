import {entitySight,sightBonus} from '../web/building-stats.js'
import {mutual} from '../web/diplomacy.js'
import {emissaryRadius} from '../web/emissaries.js'
import {kernel} from '../web/kernel.js'
import {isPlayerRole} from '../web/population.js'

function sonarObject(e){
  if(!(e.hp>0)||e.planned||e.buildLeft)return 0
  if(e.type==='tower')return kernel.fort_object(3)
  if(e.type!=='boat')return 0
  if(e.hunter)return kernel.sub_field(e.hunterLevel,0)
  return e.warRaft?kernel.frigate_object(e.frigateLevel??0):0
}

export function detectsHunter(observer,target,sight,object=sonarObject(observer)){
  return !!object&&!!kernel.sub_detects(object,sight,observer.x-target.x,observer.z-target.z)
}

function* sonar(game,viewer){
  for(const e of game.entities){
    const object=sonarObject(e)
    if(!object||e.owner<0||game.roles&&!isPlayerRole(game.roles[e.owner])||!mutual(game,viewer,e.owner))continue
    const player=game.players[e.owner]
    yield {e,object,sight:entitySight(e,sightBonus(player),game.forts,player)}
  }
}

function detectedByFleet(fleet,target){
  for(const {e,sight,object} of fleet)if(detectsHunter(e,target,sight,object))return true
  return false
}

// Live positions, including allied detectors. A unit can enter or leave
// detection between two actors in the same tick. Never cache across attacks.
export function concealed(game,viewer,target,detect){
  if(!target||target.owner===viewer)return false
  if(target.hunter&&game.submarines===2){
    if(viewer===undefined)return true
    if(mutual(game,viewer,target.owner))return false
    return !(detect?detect(target):detectedByFleet(sonar(game,viewer),target))
  }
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
  let loaded,fleet
  return (target,radius)=>{
    // Each hull and watchtower has its own sight. Keep the shared
    // fixed-radius camouflage index intact when contacts alternate.
    if(target.hunter&&game.submarines===2)return detectedByFleet(fleet??=[...sonar(game,viewer)],target)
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
