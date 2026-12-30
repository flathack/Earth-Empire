import {arrowGeometry} from './arrow.js'
import * as T from 'three'

// Confirmed launches follow fixed ground coordinates. Direct hits use short traces.
// A shot can only be drawn between two positions in the player's view.
export function fireEffects(scene,height){
  const pool=[],start=new T.Vector3(),end=new T.Vector3(),axis=new T.Vector3(0,1,0)
  const geometry=new T.CylinderGeometry(.015,.031,1,6)
  const arrow=arrowGeometry().translate(0,-.3615,0)
  const arrowMaterial=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
  const materials=new Map(),releases=new WeakMap()
  function material(color){
    if(!materials.has(color))materials.set(color,new T.MeshBasicMaterial({color,toneMapped:false}))
    return materials.get(color)
  }
  function show(nodes,now,tick){
    let n=0
    for(const node of nodes.values()){
      const shot=node.userData.shot
      if(!shot)continue
      const f=shot.flight?(tick-shot.tick)/shot.flight:(now-shot.time)/135
      if(f<0||f>=1)continue
      const victim=nodes.get(shot.target)
      if(!victim)continue
      const figure=node.userData.rider??node,gear=figure.userData.gear
      if(node.userData.poseRam)continue
      if(shot.flight){
        start.set(shot.sx,height(shot.sx,shot.sz)+1.36,shot.sz)
        end.set(shot.x,height(shot.x,shot.z)+.1,shot.z)
      }else{
        // The bow grip is the tool joint on the right forearm. Keep the
        // release point fixed as the rider moves or changes pose.
        const bow=gear==='bow'&&figure.children[2]?.children[1]?.children[0]?.children[0]
        if(bow){
          if(!releases.has(shot))releases.set(shot,bow.getWorldPosition(new T.Vector3()))
          start.copy(releases.get(shot))
        }else{
          start.copy(node.position);start.y+=1.36
        }
        const rider=victim.userData.rider
        if(rider)rider.localToWorld(end.set(0,1.24,0))
        else{end.copy(victim.position);end.y+=1.06}
      }
      const delta=end.sub(start),len=delta.length()
      if(len<.1)continue
      const mat=material(gear==='laser'?0x71e6ff:['stone','sling','bow','crossbow','javelin'].includes(gear)?0x795b43:0xffbe64)
      if(!pool[n]){
        pool[n]=new T.Mesh(geometry,mat)
        scene.add(pool[n])
      }
      const trace=pool[n++]
      const shaft=gear==='bow'&&!shot.flight
      trace.visible=true
      trace.geometry=shaft?arrow:geometry
      trace.material=shaft?arrowMaterial:mat
      const beam=gear==='laser'
      if(shaft)trace.scale.setScalar(Math.min(figure.scale.y,len*.5/.723))
      else trace.scale.set(1,beam?len:Math.min(.6,len*.2),1)
      trace.position.copy(start).addScaledVector(delta,beam?.5:f)
      if(shot.flight||['stone','mortar','bow','sling','javelin'].includes(gear))trace.position.y+=f*(1-f)*len
      if(!shot.flight&&gear==='bow')delta.y+=(1-2*f)*len
      trace.quaternion.setFromUnitVectors(axis,delta.normalize())
    }
    for(;n<pool.length;n++)pool[n].visible=false
  }
  return show
}
