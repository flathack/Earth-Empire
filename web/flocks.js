import * as T from 'three'
import {hash} from './planet-biome.js'

// Ambient birds and sea animals. They follow the camera focus,
// never enter the simulation and cannot be selected.
const CELL=170,CAPACITY=110,{sin,cos,atan2,PI}=Math

// One indexed body and two wings. `beat` carries the signed wing share.
export function bird(){
  const xyz=[],beat=[],rgb=[],index=[]
  const add=(x,y,z,w,tone)=>(xyz.push(x,y,z),beat.push(w),rgb.push(tone,tone,tone),xyz.length/3-1)
  const face=(...i)=>index.push(...i)
  const rings=[[-.5,.0,.03],[-.2,.0,.095],[.12,.015,.11],[.34,.05,.06],[.47,.06,.055],[.6,.045,.012]]
  rings.forEach(([z,y,r],i)=>{
    for(let j=0;j<6;j++){
      const a=j*PI/3,k=add(cos(a)*r,y+sin(a)*r*.85,z,0,i>3?.9:.78+.22*sin(a))
      if(i){const l=k-j+(j+1)%6;face(k-6,l-6,k,l-6,l,k)}
    }
  })
  const tail=add(0,.01,-.42,0,.8)
  face(tail,add(-.14,.01,-.78,0,.55),add(.14,.01,-.78,0,.55))
  for(const s of [-1,1]){
    const rows=[[.06,.2,-.2,0],[.45,.24,-.12,.38],[.82,.12,-.14,.72],[1.18,-.12,-.2,1]]
    let before
    for(const [x,front,rear,w] of rows){
      const a=add(s*x,.05,front,s*w,1),b=add(s*x,.045,rear,s*w,.5)
      if(before)s>0?face(before[0],before[1],a,a,before[1],b):face(before[1],before[0],a,before[1],a,b)
      before=[a,b]
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geometry.setAttribute('beat',new T.Float32BufferAttribute(beat,1))
  geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}
// Dolphin or small whale, two metres long, nose along +Z.
export function swimmer(){
  const xyz=[],rgb=[],index=[]
  const rings=[[-1,.02,.03],[-.7,.0,.09],[-.2,.0,.21],[.25,.0,.23],[.6,-.02,.15],[.78,-.04,.06],[1,-.05,.015]]
  rings.forEach(([z,y,r],i)=>{
    for(let j=0;j<10;j++){
      const a=j*PI/5,k=xyz.length/3,top=.5+.5*sin(a)
      xyz.push(cos(a)*r*.85,y+sin(a)*r,z)
      rgb.push(...[1.5-top,1.5-top,1.45-.95*top])
      if(i){const l=k-j+(j+1)%10;index.push(k-10,l-10,k,l-10,l,k)}
    }
  })
  const fin=(...points)=>{const k=xyz.length/3;for(const p of points){xyz.push(...p);rgb.push(.5,.5,.52)}index.push(k,k+1,k+2,k,k+2,k+1)}
  fin([0,.2,.12],[0,.17,-.25],[0,.44,-.26])
  for(const s of [-1,1]){fin([0,.02,-.88],[s*.3,.03,-1.16],[0,.02,-1.02]);fin([s*.15,-.08,.32],[s*.42,-.2,.06],[s*.14,-.1,.12])}
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

// [count, size, metres above ground, metres per second, wing beats, tints, order]
const sea=[9,.62,7,7.5,1.2,[0xf4f6f5,0xe4e8ea],'loose']
const kinds=[
  [[13,.95,17,10.5,1.5,[0x6f6a60,0x7f7a6c],'vee'],[30,.3,11,10,4.2,[0x2b2a33,0x3a3644],'cloud'],[7,.62,12,7,1.7,[0x1d1d20],'loose'],sea],
  [[15,1,16,10.5,1.4,[0xf2f5f7,0xe2e8ee],'vee'],[6,.68,12,7,1.5,[0x17181c],'loose'],[22,.3,8,9,4.2,[0xdfe5ea,0xb7a895],'cloud'],sea],
  [[6,1.35,23,6,.35,[0x3b2c22,0x4b382a],'circle'],[11,.8,14,8,1.3,[0xe9b6a4,0xf0cfc0],'vee'],[18,.3,8,9,4,[0x9a7a52,0xb89468],'cloud'],sea],
  [[9,.72,12,8.5,2.6,[0xe02b25,0x1f6fd6,0xf2b21c],'loose'],[24,.36,9,9,4,[0x3fb84a,0x8fd13a,0x2aa58f],'cloud'],[10,.85,15,8,1.3,[0xf4f2ec],'vee'],sea]
]

// The wings beat in the vertex shader. `rhythm` holds phase and strokes per second.
export function featherMaterial(clock){
  const feather=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  feather.customProgramCacheKey=()=>'ambient-bird'
  feather.onBeforeCompile=shader=>{
    shader.uniforms.elapsed=clock
    shader.vertexShader='attribute float beat; attribute vec2 rhythm; uniform float elapsed;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        // Short glides between series of strokes.
        float effort=.18+.82*smoothstep(-.35,.25,sin(elapsed*.7+rhythm.x*5.));
        float stroke=sin(elapsed*rhythm.y*6.2832+rhythm.x*6.2832-abs(beat)*.9)*effort+.16;
        float share=abs(beat);
        transformed.y+=stroke*share*(.42+.34*share);
        transformed.x*=1.-.13*share*abs(stroke);`)
  }
  return feather
}
// `drop` lowers distant animals to the curved surface of a globe.
export function ambientLife(scene,{climate:region,seed,height,width,clock,dry,lite,drop=()=>0}){
  const zone=()=>typeof region==='function'?region():region
  const feather=featherMaterial(clock)
  const birds=new T.InstancedMesh(bird(),feather,lite?CAPACITY/2:CAPACITY)
  const rhythm=new T.InstancedBufferAttribute(new Float32Array(2*birds.count),2)
  birds.geometry.setAttribute('rhythm',rhythm)
  birds.name='bird-flocks'
  birds.castShadow=true
  const pods=dry?null:new T.InstancedMesh(swimmer(),new T.MeshStandardMaterial({vertexColors:true,roughness:.32}),12)
  for(const mesh of [birds,pods]){
    if(!mesh)continue
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled=false
    mesh.count=0
    scene.add(mesh)
  }
  if(pods)pods.name='sea-animals'
  const pose=new T.Object3D(),tint=new T.Color()
  let flocks=[],schools=[],cx=Infinity,cz=Infinity
  const half=width/2
  function route(i,j){
    const x=(i+.25+.5*hash(i,j,seed+71))*CELL,z=(j+.25+.5*hash(i,j,seed+72))*CELL
    if(Math.max(Math.abs(x),Math.abs(z))>half-30)return
    const wet=height(x,z)<-.4,pick=hash(i,j,seed+73)
    const kind=kinds[zone()][wet?3:Math.min(2,Math.floor(pick*3.4))]
    const radius=kind[6]==='circle'?15:34+30*hash(i,j,seed+74),turn=hash(i,j,seed+75)<.5?-1:1
    const at=a=>[x+radius*cos(a),z+radius*.72*sin(a+.35*sin(2*a))]
    // The flight level clears every slope half a second ahead of the flock.
    const ground=Array.from({length:32},(_,k)=>Math.max(0,height(...at(k*PI/16))))
    const level=ground.map((_,k)=>Math.max(...[-3,-2,-1,0,1,2,3].map(d=>ground[(k+d+32)%32])))
    return {kind,x,z,at,level,speed:turn*kind[3]/radius,phase:hash(i,j,seed+76)*6.28,key:hash(i,j,seed+77)}
  }
  function school(i,j){
    const x=(i+.5)*CELL*1.4,z=(j+.5)*CELL*1.4
    if(hash(i,j,seed+81)<.4)return
    for(const [dx,dz] of [[0,0],[24,0],[-24,0],[0,24],[0,-24],[9,9],[-9,-9]])if(height(x+dx,z+dz)>-1.6)return
    return {x,z,n:3+Math.floor(hash(i,j,seed+82)*3),phase:hash(i,j,seed+83)*6.28}
  }
  function gather(x,z){
    cx=x;cz=z
    const i=Math.floor(x/CELL),j=Math.floor(z/CELL),near=(list,limit)=>list.filter(Boolean)
      .sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z)).slice(0,limit)
    const found=[],pod=[]
    for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++)found.push(route(i+a,j+b))
    flocks=near(found,lite?3:6)
    if(pods){
      const u=Math.floor(x/CELL/1.4),v=Math.floor(z/CELL/1.4)
      for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)pod.push(school(u+a,v+b))
      schools=near(pod,2)
    }
    let count=0
    for(const f of flocks){
      f.start=count
      f.count=Math.min(f.kind[0],birds.instanceMatrix.count-count)
      for(let k=0;k<f.count;k++){
        rhythm.setXY(count,hash(k,f.start,seed),f.kind[4]*(.9+.2*hash(k,7,seed)))
        const shades=f.kind[5]
        birds.setColorAt(count++,tint.setHex(shades[Math.floor(hash(k,9,seed)*shades.length)]))
      }
    }
    birds.count=count
    rhythm.needsUpdate=true
    if(birds.instanceColor)birds.instanceColor.needsUpdate=true
  }
  return Object.assign(center=>{
    if(Math.hypot(center.x-cx,center.z-cz)>34)gather(center.x,center.z)
    const t=clock.value
    for(const f of flocks){
      const [,size,above,,,,order]=f.kind,base=f.phase+t*f.speed
      for(let k=0;k<f.count;k++){
        const u=hash(k,1,seed),v=hash(k,2,seed),w=hash(k,3,seed)
        let lag=0,side=0,rise=0
        if(order==='vee'){lag=Math.ceil(k/2)*1.5*size;side=(k%2?1:-1)*Math.ceil(k/2)*1.25*size;rise=.3*sin(t*.8+k)}
        else if(order==='circle'){lag=k*15;side=5*sin(t*.11+k*2);rise=k*1.6}
        else{
          const spread=order==='cloud'?3.4:6.5
          lag=spread*(2*u-1)+1.1*sin(t*.9+w*6.3);side=spread*(2*v-1)*.75+1.2*sin(t*.7+u*6.3);rise=spread*.42*sin(t*.6+v*6.3+k)
        }
        const a=base-Math.sign(f.speed)*lag/45,[x,z]=f.at(a),[nx,nz]=f.at(a+Math.sign(f.speed)*.05)
        const yaw=atan2(nx-x,nz-z),g=((a/PI*16)%32+32)%32,i=Math.floor(g)
        const ground=T.MathUtils.lerp(f.level[i],f.level[(i+1)%32],T.MathUtils.smoothstep(g-i,0,1))
        pose.position.set(x+side*cos(yaw),ground+above+rise-drop(x,z),z-side*sin(yaw))
        pose.rotation.set(-.05*sin(t+k),yaw,-Math.sign(f.speed)*(order==='circle'?.32:.16)+.1*sin(t*1.1+k),'YXZ')
        pose.scale.setScalar(size*(.92+.16*w))
        pose.updateMatrix()
        birds.setMatrixAt(f.start+k,pose.matrix)
      }
    }
    birds.instanceMatrix.needsUpdate=true
    if(pods){
      let count=0
      for(const s of schools)for(let k=0;k<s.n&&count<12;k++){
        // Leap in turns along a wide circle and travel under water between.
        const a=s.phase+t*.17-k*.11,r=17+2.4*(k%2),beat=t*.42+k*.23+s.phase,leap=sin(beat*2*PI),x=s.x+r*cos(a),z=s.z+r*sin(a)
        pose.position.set(x,-.55+1.25*leap-drop(x,z),z)
        pose.rotation.set(-.85*cos(beat*2*PI),atan2(-sin(a),cos(a)),0,'YXZ')
        pose.scale.setScalar(zone()===1?1.5:1)
        pose.updateMatrix()
        pods.setMatrixAt(count++,pose.matrix)
      }
      pods.count=count
      pods.instanceMatrix.needsUpdate=true
    }
  },{meshes:[birds,pods].filter(Boolean),reset(){cx=Infinity}})
}
