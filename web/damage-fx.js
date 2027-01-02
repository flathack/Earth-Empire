import {epochStyle} from './epoch-style.js'
import {townSmoke} from './town-centre.js'
import {worldSize} from './terrain-rules.js'
import * as T from 'three'

// Local chimney points on the exposed roof slope or the tops of the stalks.
// Keep these independent from the model cache and the simulation.
// House coordinates follow the cap geometry in house.js, including the
// 45 cm wall extension of the compact kit. No smoke from aerials or thatch.
const chimneyPoints=new WeakMap()
function hearth(e,style,node){
  if(node?.userData.external){
    if(!chimneyPoints.has(node)){
      const anchor=node.getObjectByName('anchor_smoke')
      chimneyPoints.set(node,anchor?.position.toArray())
    }
    return chimneyPoints.get(node)
  }
  if(e.type!=='house'||(style!==1&&style!==2))return
  if(e.housing===1)return [Math.abs(e.id)%3===1?-1.12:1.12,style===1?4.526:4.38,-.9]
  return style===1?[-.62,3.94,-.4]:[.68,4.15,-.42]
}
const boatVent=[0,.58,0]
const largeBarracksVents=[[1.65,4.62,.24],[1.65,4.44,.24],[2.59,5.35,-.74],[2.15,3.69,-.6]]
// Roof intersections at x=1.5, z=0.65 plus 3 cm clearance.
const roofVents=heights=>heights.map(y=>[1.5,y+.03,.65])
const hallVents=new Map([
  ['barracks',largeBarracksVents],
  ['settlement',roofVents([4.169,4.806,4.249,3.275])],
  ['granary',roofVents([4.959,5.326,4.970,4.694])],
  ['hospital',roofVents([5.046,5.596,4.581,3.744])],
  ['temple',roofVents([4.985,5.481,6.274,5.48])],
  ['university',roofVents([4.506,5.021,5.601,5.601])]
])
const largePlotVents=[1.20,1.13,1.06,.98].map(y=>[-1.52,y,1.5])
const largeHouseVents=[[.25,4.1,.2],[.25,3.98,.2],[.25,3.66,.2],[1.78,3.42,.72]]
const vents=new Map([
  ['house',      [.25,2.77,.2]],
  ['town',       townSmoke(false,3)],
  ['capital',    townSmoke(false,3)],
  ['settlement', [.13,2.50,-.14]],
  ['barracks',   [.63,3.10,.44]],
  ['stable',     [.34,3.04,-.32]],
  ['siege',      [-.25,3.52,-.35]],
  ['archery',    [.28,2.64,-.72]],
  ['temple', [.32,2.51,.18]],
  ['hospital', [.32,2.42,.18]],
  ['university', [.48,3.32,.19]],
  ['granary',    [.32,2.51,.19]],
  ['farm',       [.21,.77,-.32]],
  ['airfield',   [-.8,1.3,-.6]],
  ['navalYard',  [0,3.16,.8]],
  ['dock',       [0,2.35,0]],
  ['wall',       [0,1.25,0]],
  ['gate',       [0,2.35,0]],
  ['tower',      [0,3.1,0]],
  ['babel',      [0,7.05,-.32]],
  ['ishtar',     [0,4.2,0]],
  ['zeus',       [0,3.8,0]],
  ['alexandria', [0,3.9,0]],
  ['pharos',     [0,7.8,0]],
  ['colosseum',  [0,2.3,0]]
])
// The renderer only produces smoke, embers and glow for these building types.
export const hasDamageSmoke=type=>vents.has(type)
const limit=96, sprites=20

