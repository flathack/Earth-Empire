import * as T from 'three'
import {rooted} from './valley-cover.js'
import {hash} from './planet-biome.js'
import {bird,featherMaterial,swimmer} from './flocks.js'

// Plants and animals of the coast (#642): fishing grounds with shoals,
// leaping fish and gulls, kelp, reeds, driftwood, starfish, seals, turtles
// and whales. Decoration around the camera, never part of the simulation.
const {sin,cos,atan2,PI,floor,min,max,abs,hypot}=Math,TAU=2*PI
const LAYER=86,SHIFT=16
const SHOAL=46,GROUNDS=4,LEAPERS=3,GULLS=7

function geometry(xyz,rgb,index){
  const shape=new T.BufferGeometry()
  shape.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  shape.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  shape.setIndex(index)
  shape.computeVertexNormals()
  return shape
}
// A body of rings along Z. Each ring: z, centre height, width, height, tone.
function loft(rings,sides,paint,extra){
  const xyz=[],rgb=[],index=[]
  rings.forEach(([z,y,w,h],i)=>{
    for(let j=0;j<sides;j++){
      const a=j*TAU/sides,k=xyz.length/3
      xyz.push(cos(a)*w,y+sin(a)*h,z)
      rgb.push(...paint(sin(a),z))
      if(i){const l=k-j+(j+1)%sides;index.push(k-sides,l-sides,k,l-sides,l,k)}
    }
  })
  extra?.((points,tone)=>{
    const k=xyz.length/3
    for(const p of points){xyz.push(...p);rgb.push(...tone)}
    // Visible from both sides.
    for(let i=2;i<points.length;i++)index.push(k,k+i-1,k+i,k,k+i,k+i-1)
  })
  return geometry(xyz,rgb,index)
}
// One metre long, nose along +Z, darker back than belly.
const fish=()=>loft([[-.36,0,.012,.03],[-.2,0,.05,.08],[.05,0,.085,.13],[.3,0,.07,.1],[.48,0,.012,.02]],6,
  up=>{const tone=.75-.45*up;return [tone,tone,tone*1.05]},
  add=>{
    add([[0,0,-.33],[-.09,.1,-.54],[0,.02,-.47],[.09,.1,-.54]],[.45,.45,.47])
    for(const s of [-1,1])add([[s*.07,-.02,.2],[s*.2,-.02,.06],[s*.08,-.02,.08]],[.6,.6,.62])
  })
const turtle=()=>loft([[-.5,.06,.02,.01],[-.38,.08,.26,.1],[-.1,.1,.39,.17],[.2,.1,.36,.15],[.42,.07,.16,.06],[.5,.07,.085,.07],[.66,.08,.09,.07],[.76,.07,.02,.02]],9,
  (up,z)=>z>.44?[.55,.6,.34]:up>0?[.30+.12*abs(sin(z*17)),.27+.1*abs(sin(z*17)),.13]:[.66,.6,.4],
  add=>{for(const s of [-1,1]){
    add([[s*.3,.06,.3],[s*.78,.04,.06],[s*.66,.04,-.1],[s*.32,.06,.12]],[.46,.5,.27])
    add([[s*.2,.05,-.34],[s*.42,.03,-.58],[s*.24,.03,-.52]],[.46,.5,.27])
  }})
const seal=()=>loft([[-.9,.07,.05,.03],[-.66,.13,.15,.12],[-.2,.24,.3,.24],[.22,.26,.29,.25],[.52,.31,.19,.19],[.72,.4,.14,.14],[.9,.42,.12,.115],[1.04,.4,.06,.05]],10,
  up=>{const tone=.55-.16*up;return [tone,tone*.97,tone*.92]},
  add=>{for(const s of [-1,1]){
    add([[s*.24,.12,.34],[s*.52,.02,.1],[s*.42,.02,-.02],[s*.25,.1,.1]],[.27,.26,.25])
    add([[s*.03,.08,-.84],[s*.26,.03,-1.16],[s*.02,.05,-1.02]],[.27,.26,.25])
  }})
