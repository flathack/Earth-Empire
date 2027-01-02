import * as T from 'three'
import {field,hash,scatter} from './planet-biome.js'
import {foliage,importedFoliage} from './crown.js'
import {brightened} from './scenery.js'
import {seasonUniforms,snowy} from './sky-state.js'
import {cactus,fern,frondMaterial,iceShards} from './palm.js'
import {VOLCANO} from './landmarks.js'

// Plants grow towards the focus and shrink to nothing at the rim of their
// layer. Instances are only exchanged beyond it, so nothing pops (#644).
// `focus` and `swell` are shared uniforms, `reach` belongs to the layer.
export function rooted(source,reach,{focus,swell}){
  const material=source.clone(),compile=source.onBeforeCompile,key=source.customProgramCacheKey()
  material.customProgramCacheKey=()=>key+'-rooted'
  material.onBeforeCompile=(shader,renderer)=>{
    compile.call(source,shader,renderer)
    Object.assign(shader.uniforms,{plantFocus:focus,plantSwell:swell,plantReach:{value:reach}})
    shader.vertexShader='uniform vec3 plantFocus; uniform float plantReach,plantSwell;\n'+shader.vertexShader.replace('#include <project_vertex>',
      `transformed*=plantSwell*(1.-smoothstep(.8*plantReach,plantReach,distance(instanceMatrix[3].xyz,plantFocus)));
      #include <project_vertex>`)
  }
  return material
}
const REFRESH=12

