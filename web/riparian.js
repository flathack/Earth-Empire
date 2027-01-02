import * as T from 'three'
import {plant as imported} from './scenery.js'

const {sin,cos,PI}=Math
const TAU=2*PI
function source(seed){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}

// Thin leaves use a twisted ribbon. Culms, seed spikes and exposed rhizomes
// have closed cross sections so they retain volume when seen from above.
function specimens(lite){
  const rand=source(19274)
  const point=(x,y,z)=>new T.Vector3(x,y,z)
  const tip=(base,a,r,h)=>point(base.x+r*cos(a),base.y+h,base.z+r*sin(a))
  const xyz=[],rgb=[],indices=[]
  function vertex(p,color,light){
    xyz.push(p.x,p.y,p.z)
    const c=new T.Color(color)
    rgb.push(c.r*light,c.g*light,c.b*light)
  }
  function tube(start,end,r0,r1,color,segments=4){
    const first=xyz.length/3,dir=end.clone().sub(start).normalize()
    const u=dir.clone().cross(Math.abs(dir.y)>.8?point(1,0,0):point(0,1,0)).normalize()
    const v=dir.clone().cross(u)
    for(let i=0;i<segments;i++){
      const a=i*TAU/segments,offset=u.clone().multiplyScalar(cos(a)).addScaledVector(v,sin(a))
      vertex(start.clone().addScaledVector(offset,r0),color,.67)
      vertex(end.clone().addScaledVector(offset,r1),color,1.08)
      const j=first+i*2,k=first+(i+1)%segments*2
      indices.push(j,k,k+1,j,k+1,j+1)
    }
  }
  function blade(base,angle,reach,height,drop,width,color,steps=lite?2:4){
    for(let i=0;i<=steps;i++){
      const t=i/steps,p=tip(base,angle,reach*t**1.48,height*t-drop*t**3)
      const w=width*(.63+.58*sin(t*PI))*(1-t**4)+.00045
      const axis=angle+PI*.5+t*.58
      const first=xyz.length/3
      vertex(tip(p,axis,-w,.09*w),color,.42+.78*t)
      vertex(tip(p,axis,w,-.09*w),color,.53+.88*t)
      if(i)indices.push(first-2,first-1,first,first,first-1,first+1)
    }
  }
  function finish(){
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    geo.setIndex(indices.slice())
    geo.computeVertexNormals()
    xyz.length=rgb.length=indices.length=0
    return geo
  }

  const root=point(0,0,0)
  // Common reed. The leaves alternate along a jointed culm. The panicle
  // has fine drooping side branches carrying the lighter mature seeds.
  const panicle=point(.074,1.017,.015)
  tube(root,panicle,.014,.008,0x939246)
  const count=lite?4:7
  for(let i=0;i<count;i++){
    const t=.14+i*.7/count,a=i*PI+i*.11
    blade(panicle.clone().multiplyScalar(t),a,.32-t*.14,.38,.42-.32*t,.025,i<2?0xa9985c:0x85924a)
  }
  const plume=tip(panicle,.4,.103,.261)
  tube(panicle,plume,.006,.003,0xb69760,3)
  for(let i=0;i<(lite?5:13);i++){
    const t=i/(lite?5:13)
    blade(panicle.clone().lerp(plume,t),i*2.396,.118*(1-t*.7),.125,.064,.016,0xe3c68d,2)
  }
  const reed=finish()

  // Cattails grow sword-like leaves from their base. A narrow, pale male
  // spike extends above the compact brown female inflorescence.
  const axis=point(-.061,1,.057)
  tube(root,axis,.016,.009,0x7d803b)
  const head=axis.clone().multiplyScalar(1.194)
  tube(axis,head,.031,.028,0x794329,lite?5:8)
  tube(head,axis.clone().multiplyScalar(1.212),.029,.006,0x805034,5)
  tube(head,axis.clone().multiplyScalar(1.30),.007,.002,0xb49e67,3)
  for(let i=0;i<(lite?5:9);i++){
    const a=2.4*i
    blade(tip(root,a,.026,0),a,.145+.187*rand(),.83+.44*rand(),rand()*.36,
      .017+.008*rand(),i%4?0x7b883b:0xa09b55)
  }
  const cattail=finish()

  // Lower, arching sedge tussocks knit the bank between reed colonies.
  for(let i=0;i<(lite?8:16);i++){
    const a=i*2.399,h=.334+.289*rand()
    blade(tip(root,a,.036,0),a,.16+.243*rand(),h,h*(.18+.63*rand()),.017,
      i%5?0x869742:0xbba464,lite?2:3)
  }
  const sedge=finish()

  // Opposite lanceolate leaves and loose rose-coloured flower whorls.
  const stem=point(.038,.779,-.04)
  tube(root,stem,.012,.004,0x7f7838)
  for(let j=0;j<(lite?3:5);j++){
    const p=stem.clone().multiplyScalar(.16+j*(lite ? .19 : .115))
    for(const a of [j*1.571,j*1.571+PI])
      blade(p,a,.185-.017*j,.106,.064,.036,0x718341,2)
  }
  for(let i=0;i<(lite?8:16);i++){
    const t=i/(lite?8:16),a=i*2.4
    blade(stem.clone().multiplyScalar(.706+.27*t),a,.067-.039*t,.042,.016,.024,
      i%3?0xb95c79:0xe389a0,2)
  }
  const flowers=finish()

  // A cut bank exposes a few intertwined roots descending towards the water.
  for(let i=0;i<(lite?2:4);i++){
    const x=(i-1.5)*.086
    const a=point(x*.41,-.016,-.087),b=point(x*.67,.07,.07+rand()*.102)
    const c=point(x+.112*(rand()-.5),-.046,.244+rand()*.051)
    const size=.018+rand()*.019
    tube(a,b,size*1.16,size,0x614532)
    tube(b,c,size,.013,0x765540)
    tube(c,point(x-.118,-.283,.481),.013,.003,0x694e37)
    if(!lite)tube(b,point(x+.129,-.158,.353),.012,.003,0x866043,3)
  }
  return {reed,cattail,sedge,flowers,roots:finish()}
}

