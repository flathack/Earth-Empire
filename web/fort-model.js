import {surfaceLayers} from './surface.js'
import * as T from 'three'
import {kindId} from './forts.js'
import {kernel} from './kernel.js'
import {finish} from './house.js'
import {epochStyle} from './epoch-style.js'

// Raise the battlements without stretching flags, trim or metre-based UVs.
const rise={wall:1.84,gate:2.84,tower:2.30}
const spring=1.20+rise.gate,opening=.94,outer=1.19
const stonework=new Map(),livery=new Map(),accents=new Map()
let limestone
const iron=new T.MeshStandardMaterial({vertexColors:true,roughness:.52,metalness:.48})
const epochs=[
  {name:'bronze',material:'stone',palette:[0xbba888,0xb19d83,0xc0ad95,0xb3a38b,0xc6b59b,0xa69174],dark:0x594e40,cap:0xc6b392},
  {name:'imperial',material:'stone',palette:[0xa8a695,0x9f9c8c,0xb2ae9c,0xa39f8d,0xb8b4a1,0x96917f],dark:0x4c4941,cap:0xb9b19f},
  {name:'industrial',material:'clay',palette:[0xa97252,0x9e6448,0xb47c5b,0xa46a4d,0xc08a67,0x945e44],dark:0x49342b,cap:0x8d5b43},
  {name:'modern',material:'clay',palette:[0x9ca6a6,0x8d9899,0xaab2b2,0x949f9f,0xb5bcba,0x828e90],dark:0x313b3e,cap:0x65747a},
]
export const fortEpoch=epochStyle
function material(style){
  return style.material==='clay'?finish('clay'):surface()
}
function surface(){
  if(limestone)return limestone
  limestone=new T.MeshStandardMaterial(surfaceLayers(kernel.limestone_tile()))
  return limestone
}

// One indexed mesh per finish. Texture coordinates are in metres, including
// the shaped voussoirs around the opening and the bevels on each course.
function batch(){
  const positions=[],colors=[],uv=[],indices=[]
  function face(points,color,shade=1){
    const base=positions.length/3
    const [a,b,c]=points.map(v=>new T.Vector3(...v))
    const n=b.sub(a).cross(c.sub(a)).normalize()
    const tint=new T.Color(color).multiplyScalar(shade)
    for(const [x,y,z] of points){
      const light=(.65+.35*T.MathUtils.smoothstep(y,0,.62))*(.91+.09*n.y)
      positions.push(x,y,z)
      colors.push(tint.r*light,tint.g*light,tint.b*light)
      uv.push(Math.abs(n.x)>.7?z:x,Math.abs(n.y)>.7?z:y)
    }
    indices.push(base,base+1,base+2,base,base+2,base+3)
  }
  function block(x,y,z,w,h,d,color,r=0){
    const ring=(height,inset)=>[[-1,1],[1,1],[1,-1],[-1,-1]].map(([u,v])=>
      [x+u*(w/2-inset),y+height,z+v*(d/2-inset)])
    const layers=r?[ring(0,r),ring(r,0),ring(h-r,0),ring(h,r)]:[ring(0,0),ring(h,0)]
    face(layers[0].slice().reverse(),color,.58)
    for(let i=1;i<layers.length;i++){
      const lo=layers[i-1],hi=layers[i]
      for(let j=0;j<4;j++){
        const k=(j+1)%4
        face([lo[j],lo[k],hi[k],hi[j]],color,r&&i===1?.63:1)
      }
    }
    face(layers.at(-1),color)
  }
  function mesh(material){
    const geo=new T.BufferGeometry()
    for(const [name,array,size] of [['position',positions,3],['color',colors,3],['uv',uv,2]])
      geo.setAttribute(name,new T.Float32BufferAttribute(array,size))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    const part=new T.Mesh(geo,material)
    part.castShadow=part.receiveShadow=true
    return part
  }
  return {block,face,mesh}
}