// Follow the map focus, keeping draw calls and storage independent of map
// size. Low vegetation only. Full-size trees are gatherable Rust entities.
export function valleyCover(scene,terrain,ground,seed,land){
  const {width,climate,region,vivid,features=[],place,closed,level=ground}=terrain
  const cones=features.filter(f=>f.shape===VOLCANO)
  const pose=new T.Object3D(),color=new T.Color(),groups=[]
  // On a globe `place` turns chart coordinates into a local frame, while
  // `level` still tells land from water.
  function seat(){
    if(!place)return pose.updateMatrix()
    const {x,z}=pose.position
    pose.position.x=pose.position.z=0
    pose.updateMatrix()
    pose.matrix.premultiply(place(x,z))
  }
  const focus={value:new T.Vector3()},swell={value:1},paints=new Map()
  function layer(geometry,source,limit,shadow,reach=124){
    const id=source.uuid+reach
    if(!paints.has(id))paints.set(id,rooted(source,reach-REFRESH-1,{focus,swell}))
    const mesh=new T.InstancedMesh(geometry,paints.get(id),limit)
    mesh.name='plants'
    mesh.userData.source=source
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.castShadow=shadow
    mesh.receiveShadow=true
    mesh.count=0
    scene.add(mesh)
    groups.push(mesh)
    return Object.assign((x,y,z,rx,ry,rz,a,b,tint,light)=>{
      if(mesh.count>=limit)return
      pose.position.set(x,y,z)
      pose.rotation.set(a,b,0)
      pose.scale.set(rx,ry,rz)
      seat()
      mesh.setMatrixAt(mesh.count,pose.matrix)
      mesh.setColorAt(mesh.count++,color.setHex(tint).multiplyScalar(light))
    },{mesh})
  }
  // Woods reach a little further than the scattered plants.
  const WOODS=130,FLOOR=78,GRASS=60
  const rock=layer(land.rockGeo,land.rockMat,3600,true)
  const grass=layer(land.tuft,land.stalks,22000,false,GRASS)
  // The leaf atlas is green already, the tints were made for a pale map.
  const bush=brightened('shrub',1,climate===1?[11,6.6,13]:[5.4,3.6,5])
  const shrub=bush?layer(bush,importedFoliage([bush],'shrub').material,vivid?42000:4200,true):
    layer(...foliage(undefined,false,climate),vivid?42000:4200,true)
  const solid=new T.MeshStandardMaterial({vertexColors:true,roughness:.82})
  const ferns=vivid&&climate===3?layer(fern(),frondMaterial(),30000,true):null
  const cacti=vivid&&climate===2?layer(cactus(),solid,700,true):null
  const shards=vivid&&climate===1?layer(iceShards(),Object.assign(solid,{roughness:.2}),1400,true):null
  const blooms=vivid&&land.flowers&&climate!==1&&climate!==2?layer(land.flowers,land.stalks,2600,false,GRASS):null
  let cx=Infinity,cz=Infinity
  function trail(v,u){
    const d=Math.abs(u),span=region.x
    const gain=T.MathUtils.smoothstep(d,7,34)*(1-T.MathUtils.smoothstep(d/span,.38,.5))
    return Math.abs(v-gain*(7*Math.sin(u*.039)+1.8*Math.sin(u*.107+region.y)))<2.1
  }
  function bare(x,z){
    if(closed)return closed(x,z)
    if(Math.max(Math.abs(x),Math.abs(z))>width/2)return true
    const u=x-region.x*Math.round(x/region.x),v=-z-region.x*Math.round(-z/region.x)
    if(features.some(f=>f.fall&&Math.hypot(x-f.fall.x,z-f.fall.z)<10))return true
    return Math.hypot(u,v)<16||trail(u,v)||trail(v,u)
  }
  // Forest floor: litter, seedlings, brushwood, fallen trunks and stumps.
  let trees=[]
  const mulch=vivid&&climate!==2?layer(litter(),litterPaint(climate),1600,false):null
  const logs=vivid&&climate!==2?layer(log(),new T.MeshStandardMaterial({vertexColors:true,roughness:.95}),700,true):null
  const wood=logs?new T.MeshStandardMaterial({vertexColors:true,roughness:.97}):null
  const roots=logs?layer(rootSpread(),wood,900,false,FLOOR):null
  const twigs=logs?layer(brushwood(),wood,3600,false,FLOOR):null
  const sods=logs&&climate!==1?layer(mosses(),wood,1800,false,FLOOR):null
  if(vivid)for(const mesh of groups)if(mesh.userData.source!==land.stalks&&mesh!==mulch?.mesh&&mesh!==shards?.mesh&&!mesh.material.alphaTest)snowy(mesh)
  function forestFloor(){
    for(const {position:{x,z},userData} of trees){
      const away=Math.hypot(x-cx,z-cz)
      if(away>WOODS)continue
      const k=userData.id,roll=n=>hash(k,n,seed+91),y=ground(x,z)
      if(mulch){
        const sx=Math.atan2(y-ground(x+2,z),2),sz=Math.atan2(ground(x,z+2)-y,2)
        pose.rotation.order='XYZ'
        pose.position.set(x,y+.045,z)
        pose.rotation.set(-sz,roll(1)*6.28,-sx,'XZY')
        pose.scale.setScalar(3.6+2.6*roll(2))
        seat()
        pose.rotation.order='XYZ'
        if(mulch.mesh.count<1600){
          mulch.mesh.setMatrixAt(mulch.mesh.count,pose.matrix)
          mulch.mesh.setColorAt(mulch.mesh.count++,color.setHex(climate===1?0xb9bcbc:climate===3?0x8a7d55:0xb08a5c).multiplyScalar(.75+.4*roll(3)))
        }
      }
      const around=(n,near,far)=>{const a=roll(n)*6.28,d=near+(far-near)*roll(n+1),u=x+d*Math.cos(a),v=z+d*Math.sin(a);return [u,ground(u,v),v]}
      // Brushwood in groups, denser in the middle distance of the trunk.
      const bushes=climate===1?1:climate===3?3:2+Math.floor(2*roll(4))
      for(let i=0;i<bushes;i++){
        const [u,h,v]=around(10+2*i,1.3,5.2),r=.35+.75*roll(30+i)
        if(h<.2&&!place)continue
        for(let j=0;j<4;j++){
          const a=j*2.4+k,d=r*.55*(1-j/5)
          shrub(u+d*Math.cos(a),h+r*(.2+.13*j),v+d*Math.sin(a),r*.78,r*.74,r*.78,roll(40+i),a,
            climate===1?0x5b6b60:climate===3?0x3f6527:[0x53652f,0x63702f,0x475a2c][i%3],.6+.13*j)
        }
      }
      // Seedlings keep the silhouette of a small tree.
      if(climate!==3&&roll(5)>.35){
        const [u,h,v]=around(50,1.8,5.6),r=.3+.4*roll(52)
        for(let j=0;j<3;j++)shrub(u,h+r*(.7+1.15*j),v,r*(1-.24*j),r*.95,r*(1-.24*j),0,k+j,climate===1?0x48605a:0x67813a,.75+.12*j)
      }
      if(ferns)for(let i=0;i<3;i++){
        const [u,h,v]=around(60+2*i,1,5),r=.7+.8*roll(70+i)
        ferns(u,h-.05,v,r,r,r,0,roll(74+i)*6.28,0x5f8d33,.6+.5*roll(77+i))
      }
      // Roots break the surface around the trunk. Fallen branches, clods of
      // earth and mossy stones cover the ground between the trees.
      if(roots&&away<FLOOR+6){
        const r=1.05+.5*roll(7)
        roots(x,y+.01,z,r,.8+.5*roll(8),r,0,roll(1)*6.28,climate===1?0x8d8478:climate===3?0x5d4a34:0x6b5238,.75+.35*roll(9))
      }
      if(twigs&&away<FLOOR+6)for(let i=0;i<4;i++){
        const [u,h,v]=around(90+2*i,.8,5.4),r=.45+.7*roll(100+i)
        twigs(u,h+.02,v,r,r,r,0,roll(104+i)*6.28,climate===1?0x9a9083:0x705840,.65+.6*roll(108+i))
      }
      if(sods&&away<FLOOR+6)for(let i=0;i<2;i++){
        const [u,h,v]=around(112+2*i,1,5.2),r=.18+.3*roll(116+i)
        sods(u,h-.03,v,r*1.5,r*.55,r*1.2,0,roll(118+i)*6.28,roll(120+i)>.45?[0x4b5c27,0x5b4128][i]:0x6c6a5e,.7+.5*roll(122+i))
      }
      if(logs&&roll(6)>.72){
        const [u,h,v]=around(80,1.6,4.6),r=.16+.16*roll(82)
        if(roll(83)>.3)logs(u,h+r*.55,v,r,r,1.5+2.4*roll(84),-Math.atan2(ground(u,v+1)-h,1)*.5,roll(85)*6.28,climate===1?0xb7b2a8:0x8a7256,.7+.5*roll(86))
        else logs(u,h+.12,v,r*1.5,r*1.5,.55,Math.PI/2,0,0x8f7757,.9)
      }
    }
  }
  function aim({x,z}){
    if(place)focus.value.setFromMatrixPosition(place(x,z))
    else focus.value.set(x,ground(x,z),z)
  }
  function refresh(center){
    aim(center)
    if(Math.hypot(center.x-cx,center.z-cz)<REFRESH)return
    cx=center.x;cz=center.z
    for(const group of groups)group.count=0
    scatter(cx,cz,2.4,124,seed+21,(x,z,a,b)=>{
      if(bare(x,z))return
      const l=level(x,z)
      if(l<-.32||place&&l<.2)return
      const y=ground(x,z),bank=l<2.1&&!terrain.dry
      const steep=Math.hypot(ground(x+2,z)-y,ground(x,z+2)-y)>.95
      const patch=field(x*.063,z*.063,seed)
      const burnt=cones.some(f=>Math.hypot(x-f.x,z-f.z)<f.radius)
      if((bank||steep)&&a>(vivid&&steep?.8:.59)&&field(x*.041,z*.041,seed+7)>.37){
        const r=(.18+.86*b*b)*(steep?1.65:1)
        rock(x,y-r*.25,z,r,r*(.5+a*.48),r*1.35,b*.5,a*6.28,burnt?0x4b433f:climate===1?0xafaead:vivid&&climate===2?0xb07a4e:climate===3?0x6f7560:0x938676,.58+.64*b)
      }
      if(shards&&!steep&&l>.1&&(bank?a>.9:a>.985)){
        const r=.5+1.5*b*b
        shards(x,y-.05,z,r,r*(.7+a*.6),r,0,b*6.28,0xffffff,.95)
      }
      if(cacti&&!burnt&&!steep&&l>1.2&&a>.967){
        const r=1.1+2.1*b
        cacti(x,y-.05,z,r,r*(.85+.3*a),r,0,b*6.28,0x6f8a4a,.8+.4*b)
        return
      }
      if(ferns&&!burnt&&l>.5&&!steep&&patch+a*.55>.62){
        const r=.55+.75*b
        ferns(x,y-.05,z,r,r,r,0,a*6.28,0x6d9a38,.62+.6*b)
        // Banana thickets stand in the same hollows.
        if(patch>.58&&b>.55)for(let j=0;j<3;j++){
          const q=1.5+1.1*(b+j*.37)%1
          ferns(x+1.3*Math.cos(j*2.1+a*6),y-.1,z+1.3*Math.sin(j*2.1+a*6),q,q*1.75,q,0,a*6.28+j,0x4f8a2c,.7+.4*b)
        }
      }
      if(l<.08||steep||burnt||patch+a*.28<(bank?.42:climate===2?1.15:climate===3?.66:.94))return
      const r=(bank?.8:.48)+.72*b
      for(let j=0;j<5;j++){
        const angle=j*2.4+a*6.28,d=r*.6*(1-j/5)
        shrub(x+d*Math.cos(angle),y+r*(.24+j*.075),z+d*Math.sin(angle),
          r*.83,r*.71,r*.82,b,angle,climate===1?0x607067:climate===3?0x466c2a:bank?0x526132:0x777335,.65+.16*j)
      }
    })
    if(trees.length)forestFloor()
    scatter(cx,cz,.73,GRASS,seed+39,(x,z,a,b)=>{
      if(bare(x,z))return
      const l=level(x,z),y=ground(x,z)
      if(l<(place?.15:-.07)||field(x*.19,z*.19,seed)<.29)return
      if(vivid&&(climate===1&&a<.55||cones.some(f=>Math.hypot(x-f.x,z-f.z)<f.radius)))return
      const reeds=l<1.6&&!terrain.dry
      if(blooms&&!reeds&&a>.9&&field(x*.09,z*.09,seed+53)>.52){
        blooms(x,y-.02,z,1.5,.34+.24*b,1.5,0,b*6.28,
          climate===3?[0xff4f7c,0xffa51f,0xe8f0ff][Math.floor(b*3)]:[0xffe06a,0xf3f0ff,0xc59cff,0xff8f78][Math.floor(field(x*.03,z*.03,seed+9)*4)],1)
        return
      }
      if(!reeds&&climate===2&&a<.87)return
      grass(x,y-.025,z,1.25,(reeds?.45:.1)+a*(reeds?.78:.26),1,0,b*6.28,
        climate===1?0xb9baa0:climate===3?0x6f8f3a:reeds?0x7d803b:0x968a45,.65+.65*b)
    })
    for(const mesh of groups){
      mesh.instanceMatrix.needsUpdate=true
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
      mesh.computeBoundingSphere()
    }
  }
  return Object.assign(refresh,{groups,swell,follow:aim,woods(list){trees=list;cx=Infinity},replant(){cx=Infinity}})
}