function windMaterial(elapsed){
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  material.onBeforeCompile=shader=>{
    shader.uniforms.bankTime=elapsed
    shader.vertexShader='uniform float bankTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      vec3 transformed=position;
      vec2 foot=instanceMatrix[3].xz;
      float breeze=sin(bankTime*1.07-foot.x*.62+foot.y*.39);
      float flutter=sin(bankTime*2.71+foot.x*1.59+foot.y*.68+position.y);
      float tip=max(position.y-.06,0.);
      float offset=tip*tip*(.055*breeze+.016*flutter+.021);
      // Resolve the common wind into the plant's local, randomly rotated axes.
      transformed.xz+=offset*vec2(instanceMatrix[0].x,instanceMatrix[2].x);
    `)
  }
  return material
}

export function riparian(scene,{shore,elevation,noise,lite=false}){
  const forms=specimens(lite)
  for(const kind in forms)forms[kind]=imported('river-'+kind)?.pflanze[1]??forms[kind]
  const poses={reed:[],cattail:[],sedge:[],flowers:[],roots:[]}
  const elapsed={value:0},material=windMaterial(elapsed)
  const rand=source(71114),item=new T.Object3D()
  function plant(kind,x,side,band,yaw,width,hue,height){
    if(Math.abs(x)<5.91||Math.abs(x)>61)return
    // Solve the signed shoreline distance for this clump rather than using
    // a fixed line of plants on each side of the river.
    let lo=2.36,hi=5.34
    for(let step=0;step<9;step++){
      const mid=(lo+hi)*.5
      if(shore(x,side*mid)<band)lo=mid
      else hi=mid
    }
    const z=side*(lo+hi)*.5
    if(Math.abs(shore(x,z)-band)>.06)return
    item.position.set(x,elevation(x,z)-.051,z)
    item.rotation.y=yaw
    item.scale.set(width,height,width)
    item.updateMatrix()
    poses[kind].push({matrix:item.matrix.clone(),tint:new T.Color().setRGB(hue,hue*(.9+.13*noise(x,z)),.93*hue)})
  }
  for(const bank of [-1,1])for(const direction of [-1,1]){
    for(let dist=6.57;dist<61;dist+=1.36+rand()*2.49){
      const x=direction*dist,wet=noise(x*.13,bank*2.2)
      const species=wet>.49?'cattail':'reed'
      const vigor=.65+.4*noise(x*.31,bank*3.1)
      const radius=.56+rand()*.91
      const count=5+Math.floor(radius*5)
      const flowers=rand()<.31
      for(let j=0;j<count;j++){
        const px=x+radius*(rand()+rand()-1),height=vigor*(.78+.42*rand())
        const kind=j%3===0?'sedge':species
        const band=kind==='sedge' ? .12+rand()*.32 : -.43+rand()*.51
        const yaw=TAU*rand(),width=.72+.35*rand(),tone=.75+.52*rand()
        if(!lite||j%2===0)plant(kind,px,bank,band,yaw,width,tone,height)
        if(flowers&&j%3===0){
          const flowerBand=.16+.23*rand()
          if(!lite||j===0)plant('flowers',px+.17,bank,flowerBand,yaw+.6,.86,1.09,height*.95)
        }
      }
      if(rand()<.64)plant('roots',x-radius,bank,.226,bank===1?PI:0,.97,.87,1)
    }
  }
  for(const [kind,instances] of Object.entries(poses)){
    if(!instances.length)continue
    const mesh=new T.InstancedMesh(forms[kind],material,instances.length)
    mesh.name='river-'+kind
    instances.forEach(({matrix,tint},index)=>{
      mesh.setMatrixAt(index,matrix)
      mesh.setColorAt(index,tint)
    })
    mesh.receiveShadow=true
    scene.add(mesh)
  }
  return seconds=>{elapsed.value=seconds}
}
