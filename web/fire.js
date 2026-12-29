import * as T from 'three'

// Short-lived traces show direct hits already resolved by the server.
// A shot can only be drawn between two positions in the player's view.
export function fireEffects(scene){
  const pool=[],start=new T.Vector3(),end=new T.Vector3(),axis=new T.Vector3(0,1,0)
  const geometry=new T.CylinderGeometry(.015,.031,1,6)
  const materials=new Map()
  function material(color){
    if(!materials.has(color))materials.set(color,new T.MeshBasicMaterial({color,toneMapped:false}))
    return materials.get(color)
  }
  function show(nodes){
    let n=0
    for(const node of nodes.values()){
      const shot=node.userData.shot
      if(!shot||performance.now()-shot.time>135)continue
      const victim=nodes.get(shot.target)
      if(!victim)continue
      start.copy(node.position);start.y+=1.36
      end.copy(victim.position);end.y+=1.06
      const delta=end.sub(start),len=delta.length()
      if(len<.1)continue
      const gear=node.userData.gear
      const mat=material(gear==='laser'?0x71e6ff:['stone','sling','bow','crossbow','javelin'].includes(gear)?0x795b43:0xffbe64)
      if(!pool[n]){
        pool[n]=new T.Mesh(geometry,mat)
        scene.add(pool[n])
      }
      const trace=pool[n++]
      trace.visible=true;trace.material=mat
      const f=Math.min(1,(performance.now()-shot.time)/135)
      const beam=gear==='laser'
      trace.scale.set(1,beam?len:Math.min(.6,len*.2),1)
      trace.position.copy(start).addScaledVector(delta,beam?.5:f)
      if(['stone','mortar','bow','sling','javelin'].includes(gear))trace.position.y+=f*(1-f)*len
      trace.quaternion.setFromUnitVectors(axis,delta.normalize())
    }
    for(;n<pool.length;n++)pool[n].visible=false
  }
  return show
}