function masonry(kind,style){
  const {face,block,mesh}=batch()
  const {palette,dark,cap}=style
  let seed=381
  const variation=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const stone=()=>palette[Math.floor(variation()*palette.length)]
  // Recessed mortar bed behind the staggered blocks. The taper is confined
  // to the tower so adjacent wall sections remain joined at the coping.
  function courses(x,width,depth,rows,height,tower=false){
    // A continuous core on straight walls leaves the triangle budget for bevels.
    const pitch=height/rows
    if(!tower)block(x,0,0,width-.06,height,depth-.06,dark)
    for(let i=0;i<rows;i++){
      const y=i*pitch,taper=tower?.165*i/(rows-1):0,w=width-taper,d=depth-taper
      if(tower)block(x,y,0,w-.06,pitch,d-.06,dark)
      const count=w<1||!i?1:2+i%2
      let left=-w/2
      for(let k=0;k<count;k++){
        const right=k===count-1?w/2:w*((k+1)/count-.5)+(variation()-.5)*.23
        block(x+(left+right)/2,y+.003,0,right-left-.008,pitch-.006,d+.018*variation(),stone(),.013)
        left=right
      }
      if(tower)for(const side of [-1,1]){
        const count=2+i%2
        for(let j=0;j<count;j++){
          const slit=y>=3.55&&y<4.64&&j===1
          const size=(d-.08)/count
          block(x+side*(w/2+.009),y+.003,(j-(count-1)/2)*size,.047,pitch-.006,size-.009,slit?dark:stone(),.012)
        }
      }
    }
  }
  function merlon(x,y,z,w,d){
    block(x,y,z,w,.29,d,stone(),.019)
    block(x,y+.29,z,w+.048,.065,d+.044,cap,.013)
  }
  if(kind==='wall'){
    courses(0,1.81,1.01,8,1.15+rise.wall)
    block(0,1.15+rise.wall,0,1.82,.095,1.11,cap,.018)
    for(const x of [-.47,.47])for(const s of [-1,1])merlon(x,1.245+rise.wall,s*.385,.44,.28)
  }else if(kind==='gate'){
    for(const s of [-1,1]){
      courses(s*1.17,.46,.92,14,spring+1.1)
      block(s*1.17,0,0,.55,.18,1.03,dark,.02)
      block(s*1.17,spring-.13,0,.54,.13,1.04,cap,.02)
    }
    // A genuine through arch, with a projecting centre stone.
    for(let j=0;j<13;j++){
      const a=j*Math.PI/13+.004,b=(j+1)*Math.PI/13-.004
      const depth=j===6?.54:.49
      const point=(angle,r,z)=>[Math.cos(angle)*r,spring+Math.sin(angle)*r,z]
      const rim=z=>[point(a,opening,z),point(a,outer,z),point(b,outer,z),point(b,opening,z)]
      const front=rim(depth),back=rim(-depth),c=j===6?0xdfc79c:stone()
      face(front,c)
      face(back.slice().reverse(),c)
      for(let k=0;k<4;k++){
        const next=(k+1)%4
        face([back[k],back[next],front[next],front[k]],c,.7)
      }
    }
    // Fill the haunches above the curve without blocking the passage.
    for(let j=0;j<12;j++){
      const x=opening*((j+.5)/6-1),h=spring+Math.sqrt(outer**2-x*x)
      block(x,h-.09,0,opening/6+.001,spring+1.30-h,.86,stone())
    }
    block(0,2.39+rise.gate,0,2.88,.14,1.08,cap,.018)
    for(const x of [-1.17,-.39,.39,1.17])merlon(x,2.53+rise.gate,0,.38,.84)
  }else{
    courses(0,1.92,1.92,14,2.76+rise.tower,true)
    block(0,0,0,2.04,.21,2.04,0x89765a,.027)
    for(const s of [-1,1]){
      for(const x of [-.67,0,.67]){
        block(x,2.49+rise.tower,s*.9,.2,.29,.26,stone(),.018)
        block(s*.9,2.49+rise.tower,x,.26,.29,.2,stone(),.018)
      }
      for(const x of [-.19,.19])block(x,1.58+rise.tower,s*.926,.23,.69,.12,cap,.015)
      block(0,1.61+rise.tower,s*.924,.155,.61,.039,0x1d1b18)
      for(const y of [1.5+rise.tower,2.25+rise.tower])block(0,y,s*.93,.7,.1,.16,stone(),.015)
    }
    block(0,2.74+rise.tower,0,2.15,.15,2.15,cap,.02)
    block(0,2.89+rise.tower,0,2.05,.08,2.05,dark)
    for(const s of [-1,1]){
      for(const x of [-.81,0,.81])merlon(x,2.97+rise.tower,s*.81,.38,.38)
      merlon(s*.81,2.97+rise.tower,0,.38,.38)
    }
  }
  return mesh(material(style))
}

function banner(kind,team){
  const {block,face,mesh}=batch()
  const gold=0xe6bc70,oak=0x654328
  if(kind==='tower'){
    block(0,2.96,0,.069,1.85,.069,oak)
    block(0,4.76,0,.11,.13,.11,gold)
    const cloth=(u,v)=>[u*.92,4.65-v*(.6-.13*u)-.12*u+.045*Math.sin(u*6),.105*Math.sin(u*8)*u]
    for(let i=0;i<12;i++){
      const a=i/12,b=(i+1)/12
      for(const [top,bottom,color] of [[0,.08,gold],[.08,.88,team],[.88,1,gold]])
        face([cloth(a,bottom),cloth(b,bottom),cloth(b,top),cloth(a,top)],color)
    }
  }
  for(const s of [-1,1]){
    const x=kind==='gate'?s*1.17:s*.95,z=kind==='gate'?s*.485:0
    const cloth=(u,v)=>kind==='gate'?[x+s*u,2.21-v,z+s*(.06+.024*Math.cos(u*26))]:
      [x+s*(.06+.024*Math.cos(u*26)),2.42-v,-s*u]
    for(let i=-5;i<5;i++){
      const a=i*.044,b=(i+1)*.044,end=u=>.94-.65*Math.abs(u)
      face([cloth(a,end(a)),cloth(b,end(b)),cloth(b,0),cloth(a,0)],Math.abs(i+.5)>4?gold:team)
    }
    block(x,kind==='gate'?2.21:2.42,z,kind==='gate'?.57:.16,.058,kind==='gate'?.16:.57,oak)
    face([cloth(0,.51),cloth(.117,.33),cloth(0,.15),cloth(-.117,.33)].map(([a,b,c])=>
      [a+(kind==='gate'?0:s*.018),b,c+(kind==='gate'?s*.018:0)]),gold)
  }
  const flag=mesh(finish('wood'))
  flag.geometry.translate(0,rise[kind],0)
  return flag
}

