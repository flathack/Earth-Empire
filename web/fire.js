import {arrowGeometry} from './arrow.js'
import * as T from 'three'

// Confirmed launches follow fixed ground coordinates. Direct hits use short traces.
// A shot can only be drawn between two positions in the player's view.
export function fireEffects(scene,height){
  const pool=[],start=new T.Vector3(),end=new T.Vector3(),axis=new T.Vector3(0,1,0)
  const geometry=new T.CylinderGeometry(.015,.031,1,6)
  const arrow=arrowGeometry().translate(0,-.3615,0)
  const arrowMaterial=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
  const stone=new T.IcosahedronGeometry(.16,1)
  const stoneMaterial=new T.MeshStandardMaterial({color:0x958779,roughness:.96,flatShading:true})
  const ball=new T.SphereGeometry(.095,12,8)
  const shell=new T.CylinderGeometry(.026,.066,.31,8)
  const missile=new T.CylinderGeometry(.03,.074,.47,8)
  const powder=new T.MeshStandardMaterial({color:0x35312c,roughness:.48,metalness:.58})
  const haze=new Uint8Array(32*32*4)
  for(let y=0;y<32;y++)for(let x=0;x<32;x++){
    const r=Math.hypot(x-15.5,y-15.5)/16
    haze.set([255,255,255,Math.round(255*Math.max(0,1-r*r)**3)],4*(32*y+x))
  }
  const map=new T.DataTexture(haze,32,32)
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  const puffs=[]
  let used=0
  function puff(point,size,color,alpha,glow=false){
    if(!puffs[used]){
      const sprite=new T.Sprite(new T.SpriteMaterial({map,transparent:true,depthWrite:false,toneMapped:false}))
      scene.add(sprite)
      puffs.push(sprite)
    }
    const sprite=puffs[used++]
    sprite.visible=true
    sprite.position.copy(point)
    sprite.scale.setScalar(size)
    sprite.material.color.setHex(color)
    sprite.material.opacity=alpha
    sprite.material.blending=glow?T.AdditiveBlending:T.NormalBlending
    return sprite.position
  }
  const materials=new Map(),releases=new WeakMap()
  function material(color){
    if(!materials.has(color))materials.set(color,new T.MeshBasicMaterial({color,toneMapped:false}))
    return materials.get(color)
  }
  function show(nodes,now,tick){
    let n=0
    used=0
    for(const node of nodes.values()){
      const shot=node.userData.shot
      if(!shot)continue
      const f=shot.flight?(tick-shot.tick)/shot.flight:(now-shot.time)/135
      const round=node.userData.round,age=tick-shot.tick
      if(f<0||f>=1&&(!round||age>=5))continue
      const victim=nodes.get(shot.target)
      if(!victim)continue
      const figure=node.userData.rider??node,gear=figure.userData.gear
      if(node.userData.poseRam)continue
      const release=shot.flight&&node.userData.releasePoint
      if(shot.flight){
        // Reconstruct the muzzle from the fixed launch bearing. The engine
        // may have moved or turned since releasing the stone.
        const dx=shot.x-shot.sx,dz=shot.z-shot.sz
        const offset=release?Math.min(.9,release.z/(Math.hypot(dx,dz)||1)):0
        start.set(shot.sx+dx*offset,height(shot.sx,shot.sz)+(release?.y??1.36),shot.sz+dz*offset)
        end.set(shot.x,height(shot.x,shot.z)+.1,shot.z)
      }else{
        // The bow grip is the tool joint on the right forearm. Keep the
        // release point fixed as the rider moves or changes pose.
        const bow=gear==='bow'&&figure.children[2]?.children[1]?.children[0]?.children[0]
        if(round){
          if(!releases.has(shot))releases.set(shot,node.localToWorld(node.userData.releasePoint.clone()))
          start.copy(releases.get(shot))
        }else if(bow){
          if(!releases.has(shot))releases.set(shot,bow.getWorldPosition(new T.Vector3()))
          start.copy(releases.get(shot))
        }else{
          start.copy(node.position);start.y+=1.36
        }
        const rider=victim.userData.rider
        if(rider)rider.localToWorld(end.set(0,1.24,0))
        else{end.copy(victim.position);end.y+=1.06}
      }
      if(round){
        if(age<1.6)puff(start,1.58,round==='pulse'?0x71edff:0xffae44,1-age/1.6,true)
        if(round!=='pulse'&&age<5){
          const cloud=puff(start,.72+age*.21,0xcac1b2,.66*(1-age/5))
          cloud.y+=age*.1
          cloud.x+=age*.043
        }
        if(f>=1)continue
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
      trace.geometry=round?(round==='missile'?missile:round==='shell'?shell:ball):release?stone:shaft?arrow:geometry
      trace.material=round?(round==='pulse'?material(0x9cebff):round==='ball'?powder:material(0xffbf69)):release?stoneMaterial:shaft?arrowMaterial:mat
      const beam=gear==='laser'
      if(round||release)trace.scale.setScalar(1)
      else if(shaft)trace.scale.setScalar(Math.min(figure.scale.y,len*.5/.723))
      else trace.scale.set(1,beam?len:Math.min(.6,len*.2),1)
      trace.position.copy(start).addScaledVector(delta,beam?.5:f)
      if(round){
        const arc=shot.flight&&round!=='missile'&&round!=='pulse'?.54:0
        trace.position.y+=arc*f*(1-f)*len
        if(round==='missile'){
          for(let i=1;i<=5;i++){
            const t=f-i*.048
            if(t<0)break
            puff(start,.22+i*.056,0xe4ded3,.64-i*.09).addScaledVector(delta,t)
          }
        }
        if(round==='pulse')puff(trace.position,.59,0x68eaff,.88,true)
        delta.y+=arc*(1-2*f)*len
      }else if(shot.flight||['stone','mortar','bow','sling','javelin'].includes(gear))trace.position.y+=f*(1-f)*len
      if(!shot.flight&&gear==='bow')delta.y+=(1-2*f)*len
      trace.quaternion.setFromUnitVectors(axis,delta.normalize())
    }
    for(;used<puffs.length;used++)puffs[used].visible=false
    for(;n<pool.length;n++)pool[n].visible=false
  }
  return show
}