// One instanced draw. Each building contributes a single packed attribute,
// repeated for all its wisps and sparks. Motion is evaluated on the GPU.
const vertexShader=`
  #include <fog_pars_vertex>
  attribute vec4 vent;
  uniform float seconds;
  varying vec2 plane;
  varying float age;
  varying float power;
  varying float seed;
  varying float kind;

  void main(){
    float slot=mod(float(gl_InstanceID),20.);
    vec3 anchor=vent.xyz;
    // Negative strength marks the active spell without another GPU attribute.
    bool burning=vent.w<0.;
    bool domestic=vent.w>1.;
    if(domestic && slot>=12.){gl_Position=vec4(2.,2.,2.,1.);return;}
    power=abs(vent.w);
    float phase=fract(dot(anchor.xz,vec2(.197,.371)));
    seed=fract(slot*.618034+phase);
    plane=uv*2.-1.;
    float width, height;
    if(slot<(burning?9.:12.)){
      // A low wind draws the cooler edges away as the plume expands.
      kind=0.;
      age=fract(seconds*.26+slot/12.+phase);
      float lift=age*(domestic?4.1:2.45+power*1.95)*(burning?1.32:1.);
      anchor.y+=lift;
      anchor.x+=age*(1.55+.33*sin(seconds*1.3+lift*2.7)+.62*(seed-.5));
      anchor.z+=(.09+.38*age)*cos(seed*13.+seconds+lift*1.72);
      width=(.59+age*1.76)*(.85+.36*seed);
      if(domestic){
        float gust=sin(seconds*.83+anchor.z*.23);
        anchor.x+=age*age*(1.+.62*gust);
        width*=.66+.11*gust;
      }
      height=width*1.16;
    }else if(slot<14.){
      // Low, irregular glow on the roof, with no point lights or shadow pass.
      kind=1.;
      age=fract(seconds*1.6+seed);
      float flicker=.86+.11*sin(seconds*12.+seed*21.)+.08*cos(seconds*23.+seed);
      width=(.69+.38*seed)*flicker;
      height=width*(1.11+.19*sin(seconds*6.+phase*31.));
      anchor.y+=.24+.085*sin(seconds*7.+phase);
      anchor.x+=.24*(seed-.5);
      if(burning){
        anchor.x+=1.55*(seed-.5);
        anchor.z+=.57*sin(seed*16.);
        anchor.y+=.56+.42*seed;
        width*=1.8;
        height*=2.6;
      }
    }else{
      kind=2.;
      age=fract(seconds*(.65+.6*seed)+seed*13.);
      anchor.y+=.18+age*(1.11+seed*.68);
      anchor.x+=age*(.49+.21*sin(seed*19.+age*12.));
      anchor.z+=(seed-.5)*.51;
      width=.036+seed*.033;
      height=width*2.1;
    }
    vec4 mvPosition=modelViewMatrix*vec4(anchor,1.);
    // A planet draws its settlement in units of its own radius.
    mvPosition.xy+=position.xy*vec2(width,height)*length(modelViewMatrix[1].xyz);
    gl_Position=projectionMatrix*mvPosition;
    #include <fog_vertex>
  }
`
const fragmentShader=`
  #include <fog_pars_fragment>
  uniform float seconds;
  uniform sampler2D turbulence;
  varying vec2 plane;
  varying float age;
  varying float power;
  varying float seed;
  varying float kind;

  void main(){
    float r=dot(plane,plane);
    if(r>1.) discard;
    vec3 color;
    float alpha;
    if(kind<.5){
      vec2 p=plane*.3+vec2(seed,-seconds*.055+seed);
      float n=texture2D(turbulence,p).r;
      float fine=texture2D(turbulence,p*2.3+age*.4).r;
      float density=smoothstep(.15,.83,n+.38*fine-.6*r);
      color=mix(vec3(.026,.019,.016),vec3(.178,.159,.137),age*.71+.31*n);
      alpha=(.12+.53*sqrt(power))*density*(1.-r)*(1.-age*age);
      if(power>1.){
        color=mix(vec3(.32,.30,.27),vec3(.84,.84,.82),age+.18*n);
        alpha*=.59*(1.-age)*(.84+.16*sin(seconds*1.9+seed*3.));
      }
    }else if(kind<1.5){
      float n=texture2D(turbulence,plane*.28+vec2(seed,-seconds*.63)).r;
      float tongue=plane.x*(1.64+.65*plane.y)+.65*(n-.5);
      float heat=tongue*tongue+pow(abs(plane.y+.17),2.)+.89*(.49-n);
      float core=1.-smoothstep(.02,.55,heat);
      color=mix(vec3(1.05,.112,.009),vec3(2.,.69,.105),core*core);
      alpha=power*power*(.14*(1.-r)+.66*core)*(.68+.36*n);
    }else{
      color=vec3(2.,.62,.054);
      alpha=power*power*(1.-r)*(1.-age)*.94;
    }
    gl_FragColor=vec4(color,alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`

function turbulence(){
  const size=128,field=new Float32Array(size*size)
  let seed=90293
  for(let n=4;n<=64;n*=2){
    const grid=Float32Array.from({length:n*n},()=>{
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      return seed/4294967296
    })
    const value=(i,j)=>grid[(i%n)+(j%n)*n]
    for(let i=0;i<field.length;i++){
      const u=(i%size)*n/size,v=Math.floor(i/size)*n/size
      const x=Math.floor(u),y=Math.floor(v)
      const fx=T.MathUtils.smoothstep(u-x,0,1),fy=T.MathUtils.smoothstep(v-y,0,1)
      const a=T.MathUtils.lerp(value(x,y),value(x+1,y),fx)
      const b=T.MathUtils.lerp(value(x,y+1),value(x+1,y+1),fx)
      field[i]+=T.MathUtils.lerp(a,b,fy)/Math.sqrt(n)
    }
  }
  const bytes=Uint8Array.from(field,v=>Math.min(255,Math.max(0,346*v-116)))
  const map=new T.DataTexture(bytes,size,size,T.RedFormat)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.minFilter=map.magFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}