function epochAccents(kind,style){
  const index=epochs.indexOf(style)
  if(index===0)return null
  const key=kind+':'+index
  if(accents.has(key))return accents.get(key)
  const {block,mesh}=batch()
  if(index===1){
    const wood=0x5b412d
    if(kind==='wall'){
      for(const s of [-1,1])block(s*.55,1.25,-.44,.24,.14,.2,wood,.012)
    }else if(kind==='gate'){
      block(0,2.2,0,2.74,.11,1.0,wood,.015)
      for(const s of [-1,1])block(s*1.17,2.03,0,.53,.09,1.05,wood,.012)
    }else{
      block(0,2.82,0,2.15,.12,2.15,wood,.015)
    }
    const meshNode=mesh(finish('wood'))
    meshNode.geometry.translate(0,rise[kind],0)
    accents.set(key,meshNode)
    return meshNode
  }
  const metal=index===3?0x56676d:0x454b4c
  if(kind==='wall'){
    if(index===2){for(const y of [.45,.95])block(0,y,0,1.84,.1,1.075,metal,.012)}
    else for(const s of [-1,1])block(s*.88,1.34,0,.11,.26,1.06,metal,.015)
  }else if(kind==='gate'){
    if(index===2){
      for(const s of [-1,1])for(const y of [.55,1.15,2.0])block(s*1.17,y,0,.51,.1,1.02,metal,.012)
      block(0,2.39,0,2.93,.09,1.12,metal,.012)
    }else for(const s of [-1,1])block(s*1.36,2.3,0,.22,.58,.86,metal,.018)
  }else if(index===2){
    for(const y of [.45,1.15,1.9,2.58])block(0,y,0,1.96,.1,1.96,metal,.012)
  }else{
    block(0,3.3,0,.24,2.0,.24,metal)
    block(0,5.28,0,.72,.07,.72,metal,.02)
    block(0,5.36,0,.42,.09,.42,0xd06a45,.02)
  }
  const meshNode=mesh(iron)
  meshNode.geometry.translate(0,rise[kind],0)
  accents.set(key,meshNode)
  return meshNode
}

export function fortModel(kind,team,epoch=3){
  const style=epochs[fortEpoch(epoch)]
  const cacheKey=kind+':'+style.name
  if(!stonework.has(cacheKey))stonework.set(cacheKey,masonry(kind,style))
  const root=new T.Group()
  const wall=stonework.get(cacheKey).clone()
  wall.name='fort-masonry'
  root.add(wall)
  root.userData.barHeight=({wall:1.88,gate:3.18,tower:5.72})[kind]+rise[kind]
  const accent=epochAccents(kind,style)
  if(accent){
    const trim=accent.clone()
    trim.name='fort-accents'
    root.add(trim)
  }
  if(kind!=='wall'){
    const key=kind+':'+team
    if(!livery.has(key))livery.set(key,banner(kind,team))
    const trim=livery.get(key).clone()
    trim.name='fort-banner'
    root.add(trim)
  }
  return root
}

export function fortProgress(node,progress){
  const wall=node.children.find(child=>child.name==='fort-masonry')??node.children[0]
  wall.scale.y=Math.min(1,Math.max(.02,progress/.95))
  for(const name of ['fort-banner','fort-accents']){
    const trim=node.children.find(child=>child.name===name)
    if(trim)trim.visible=progress>=.95
  }
}

// Fit only the visible masonry to neighbouring centres. Never translate the
// entity, its selection ring or its collision footprint. Preview points use
// the same midpoint rule as finished wall sections.
export function fitWall(node,point,nearby,owner,preview=[]){
  let left=.905,right=.905,negative=Infinity,positive=Infinity
  const c=Math.cos(node.rotation.y),s=Math.sin(node.rotation.y)
  function join(other,kind){
    const dx=other.x-point.x,dz=other.z-point.z
    const along=c*dx-s*dz,d=Math.abs(along)
    const reach=kernel.wall_joint(kindId(kind),along,s*dx+c*dz)
    if(!reach)return
    if(along<0&&d<negative){negative=d;left=reach}
    if(along>0&&d<positive){positive=d;right=reach}
  }
  for(const other of nearby){
    if(other.owner!==owner||other.planned||!other.hp)continue
    if(other.type==='wall'||other.type==='gate'||other.type==='tower')join(other,other.type)
  }
  for(const other of preview)join(other,'wall')
  for(const mesh of node.children){
    if(mesh.name!=='fort-masonry'&&mesh.name!=='fort-accents'&&mesh.name!=='building-asset')continue
    mesh.scale.x=(left+right+.014)/1.81
    mesh.position.x=(right-left)/2
  }
}