// Bent tapering strands. Each row is [x, y, z, radius].
function strands(list,sides=4){
  const xyz=[],rgb=[],index=[]
  for(const path of list)path.forEach(([x,y,z,r],i)=>{
    const last=path[Math.max(0,i-1)],next=path[Math.min(path.length-1,i+1)]
    const a=Math.atan2(next[2]-last[2],next[0]-last[0]),start=xyz.length/3
    for(let j=0;j<sides;j++){
      const t=j*2*Math.PI/sides,tone=.72+.42*Math.sin(t)
      xyz.push(x-Math.sin(a)*Math.cos(t)*r,y+Math.sin(t)*r,z+Math.cos(a)*Math.cos(t)*r)
      rgb.push(tone,tone,tone)
      if(i){
        const k=start+j,l=start+(j+1)%sides
        index.push(k-sides,l-sides,k,l-sides,l,k)
      }
    }
  })
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}
function rootSpread(){
  const list=[]
  for(let i=0;i<9;i++){
    const path=[],a=i*.698+.2*Math.sin(i*7),length=1.5+.9*Math.abs(Math.sin(i*3.1))
    for(let j=0;j<=6;j++){
      const t=j/6,d=.18+length*t,b=a+.32*Math.sin(t*5+i*2)
      path.push([d*Math.cos(b),.17*(1-t)**2+.05*Math.abs(Math.sin(t*9+i))-.05*t,d*Math.sin(b),.115*(1-t)+.014])
    }
    list.push(path)
    if(i%2){
      const [x,y,z]=path[3]
      list.push([[x,y,z,.05],[x+.3*Math.cos(a+.9),.03,z+.3*Math.sin(a+.9),.032],[x+.68*Math.cos(a+.7),-.02,z+.68*Math.sin(a+.7),.008]])
    }
  }
  return strands(list,5)
}
function brushwood(){
  const list=[]
  for(let i=0;i<5;i++){
    const a=.55*Math.sin(i*2.7),x=.3*Math.cos(i*4),z=.42*Math.sin(i*2.1),c=Math.cos(a),s=Math.sin(a),h=.03+.025*i
    list.push([[x-c*.62,h,z-s*.62,.035],[x-c*.1,h+.05,z-s*.1+.05,.028],[x+c*.4,h+.02,z+s*.4,.018],[x+c*.78,h+.07,z+s*.78,.005]])
    list.push([[x+c*.1,h+.03,z+s*.1,.016],[x+c*.34-s*.2,h+.1,z+s*.34+c*.2,.011],[x+c*.5-s*.38,h+.08,z+s*.5+c*.38,.004]])
    list.push([[x-c*.3,h+.03,z-s*.3,.015],[x-c*.12+s*.25,h+.07,z-s*.12-c*.25,.004]])
  }
  return strands(list)
}
function mosses(){
  const geometry=new T.IcosahedronGeometry(1,1),p=geometry.attributes.position,rgb=[]
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),k=.82+.2*Math.sin(x*5+z*3)+.1*Math.sin(y*9)
    p.setXYZ(i,x*k,y*k,z*k)
    const tone=.66+.4*y+.14*Math.sin(x*11+z*7)
    rgb.push(tone,tone,tone)
  }
  geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geometry.computeVertexNormals()
  return geometry
}

