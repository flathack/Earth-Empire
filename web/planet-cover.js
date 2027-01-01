import * as T from 'three'
import {field,scatter} from './planet-biome.js'
import {planetSky} from './planet-sky.js'
import {planetWater} from './planet-water.js'

// Reuse bounded instance buffers. Only a moving window of the global
// scatter field is drawn. Resource trees remain separate selectable units.
export function planetCover(scene,config,land,travel,base,trees){
  const root=new T.Group()
  scene.add(root)
  const {seed,radius}=config
  const sky=planetSky(seed)
  root.add(sky)
  const water=new T.Mesh(land.terrain.geometry,planetWater(radius,land.grain))
  water.frustumCulled=false
  root.add(water)
  const m=new T.Object3D(),color=new T.Color()
  const buffers=[]
  function batch(geometry,material,capacity,shadow){
    const mesh=new T.InstancedMesh(geometry,material,capacity)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.receiveShadow=true
    mesh.castShadow=shadow
    mesh.count=0
    buffers.push(mesh)
    root.add(mesh)
    return mesh
  }
  const grass=batch(land.tuft,land.stalks,13000,false)
  const rocks=batch(land.rockGeo,land.rockMat,420,true)
  const woods=trees.slice(0,3).map(tree=>['trunk','crown'].map(name=>{
    const mesh=tree.getObjectByName(name)
    return batch(mesh.geometry,mesh.material,240,true)
  }))
  function put(mesh,tint){
    if(mesh.count>=mesh.instanceMatrix.count)return
    mesh.setMatrixAt(mesh.count,m.matrix)
    if(tint)mesh.setColorAt(mesh.count,tint)
    mesh.count++
  }
  let previous='',lastX=0,lastZ=0
  function update([px,pz],plots,seconds){
    const uniforms=water.material.uniforms
    uniforms.time.value=seconds
    const far=travel.land.visible
    const [ox,oz]=far?travel.shift:[0,0]
    const cx=px+ox,cz=pz+oz
    const key=[far?travel.loads:0,plots.length].join('/')
    if(key===previous&&Math.hypot(cx-lastX,cz-lastZ)<10)return
    previous=key;lastX=cx;lastZ=cz
    water.geometry=far?travel.land.geometry:land.terrain.geometry
    const level=far?travel.level:base.level
    const surface=far?travel.ground:land.groundAt
    uniforms.base.value=-level(0,0)
    uniforms.offset.value.set(ox,oz)
    for(const mesh of buffers)mesh.count=0
    const reserved=(x,z)=>plots.some(p=>{
      const dx=x-p.at[0],dz=z-p.at[1]
      if(!p.airfield)return dx*dx+dz*dz<28
      const u=dx*Math.cos(p.yaw)-dz*Math.sin(p.yaw)
      const v=dx*Math.sin(p.yaw)+dz*Math.cos(p.yaw)
      return Math.abs(u)<54&&Math.abs(v)<19
    })
    scatter(cx,cz,.57,34,seed,(x,z,a,b)=>{
      if(Math.max(Math.abs(x),Math.abs(z))<22||field(x*.38,z*.38,seed)<.3)return
      const u=x-ox,v=z-oz,y=surface(u,v)
      if(y-level(u,v)<.19)return
      const size=.055+.183*a
      m.position.set(u,y-.023,v)
      m.rotation.set(0,6.28*b,0)
      m.scale.set(.92,size,.92)
      m.updateMatrix()
      put(grass,color.setHex(0x9b934e).multiplyScalar(.69+.52*b))
    })
    scatter(cx,cz,3.8,58,seed+21,(x,z,a,b)=>{
      if(a<.61||Math.hypot(x,z)<25||reserved(x,z))return
      const u=x-ox,v=z-oz,y=surface(u,v)
      if(y-level(u,v)<-.15)return
      const size=.04+.48*b**4
      m.position.set(u,y-.08*size,v)
      m.rotation.set(a,b*5.2,.3*b)
      m.scale.set(size,.55*size,size*1.25)
      m.updateMatrix()
      put(rocks,color.setHex(0x928979).multiplyScalar(.67+.44*b))
    })
    scatter(cx,cz,5.1,100,seed+47,(x,z,a,b)=>{
      const grove=field(x*.034,z*.034,seed+8)
      const margin=field(x*.102,z*.102,seed+17)
      const density=.62*grove+.38*margin+.35*a
      if(density<.61||Math.hypot(x,z)<29+10*margin||reserved(x,z))return
      const u=x-ox,v=z-oz,y=surface(u,v)
      if(y-level(u,v)<.95)return
      const scale=(.57+1.15*b)*(.65+.44*T.MathUtils.smoothstep(density,.61,.85))
      m.position.set(u,y-.08,v)
      m.rotation.set(0,a*6.28,0)
      m.scale.set(scale,scale*(.86+.25*a),scale)
      m.updateMatrix()
      const pair=woods[Math.floor(margin*woods.length)]
      put(pair[0])
      put(pair[1],color.setHex(a>.72?0xe2bf71:a<.25?0x95bd9d:0xc7d6a1).multiplyScalar(.82+.55*margin))
    })
    for(const mesh of buffers){
      mesh.instanceMatrix.needsUpdate=true
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
      mesh.computeBoundingSphere()
    }
  }
  return {root,update,water,grass,rocks,woods,
    dispose(){for(const mesh of buffers)mesh.dispose();sky.geometry.dispose();sky.material.dispose();water.material.dispose();root.removeFromParent()}}
}
