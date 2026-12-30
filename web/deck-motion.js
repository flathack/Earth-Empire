import {kernel} from './kernel.js'

// Per-instance history only. The server includes a shot for a single tick
// and only if both endpoints are visible. Never infer one from a cooldown.
export function syncWatch(rig,contact,tick,continuous){
  const data=rig.userData
  if(!continuous){
    delete data.turnTick
    delete data.fireTick
  }else if(Number.isFinite(data.heading)&&Number.isFinite(contact.facing)){
    const turn=kernel.deck_helm(contact.facing-data.heading)
    if(turn){
      data.turn=turn
      data.turnTick=tick
    }
  }
  data.heading=contact.facing
  if(contact.shot?.tick===tick)data.fireTick=tick
}

// Blend within the convex hull of the four poses. A gun discharge takes
// priority over a helm change, then the watch returns to its normal work.
export function poseWatch(rig,seconds,tick){
  const data=rig.userData,steam=data.frigateLevel>=8
  const mesh=rig.getObjectByName('deck-watch').children[0]
  const weights=mesh.morphTargetInfluences
  const brace=data.fireTick===undefined?0:kernel.deck_response(tick-data.fireTick,true,steam)
  const lean=data.turnTick===undefined?0:data.turn*kernel.deck_response(tick-data.turnTick,false,steam)*(1-brace)
  weights[0]=kernel.deck_work(seconds,steam)*Math.max(0,1-brace-Math.abs(lean))
  // Seen from above the +Z bow turns to port under positive Y rotation.
  weights[1]=Math.max(0,lean)
  weights[2]=Math.max(0,-lean)
  weights[3]=brace
}