function plume(count){
  const quad=new T.PlaneGeometry(1,1)
  const geometry=new T.InstancedBufferGeometry()
  geometry.setIndex(quad.index)
  geometry.setAttribute('position',quad.attributes.position)
  geometry.setAttribute('uv',quad.attributes.uv)
  const ventsBuffer=new T.InstancedBufferAttribute(new Float32Array(count*4),4,false,sprites)
  ventsBuffer.setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('vent',ventsBuffer)
  geometry.instanceCount=0
  return {geometry,ventsBuffer}
}
function smoulder(){
  const uniforms=T.UniformsUtils.clone(T.UniformsLib.fog)
  uniforms.turbulence={value:turbulence()}
  uniforms.seconds={value:0}
  return new T.ShaderMaterial({
    uniforms,vertexShader,fragmentShader,transparent:true,depthWrite:false,fog:true
  })
}
function ventOf(e,epoch){
  const style=epochStyle(epoch)
  const continental=e.type==='house'&&e.housing===1?largeHouseVents:
    e.type==='farm'&&e.housing===1?largePlotVents:
    e.housing===2?hallVents.get(e.type):null
  return e.type==='town'||e.type==='capital'?townSmoke(e.housing===2,epoch):continental?continental[style]:vents.get(e.type)
}

// Smoke and flames of single buildings in their own frames. All share one
// material, so one clock drives every plume.
export function roofFires(){
  const material=smoulder()
  return {
    clock(ms){material.uniforms.seconds.value=ms*.001},
    create(e,epoch){
      const vent=ventOf(e,epoch)
      if(!vent)return null
      const {geometry,ventsBuffer}=plume(1),mesh=new T.Mesh(geometry,material)
      mesh.frustumCulled=false
      mesh.renderOrder=2
      mesh.raycast=()=>{}
      geometry.instanceCount=sprites
      mesh.userData.burn=(health,burning)=>{
        const strength=burning?-1:1-T.MathUtils.smoothstep(health,.055,.45)
        mesh.visible=!!strength
        if(!strength||strength===ventsBuffer.getW(0)&&ventsBuffer.version)return
        ventsBuffer.setXYZW(0,...vent,strength)
        ventsBuffer.needsUpdate=true
      }
      return mesh
    }
  }
}

export function damageEffects(scene,height=()=>0){
  const {geometry,ventsBuffer}=plume(limit),material=smoulder(),{uniforms}=material
  const mesh=new T.Mesh(geometry,material)
  mesh.visible=false
  mesh.frustumCulled=false
  mesh.renderOrder=2
  scene.add(mesh)

  return function update(game,ms,nodes){
    uniforms.seconds.value=ms*.001
    let used=0
    // Rebuild solely from the current public view. Never keep a particle
    // trail alive after loss of vision, repairs or destruction.
    if(game?.vision?.length===10000)for(const domestic of [false,true]){
      if(used===limit)break
      // Reconstructed frames append static trees and minerals after all actors.
      const end=game.entities.length-(game.staticCount??0)
      for(let i=0;i<end;i++){
        const e=game.entities[i]
        if(e.remembered||e.owner<0||e.buildLeft||e.planned||!(e.hp>0))continue
        if(domestic===!!(e.burning||e.hp<e.maxHp*.45))continue
        if(domestic&&!vents.has(e.type))continue
        const epoch=game.players?.[e.owner]?.epoch??e.epoch,style=epochStyle(epoch)
        const vent=domestic?hearth(e,style,nodes?.get(e.id)):e.burning&&e.type==='boat'?boatVent:ventOf(e,epoch)
        if(!vent||!Number.isFinite(e.x)||!Number.isFinite(e.z))continue
        const scale=100/worldSize(game.settings)
        const col=T.MathUtils.clamp(Math.floor(e.x*scale+50),0,99)
        const row=T.MathUtils.clamp(Math.floor(e.z*scale+50),0,99)
        if(game.vision[100*row+col]!=='2')continue
        const strength=domestic?2:e.burning?-1:1-T.MathUtils.smoothstep(e.hp/e.maxHp,.055,.45)
        ventsBuffer.setXYZW(used,e.x+vent[0],vent[1]+height(e.x,e.z),e.z+vent[2],strength)
        if(++used===limit)break
      }
    }
    const previous=geometry.instanceCount/sprites
    if(used<previous)ventsBuffer.array.fill(0,used*4,previous*4)
    if(used||previous)ventsBuffer.needsUpdate=true
    geometry.instanceCount=used*sprites
    mesh.visible=used>0
  }
}