// Ribbons just under the surface, spread out by the swell.
function kelp(){
  const xyz=[],rgb=[],index=[]
  for(let b=0;b<15;b++){
    // All ribbons trail with the current, some more than others.
    const a=1.1*Math.sin(b*2.4)+(b%5===4?2.6:0),length=.45+.75*((b*.37)%1),bend=(b%2?1:-1)*(.25+.5*((b*.61)%1))
    for(let i=0;i<=5;i++){
      const t=i/5,d=t*length,turn=a+bend*t*t,w=.034*sin(PI*min(.94,t*.8+.16))
      for(const s of [-1,1]){
        xyz.push(cos(turn)*d-sin(turn)*w*s,.03+.05*t,sin(turn)*d+cos(turn)*w*s)
        rgb.push(.5+.6*t,.5+.6*t,.42+.4*t)
      }
      if(i){const k=xyz.length/3-4;index.push(k,k+1,k+2,k+1,k+3,k+2,k,k+2,k+1,k+1,k+2,k+3)}
    }
  }
  return geometry(xyz,rgb,index)
}
function star(){
  const xyz=[0,.07,0],rgb=[1.1,1.05,1],index=[]
  for(let i=0;i<10;i++){
    const a=i*PI/5,r=i%2?.2:.5
    xyz.push(cos(a)*r,.015,sin(a)*r);rgb.push(.8,.78,.75)
    index.push(0,1+(i+1)%10,1+i)
  }
  return geometry(xyz,rgb,index)
}
// A bleached trunk with two broken branches.
const driftwood=()=>loft([[-1,.1,.05,.05],[-.6,.1,.1,.09],[0,.13,.12,.11],[.6,.11,.1,.1],[1,.16,.13,.12],[1.06,.16,.05,.05]],7,
  (up,z)=>{const tone=.8+.2*up+.08*sin(z*23);return [tone,tone*.96,tone*.88]},
  add=>{
    add([[.03,.15,.1],[.5,.34,.42],[.55,.33,.45],[.06,.12,.2]],[.82,.78,.7])
    add([[-.04,.15,-.3],[-.36,.26,-.62],[-.39,.25,-.57],[-.06,.13,-.2]],[.82,.78,.7])
  })

