import * as T from 'three'
import {ramWreck} from './ram-wreck.js'
import {releaseRig} from './rig.js'

export const FALL_MS=550, HOLD_MS=5500, LIMIT=64

// Fallen figure nodes keep their skinned rig for a short aftermath sequence.
// The node is re-parented so its own pose and skeleton stop updating while the
// wrapper rotates it to the ground.
export function bodies(scene,limit=LIMIT){
  const active=[]
  function drop(entry){
    scene.remove(entry.wrapper)
    releaseRig(entry.rig)
  }
  function add(node){
    if(!node)return null
    const position=node.position.clone(),yaw=node.rotation.y
    const wrapper=new T.Group(),fall=new T.Group()
    wrapper.position.copy(position)
    wrapper.rotation.y=yaw
    wrapper.userData.body=node.userData.id
    scene.remove(node)
    node.position.set(0,0,0)
    node.rotation.set(0,0,0)
    const debris=node.userData.poseRam?ramWreck(node):null
    fall.add(debris?.root??node)
    wrapper.add(fall)
    scene.add(wrapper)
    const entry={node,rig:node,wrapper,fall,debris,side:(Number(node.userData.id)||0)%2?1:-1,start:undefined}
    active.push(entry)
    while(active.length>limit)drop(active.shift())
    return entry
  }
  function update(ms){
    for(let i=active.length-1;i>=0;i--){
      const entry=active[i]
      if(entry.start===undefined)entry.start=ms
      const age=ms-entry.start,total=FALL_MS+HOLD_MS
      if(age>=total){
        drop(entry)
        active.splice(i,1)
        continue
      }
      const fade=T.MathUtils.clamp((age-(total-700))/700,0,1)
      if(entry.debris){
        entry.debris.pose(age/1000)
        entry.fall.position.y=-1.5*fade*fade
        continue
      }
      const t=T.MathUtils.clamp(age/FALL_MS,0,1)
      const fall=t*t*(3-2*t)
      entry.fall.rotation.z=entry.side*Math.PI/2*fall
      entry.fall.position.y=.16*fall-.42*fade*fade
    }
  }
  function reset(){
    for(const entry of active)drop(entry)
    active.length=0
  }
  return {add,update,reset,count:()=>active.length}
}
