import * as T from 'three'
import {woodlandCrown} from './crown.js'
import {field,scatter} from './planet-biome.js'
import {planetSky} from './planet-sky.js'
import {planetWater} from './planet-water.js'

// Limit the moving window to one candidate per scatter cell. Even if
// every tree has the same shape, a new cell cannot evict a nearer tree.
const step=5.1,extent=100,refresh=10
const woodCapacity=(Math.ceil(2*extent/step)+1)**2

// In follow mode the orbit target is one metre above the selected feet.
// Project foreground fragments onto that plane, so the opening follows
// the citizen through zoom and rotation. Shadow passes keep the full tree.
function sightPaint(source,depth){
  const material=source.clone()
  material.customProgramCacheKey=()=>source.customProgramCacheKey()+'-sight'
  material.onBeforeCompile=(shader,renderer)=>{
    source.onBeforeCompile(shader,renderer)
    shader.uniforms.followDepth=depth
    shader.vertexShader='varying vec3 sightPosition;\n'+shader.vertexShader
      .replace('#include <project_vertex>',`#include <project_vertex>
      sightPosition=mvPosition.xyz;`)
    shader.fragmentShader='uniform float followDepth; varying vec3 sightPosition;\n'+shader.fragmentShader
      .replace('#include <alphatest_fragment>',`#include <alphatest_fragment>
      if(followDepth>0. && -sightPosition.z<followDepth){
        vec2 q=sightPosition.xy*(followDepth/-sightPosition.z);
        q.y-=clamp(q.y,-.68,.54);
        float coverage=smoothstep(.57,1.35,length(q));
        float noise=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        if(coverage<=noise)discard;
      }`)
  }
  return material
}

// Ordered coverage in the last band keeps opaque depth writes and avoids
// sorting instanced, intersecting leaves. The same mask covers the trunk.
// Finish fading before a 10 m window refresh can remove an instance.
function forestPaint(source,centre,msaa,depth){
  const material=sightPaint(source,depth)
  const sight=material.onBeforeCompile
  material.alphaToCoverage=msaa
  material.customProgramCacheKey=()=>source.customProgramCacheKey()+'-sight-forest'
  material.onBeforeCompile=(shader,renderer)=>{
    sight(shader,renderer)
    shader.uniforms.forestCentre={value:centre}
    shader.vertexShader='uniform vec2 forestCentre; varying float fringe;\n'+shader.vertexShader
      .replace('#include <project_vertex>',`#include <project_vertex>
      fringe=smoothstep(68.,${extent-refresh}.,distance(instanceMatrix[3].xz,forestCentre));`)
    shader.fragmentShader='varying float fringe;\n'+shader.fragmentShader
      .replace('#include <alphatest_fragment>',`#include <alphatest_fragment>
      if(fringe>=1.)discard;
      if(fringe>0.){
        float threshold=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        #ifdef ALPHA_TO_COVERAGE
          diffuseColor.a*=clamp(1.-fringe+.24*(threshold-.5),0.,1.);
        #else
          if(threshold<fringe)discard;
        #endif
      }`)
  }
  return material
}

// Reuse bounded instance buffers. Only a moving window of the global
// scatter field is drawn. Resource trees remain separate selectable units.
export function planetCover(scene,config,land,travel,base,trees,msaa=false){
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
  const centre=new T.Vector2()
  const followDepth={value:0}
  const woods=trees.slice(0,3).map(tree=>['trunk','crown'].map(name=>{
    const mesh=tree.getObjectByName(name)
    const geometry=name==='crown'?woodlandCrown(mesh.geometry):mesh.geometry
    return batch(geometry,forestPaint(mesh.material,centre,msaa,followDepth),woodCapacity,true)
  }))
  // Model templates are shared with other views. Keep overrides per visit.
  const overrides=new Map(),restores=[]
  for(const tree of trees)for(const name of ['trunk','crown']){
    const mesh=tree.getObjectByName(name),source=mesh.material
    if(!overrides.has(source))overrides.set(source,sightPaint(source,followDepth))
    mesh.material=overrides.get(source)
    restores.push([mesh,source])
  }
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
    centre.set(px,pz)
    const cx=px+ox,cz=pz+oz
    const key=[far?travel.loads:0,plots.length].join('/')
    if(key===previous&&Math.hypot(cx-lastX,cz-lastZ)<refresh)return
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
    scatter(cx,cz,step,extent,seed+47,(x,z,a,b)=>{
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
  return {root,update,water,grass,rocks,woods,followDepth,
    dispose(){
      for(const [mesh,source] of restores)mesh.material=source
      for(const paint of overrides.values())paint.dispose()
      for(const mesh of buffers)mesh.dispose()
      for(const pair of woods)for(const mesh of pair)mesh.material.dispose()
      sky.geometry.dispose()
      sky.material.dispose()
      water.material.dispose()
      root.removeFromParent()
    }}
}
