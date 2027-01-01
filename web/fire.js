import {arrowGeometry} from './arrow.js'
import * as T from 'three'
import {scenery} from './scenery.js'

// Local +Y runs from the counterweight to the spearhead. The iron tip is
// flattened across the blade, a bronze collar joins the ash shaft.
function spearGeometry(){
  const profile=[[0,-.8],[.019,-.74],[.019,-.66],[.014,-.66],[.014,.52],
    [.024,.52],[.024,.59],[.047,.62],[.035,.71],[0,.8]]
  const shape=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),8)
  const p=shape.attributes.position,rgb=new Float32Array(p.count*3)
  const iron=new T.Color(0x9ea6ad),wood=new T.Color(0x9d6943),brass=new T.Color(0xce9b51)
  for(let i=0;i<p.count;i++){
    const row=i%profile.length
    if(row>=7)p.setZ(i,p.getZ(i)*.28)
    const color=row<3||row>6?iron:row<5?wood:brass
    color.toArray(rgb,i*3)
  }
  shape.setAttribute('color',new T.BufferAttribute(rgb,3))
  return shape
}

const shapes=new Set(['shell','missile','pulse'])
const projectile=name=>{
  const parts=scenery('projectile-'+name)
  return parts&&[...parts.values()][0].levels[1]
}
// Confirmed launches follow fixed ground coordinates. Direct hits use short traces.
// A shot can only be drawn between two positions in the player's view.
export function fireEffects(scene,height){
  const pool=[],start=new T.Vector3(),end=new T.Vector3(),axis=new T.Vector3(0,1,0)
  const geometry=new T.CylinderGeometry(.015,.031,1,6)
  const arrow=arrowGeometry().translate(0,-.3615,0)
  const spear=spearGeometry()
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
      if(shot.air){
        const age=(tick-shot.tick)/2
        if(age<0||age>=1)continue
        start.copy(node.position)
        start.y+=1.46
        end.set(shot.x,height(shot.x,shot.z)+3.6,shot.z)
        for(let i=0;i<10&&age>=i*.05;i++)
          puff(start,.16+i*.012,0xd7d1c4,(1-age)*(.72-i*.06)).lerp(end,age-i*.05)
        puff(start,.33,0xffbb54,1-age,true).lerp(end,age)
        continue
      }
      // Direct naval hits only carry a target ID. Draw a brief surface wake
      // between visible contacts, without keeping hidden positions on loss.
      if(node.userData.hunter){
        const target=nodes.get(shot.target),phase=(tick-shot.tick)/4
        if(!target||phase<0||phase>=1)continue
        start.copy(node.position)
        start.y-=.26
        end.copy(target.position)
        end.y=start.y
        if(node.userData.ocean){
          const distance=start.distanceTo(end)
          if(distance>0)start.lerp(end,Math.min(.95,node.userData.bow/distance))
        }
        for(let i=0;i<9;i++){
          const t=phase-.032*i
          if(t<0)break
          puff(start,.44-.026*i,0xc3eeec,(1-phase*phase)*(.95-.076*i)).lerp(end,t)
        }
        continue
      }
      const f=shot.flight?(tick-shot.tick)/shot.flight:(now-shot.time)/135
      const round=node.userData.round,age=tick-shot.tick
      if(f<0||f>=1&&(!round||age>=5))continue
      const victim=nodes.get(shot.target)
      if(!victim)continue
      const figure=node.userData.rider??node,gear=figure.userData.gear
      const thrown=!!node.userData.rider&&gear==='spear'&&!!shot.flight
      const carbine=!!node.userData.rider&&gear==='musket'
      if(node.userData.poseRam)continue
      const release=shot.flight&&node.userData.releasePoint
      if(shot.flight){
        // Reconstruct the muzzle from the fixed launch bearing. The engine
        // may have moved or turned since releasing the stone.
        const dx=shot.x-shot.sx,dz=shot.z-shot.sz
        const distance=Math.hypot(dx,dz)||1
        const offset=Math.min(.9,(thrown?.455:release?.z??0)/distance)
        const side=thrown?.224/distance:0
        start.set(shot.sx+dx*offset+dz*side,height(shot.sx,shot.sz)+(thrown?2.101:release?.y??1.36),shot.sz+dz*offset-dx*side)
        end.set(shot.x,height(shot.x,shot.z)+.1,shot.z)
      }else{
        // The bow grip is the tool joint on the right forearm. Keep the
        // release point fixed as the rider moves or changes pose.
        const bow=gear==='bow'&&figure.children[2]?.children[1]?.children[0]?.children[0]
        if(round){
          if(!releases.has(shot))releases.set(shot,node.localToWorld(node.userData.releasePoint.clone()))
          start.copy(releases.get(shot))
        }else if(carbine){
          if(!releases.has(shot))releases.set(shot,node.localToWorld(new T.Vector3(.219,2.003,figure.userData.muzzleZ??.826)))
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
      if(carbine){
        if(f<.4)puff(start,.36,0xffbc6b,1-f*2.5,true)
        puff(start,.22+f*.42,0xd4cabe,.64*(1-f)).y+=f*.13
      }
      const delta=end.sub(start),len=delta.length()
      if(len<.1)continue
      const mat=material(gear==='laser'?0x71e6ff:['stone','sling','bow','crossbow','javelin'].includes(gear)?0x795b43:0xffbe64)
      if(!pool[n]){
        pool[n]=new T.Mesh(geometry,mat)
        scene.add(pool[n])
      }
      const trace=pool[n++]
      const shaft=gear==='bow'&&(!shot.flight||shot.flaming)
      trace.visible=true
      trace.geometry=round?(round==='missile'?missile:round==='shell'?shell:ball):release?stone:thrown?spear:shaft?arrow:geometry
      const imported=(round||release||thrown||shaft)&&projectile(round?(shapes.has(round)?round:'ball'):release?'stone':thrown?'spear':'arrow')
      trace.material=round?(round==='pulse'?material(0x9cebff):round==='ball'?powder:material(0xffbf69)):release?stoneMaterial:shaft||thrown?arrowMaterial:mat
      if(imported){trace.geometry=imported.geometry;trace.material=imported.material}
      const beam=gear==='laser'
      if(round||release||thrown)trace.scale.setScalar(1)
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
      }else if(thrown){
        const lift=.56*len
        trace.position.y+=lift*f*(1-f)
        delta.y+=lift*(1-2*f)
      }else if(shot.flight||['stone','mortar','bow','sling','javelin'].includes(gear))trace.position.y+=f*(1-f)*len
      if(shaft)delta.y+=(1-2*f)*len
      if(shot.flaming){
        const tip=puff(trace.position,.48,0xff842a,.94,true)
        tip.addScaledVector(delta,.32*trace.scale.y/delta.length())
        puff(tip,.21,0xffeb9c,1,true)
      }
      trace.quaternion.setFromUnitVectors(axis,delta.normalize())
    }
    for(;used<puffs.length;used++)puffs[used].visible=false
    for(;n<pool.length;n++)pool[n].visible=false
  }
  return show
}