// `place(x,z)` is the local frame at chart metres and `read(x,z)` returns
// height, distance to the shore, kind of beach and weed there, or null.
// Rectangular maps turn the `spots` off. Their fishing grounds are resources.
export function shoreLife(scene,{place,read,climate,frozen=()=>false,seed,clock,kit,spots=true}){
  const pose=new T.Object3D(),tint=new T.Color(),meshes=[]
  function layer(name,shape,material,limit,{shadow=false,glass=false}={}){
    const mesh=new T.InstancedMesh(shape,material,limit)
    mesh.name=name
    mesh.frustumCulled=false
    mesh.castShadow=shadow
    mesh.receiveShadow=!glass
    mesh.count=0
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    // Allocate the tints before the first frame compiles the program.
    mesh.setColorAt(0,tint.set(0xffffff))
    if(glass)mesh.renderOrder=2
    scene.add(mesh)
    meshes.push(mesh)
    return mesh
  }
  const swim=(opacity,beat,reach)=>{
    const material=new T.MeshLambertMaterial({vertexColors:true,transparent:opacity<1,opacity,depthWrite:opacity===1})
    material.customProgramCacheKey=()=>'swim'+beat+reach
    material.onBeforeCompile=shader=>{
      shader.uniforms.elapsed=clock
      shader.vertexShader='uniform float elapsed;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        float own=float(gl_InstanceID)*1.7;
        transformed.x+=sin(elapsed*${beat.toFixed(1)}+own-position.z*4.)*${reach.toFixed(3)}*(.5-position.z);`)
    }
    return material
  }
  const solid=new T.MeshStandardMaterial({vertexColors:true,roughness:.85})
  const body=fish()
  const shoals=layer('shoals',body,swim(.62,9,.09),GROUNDS*SHOAL+120,{glass:true})
  const leapers=layer('leaping-fish',body,new T.MeshStandardMaterial({vertexColors:true,roughness:.25,metalness:.2}),GROUNDS*LEAPERS)
  const turtles=layer('turtles',turtle(),swim(.88,2,.02),6,{glass:true})
  const whales=layer('whales',swimmer(),new T.MeshStandardMaterial({vertexColors:true,roughness:.35}),2)
  const spouts=layer('spouts',new T.IcosahedronGeometry(1,1),new T.MeshLambertMaterial({transparent:true,opacity:.42,depthWrite:false}),24,{glass:true})
  const feathers=layer('gulls',bird(),featherMaterial(clock),GROUNDS*GULLS,{shadow:true})
  const rhythm=new T.InstancedBufferAttribute(new Float32Array(2*GROUNDS*GULLS),2)
  for(let i=0;i<rhythm.count;i++)rhythm.setXY(i,hash(i,3,seed),1.1+.3*hash(i,4,seed))
  feathers.geometry.setAttribute('rhythm',rhythm)
  const seals=layer('seals',seal(),solid,26,{shadow:true})
  // Plants and flotsam shrink at the rim of their layer, see valley-cover.js.
  const rim={focus:{value:new T.Vector3()},swell:{value:1}},root=material=>rooted(material,LAYER-SHIFT-1,rim)
  const logs=layer('driftwood',driftwood(),root(solid),60,{shadow:true})
  const stars=layer('starfish',star(),root(solid),90)
  const stones=layer('surf-stones',kit.rockGeo,root(kit.rockMat),420,{shadow:true})
  const reeds=layer('shore-reeds',kit.tuft,root(kit.stalks),2600)
  const sway=new T.MeshLambertMaterial({vertexColors:true,transparent:true,opacity:.5,depthWrite:false})
  sway.customProgramCacheKey=()=>'kelp'
  sway.onBeforeCompile=shader=>{
    shader.uniforms.elapsed=clock
    shader.vertexShader='uniform float elapsed;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      float away=dot(position.xz,position.xz),own=instanceMatrix[3].x*.21+instanceMatrix[3].z*.17+instanceMatrix[3].y*.19;
      transformed.x+=.34*away*sin(elapsed*.75+own);
      transformed.z+=.26*away*cos(elapsed*.58+own*1.3);`)
  }
  const weeds=layer('kelp',kelp(),root(sway),2200,{glass:true})
  // Rings spread where a fish feeds or falls back into the water.
  const ripple=new T.MeshBasicMaterial({color:0xe6f5f3,transparent:true,depthWrite:false})
  ripple.customProgramCacheKey=()=>'feeding-rings'
  ripple.onBeforeCompile=shader=>{
    shader.uniforms.elapsed=clock
    shader.vertexShader='varying vec2 flat2; varying float own; uniform float elapsed;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n  flat2=position.xz; own=float(gl_InstanceID)*.381;')
    shader.fragmentShader='varying vec2 flat2; varying float own; uniform float elapsed;\n'+shader.fragmentShader
      .replace('#include <opaque_fragment>',`
        float age=fract(elapsed*.31+own),d=length(flat2)*2.;
        float ring=1.-smoothstep(.0,.10,abs(d-age)),inner=1.-smoothstep(.0,.07,abs(d-age*.62));
        diffuseColor.a=(ring+.6*inner)*(1.-age)*smoothstep(1.,.85,d)*.62;
        #include <opaque_fragment>`)
  }
  const rings=layer('feeding-rings',new T.PlaneGeometry(1,1).rotateX(-PI/2),ripple,GROUNDS*10,{glass:true})

  let cx=Infinity,cz=Infinity,grounds=[],passing=[],pods=[],strollers=[]
  function put(mesh,x,z,y,scale,yaw=0,colour,pitch=0){
    if(mesh.count>=mesh.instanceMatrix.count)return
    pose.position.set(0,y,0)
    pose.rotation.set(pitch,yaw,0,'YXZ')
    if(typeof scale==='number')pose.scale.setScalar(scale)
    else pose.scale.set(...scale)
    pose.updateMatrix()
    mesh.setMatrixAt(mesh.count,pose.matrix.premultiply(place(x,z)))
    if(colour!==undefined)mesh.setColorAt(mesh.count,tint.set(colour))
    mesh.count++
  }
  const cells=(step,reach,visit)=>{
    const a=floor(cx/step),b=floor(cz/step),n=Math.ceil(reach/step)
    for(let i=a-n;i<=a+n;i++)for(let j=b-n;j<=b+n;j++){
      const u=hash(i,j,seed+201),v=hash(i,j,seed+202),x=(i+.15+.7*u)*step,z=(j+.15+.7*v)*step
      if(hypot(x-cx,z-cz)>reach)continue
      const at=read(x,z)
      if(at)visit(x,z,at,hash(i,j,seed+203),hash(i,j,seed+204),u)
    }
  }
  const nearest=(list,limit)=>list.sort((a,b)=>hypot(a.x-cx,a.z-cz)-hypot(b.x-cx,b.z-cz)).slice(0,limit)
  // Fixed plants and everything that lies on the beach.
  function gather(){
    const zone=climate()
    for(const mesh of [weeds,reeds,stars,logs,stones,seals])mesh.count=0
    cells(2.1,LAYER,(x,z,[height,shore,kind,weed],a,b)=>{
      const sand=kind>.37
      if(height<-1.1&&height>-7&&shore<-7&&weed>.54&&a<.85)
        put(weeds,x,z,.02,(1.1+1.3*b)*(spots?1:.72),a*2.2+weed*9,zone===1||weed>.64?[0x6d5426,0x7d6130][+(b>.5)]:[0x4f7a2c,0x3c6a30,0x6c7c33][floor(b*3)])
      if(!sand&&shore>-3.4&&shore<1.6&&weed>.44&&zone!==1)for(let k=0;k<2;k++)
        put(reeds,x+k*.8,z+(b-.5)*1.4,-.05,[1.1,1.5+1.1*b,1.1],a*TAU+k*2,zone===2?0xa79a58:[0x7d9146,0x8d9a52][k])
      if(!sand&&shore>-7&&shore<1.2&&a>.66){
        const r=.25+1.05*b*b
        put(stones,x,z,-.3*r,[r,r*.7,r*1.25],b*TAU,shore<.4?0x5f5b52:0x8c8475)
      }
      if(sand&&shore>-2.5&&shore<3&&a>.955&&zone!==1)put(stars,x,z,.02,.5+.35*b,b*TAU,[0xe0662f,0xd98a3a,0xb7433a][floor(b*3)])
      if(shore>3.2&&shore<6.4&&a<.022)put(logs,x,z,.0,[1+.5*b,1+.5*b,1.2+1.5*b],b*TAU,0xb9ab95)
    })
    if(zone===1)cells(34,110,(x,z,at,a)=>{
      // Small colonies lie close to the water.
      if(a<.45||at[1]<-8||at[1]>14)return
      for(let k=0;k<6;k++){
        const u=x+6*(hash(k,floor(x),seed+211)-.5),v=z+6*(hash(k,floor(z),seed+212)-.5),here=read(u,v)
        if(here&&here[1]>3.4&&here[1]<9)put(seals,u,v,0,.85+.4*hash(k,3,floor(x)),hash(k,floor(z),seed)*TAU,[0xb9b2a6,0x8b8378,0x6a655f][k%3])
      }
    })
    const places=[],shallow=[],deep=[],slow=[]
    cells(74,150,(x,z,[height,shore],a,b,u)=>{
      if(height>-2.4||shore>-14)return
      if(spots&&a<.42&&height>-17)places.push({x,z,key:b,size:3.5+3*u,turn:b<.5?-1:1})
      else if(a<.74)shallow.push({x,z,key:b,n:9+floor(13*u),turn:u<.5?-1:1})
      else if(a>.85&&height<-9)deep.push({x,z,key:b})
      if(zone===3&&b>.55&&height>-9)slow.push({x:x+12,z,key:u})
    })
    grounds=nearest(places,GROUNDS)
    passing=nearest(shallow,6)
    pods=zone===3?[]:nearest(deep,2)
    strollers=nearest(slow,6)
    for(const ground of grounds)ground.at=place(ground.x,ground.z).clone()
    for(const school of passing)school.at=place(school.x,school.z).clone()
    for(const whale of pods)whale.at=place(whale.x,whale.z).clone()
    for(const one of strollers)one.at=place(one.x,one.z).clone()
    for(const mesh of meshes)if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
  }
  function set(mesh,at,x,y,z,yaw,pitch,scale,colour){
    if(mesh.count>=mesh.instanceMatrix.count)return
    pose.position.set(x,y,z)
    pose.rotation.set(pitch,yaw,0,'YXZ')
    if(typeof scale==='number')pose.scale.setScalar(scale)
    else pose.scale.set(...scale)
    pose.updateMatrix()
    mesh.setMatrixAt(mesh.count,pose.matrix.premultiply(at))
    if(colour!==undefined)mesh.setColorAt(mesh.count,tint.set(colour))
    mesh.count++
  }
  const silver=[0x8fa9b3,0x7893a0,0xa7b9bd],warm=[0xe7a13b,0x3f8fd0,0xe5d34d]
  function animate(){
    const t=clock.value,tropic=climate()===3,ice=frozen()
    for(const mesh of [shoals,leapers,turtles,whales,spouts,feathers,rings])mesh.count=0
    // Pack ice covers everything that lives in the water.
    weeds.visible=!ice
    if(ice)return
    for(const [g,{at,key,size,turn}] of grounds.entries()){
      // The shoal circles and breathes. Every fish keeps its own lane.
      for(let k=0;k<SHOAL;k++){
        const u=hash(k,1,seed),v=hash(k,2,seed),r=size*(.12+.95*Math.sqrt(u))*(1+.13*sin(t*.5+key*9+v*3))
        const a=turn*(t*(1.5/r+.08)+v*.7)+k*2.4,lane=.5*sin(t*.9+k)
        set(shoals,at,cos(a)*(r+lane),.05,sin(a)*(r+lane)*.8,atan2(-sin(a)*turn,cos(a)*turn*.8),0,[1,.3,.85+.45*u],(tropic?warm:silver)[k%3])
      }
      for(let k=0;k<7;k++){
        const a=k*2.4+floor(t*.31+((g*10+k)*.381))*1.9,r=size*(.25+.75*((k*.37+key)%1))
        set(rings,at,cos(a)*r,.07,sin(a)*r,0,0,2.2+1.5*((k*.61)%1))
      }
      for(let k=0;k<LEAPERS;k++){
        const pace=t/(3.7+k*.9)+key*7+k*.37,step=floor(pace),age=(pace-step)*(3.7+k*.9)
        const a=hash(step,k,seed+g)*TAU,r=size*.8*hash(step,k+9,seed+g),yaw=hash(step,k+5,seed)*TAU
        if(age<.9){
          const f=age/.9
          set(leapers,at,cos(a)*r+sin(yaw)*(f-.5)*1.9,3.4*f*(1-f)-.1,sin(a)*r+cos(yaw)*(f-.5)*1.9,yaw,-1.15*(1-2*f),.95,tropic?0xf0b45a:0xc3d2d6)
        }
      }
      for(let k=0;k<GULLS;k++){
        const r=size*1.1+2.6*k%7,side=k%2?1:-1,a=side*t*(.42+.05*k)+k*2.1+key*6
        // One gull after the other dives for its catch.
        const dive=max(0,sin(t*.36+k*1.9+key*9)-.86)/.14,y=6.5+1.3*sin(t*.5+k)+k*.35
        set(feathers,at,cos(a)*r,y-(y-.5)*dive,sin(a)*r,atan2(-sin(a)*side,cos(a)*side),.5*dive,.62,0xf3f5f4)
      }
    }
    for(const {at,key,n,turn} of passing)for(let k=0;k<n;k++){
      // Smaller groups travel along a wide loop in file.
      const u=hash(k,5,seed),a=turn*(t*.13-k*.055)+key*9,r=15+2.6*(u-.5)+.5*sin(t+k)
      set(shoals,at,cos(a)*r,.05,sin(a)*r*.7,atan2(-sin(a)*turn,cos(a)*turn*.7),0,[1,.3,.8+.5*u],(tropic?warm:silver)[floor(key*3)])
    }
    for(const {at,key} of strollers){
      const a=t*.035+key*9
      set(turtles,at,cos(a)*13,.02,sin(a)*9,atan2(-sin(a),cos(a)*.7),0,[1.1,.5,1.1])
    }
    for(const {at,key} of pods){
      // Half a minute below, then the back, the blow and the fluke.
      const cycle=38,pace=t/cycle+key,age=(pace%1)*cycle,a=floor(pace)*2.1+key*6,up=age<9?sin(PI*age/9):-1
      if(up<0)continue
      const run=-7+age*1.55,x=sin(a)*run,z=cos(a)*run
      set(whales,at,x,-1.95+1.5*up,z,a,.30*(age/9-.5),[5,4.1,5.6],0x56636c)
      for(let k=0;k<8;k++){
        const puff=age-1.6-k*.13
        if(puff<0||puff>2.4)continue
        set(spouts,at,x+sin(a)*3.2+.3*puff*cos(k*2.4),.6+3.1*puff*Math.exp(-.45*puff)*(1+.1*k),z+cos(a)*3.2+.3*puff*sin(k*2.4),0,0,(.14+.3*puff)*(1-puff/2.5),0xf1f7f8)
      }
    }
    for(const mesh of [shoals,leapers,turtles,whales,spouts,feathers,rings]){
      mesh.instanceMatrix.needsUpdate=true
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
    }
  }
  return {
    meshes,
    replant(){cx=Infinity},
    update(x,z){
      rim.focus.value.setFromMatrixPosition(place(x,z))
      if(hypot(x-cx,z-cz)>SHIFT){
        cx=x;cz=z
        gather()
        for(const mesh of [weeds,reeds,stars,logs,stones,seals])mesh.instanceMatrix.needsUpdate=true
      }
      animate()
    },
    report:()=>Object.fromEntries(meshes.map(mesh=>[mesh.name,mesh.count]))
  }
}