function litter(){
  return new T.CircleGeometry(1,18).rotateX(-Math.PI/2)
}
function litterPaint(climate){
  // Bare earth, needles and single leaves in browns, drawn once.
  const n=256,data=new Uint8Array(n*n*4),paint=new Float32Array(n*n*3)
  for(let i=0;i<n*n;i++){
    const x=i%n,y=Math.floor(i/n),soil=.55+.5*field(x*.09,y*.09,11)+.28*field(x*.31,y*.31,12)+.2*(hash(x,y,13)-.5)
    paint.set([soil,soil*.94,soil*.86],3*i)
  }
  for(let k=0;k<3400;k++){
    const x=hash(k,1,17)*n,y=hash(k,2,17)*n,a=hash(k,3,17)*6.28,needle=hash(k,4,17)>.55,length=needle?5:2.6,width=needle?.5:1.6
    const tone=.7+.95*hash(k,5,17),red=needle?1:1+.45*hash(k,6,17)
    for(let v=-5;v<=5;v++)for(let u=-5;u<=5;u++){
      const p=u*Math.cos(a)+v*Math.sin(a),q=v*Math.cos(a)-u*Math.sin(a)
      if((p/length)**2+(q/width)**2>1)continue
      const i=((Math.floor(y+v)+n)%n)*n+(Math.floor(x+u)+n)%n,light=tone*(1-.25*Math.abs(q)/width)
      paint.set([light*red,light*.9,light*.6],3*i)
    }
  }
  const scale=64/n
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const x=(i+.5)/n*2-1,y=(j+.5)/n*2-1,d=Math.hypot(x,y)
    const u=i*scale,v=j*scale,k=3*(j*n+i),mottled=.72*field(u*.35,v*.35,7)+.28*hash(i,j,5),edge=1-T.MathUtils.smoothstep(d+.45*(field(u*.16,v*.16,3)-.5),.35,.95)
    data.set([...[0,1,2].map(c=>Math.min(255,118*paint[k+c])),255*edge*(.35+.65*T.MathUtils.smoothstep(mottled,.25,.6))*(climate===1?.42:.86)],4*(j*n+i))
  }
  const map=new T.DataTexture(data,n,n)
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.anisotropy=4
  map.colorSpace=T.SRGBColorSpace
  map.generateMipmaps=true
  map.needsUpdate=true
  const finish=new T.MeshStandardMaterial({map,transparent:true,depthWrite:false,roughness:1,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-6})
  finish.customProgramCacheKey=()=>'forest-litter'
  finish.onBeforeCompile=shader=>{
    shader.uniforms.groundSeason=seasonUniforms.groundSeason
    shader.fragmentShader='uniform vec4 groundSeason;\n'+shader.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\ndiffuseColor.a*=1.-.86*groundSeason.x;')
  }
  return finish
}
// A fallen trunk along Z with pale cut ends.
function log(){
  const g=new T.CylinderGeometry(.86,1,1,9,3).rotateX(Math.PI/2),p=g.attributes.position,rgb=[]
  for(let i=0;i<p.count;i++){
    const end=Math.abs(g.attributes.normal.getZ(i))>.7,t=end?1.35:.5+.3*Math.sin(i*5)
    rgb.push(t,t*.95,t*.86)
    if(!end)p.setXY(i,p.getX(i)*(1+.09*Math.sin(i*3)),p.getY(i)*(1+.09*Math.cos(i*4)))
  }
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  return g
}
