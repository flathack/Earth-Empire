import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {finish} from './house.js'
import {epochStyle} from './epoch-style.js'

const templates=new Map(),liveries=new Map()
const iron=new T.MeshStandardMaterial({roughness:.55,metalness:.48,vertexColors:true})
const palettes=[
  [0xc6a37b,0x855634,0xb85d39,0x554536],
  [0xd5c4a4,0x71492f,0x52616b,0x473b30],
  [0xb16346,0x613d2c,0x586165,0x43505b],
  [0xb6b8b2,0x62625d,0x6d8088,0x515f66],
]
const {sin,cos,PI}=Math

function workshop(style){
  const [masonry,oak,roof,spur]=palettes[style]
  const stone=0x9d9080,rope=0xc8995a,wrought=0x494647,heartwood=0xb9834d
  const materials={clay:finish('clay'),wood:finish('wood'),iron,cloth:finish('wood')}
  const batches=new Map(),root=new T.Group()
  let phase=0,seed=485
  function place(g,x,y,z,tint,material){
    const c=new T.Color(tint).multiplyScalar(.86+.26*((seed=seed*16807%2147483647)/2147483647))
    const {position:p,normal:n}=g.attributes,colors=new Float32Array(p.count*3)
    for(let i=0;i<p.count;i++){
      const light=(.58+.42*T.MathUtils.smoothstep(y+p.getY(i),0,1.15))*(.84+.16*n.getY(i))
      colors.set([c.r*light,c.g*light,c.b*light],i*3)
    }
    g.setAttribute('color',new T.BufferAttribute(colors,3))
    g.translate(x,y,z)
    const key=phase+':'+material
    if(!batches.has(key))batches.set(key,[])
    batches.get(key).push(g.index?g.toNonIndexed():g)
  }
  function box(x,y,z,w,h,d,tint,kind='wood',slope=0){
    const g=new T.BoxGeometry(w,h,d)
    // Keep wood grain parallel to the long axis, even on rafters and planking.
    const {position:p,uv,normal:n}=g.attributes
    for(let i=0;i<p.count;i++){
      const a=p.getX(i),b=p.getY(i),c=p.getZ(i)
      const u=Math.abs(n.getX(i))>.7?c:a,v=Math.abs(n.getY(i))>.7?c:b
      const horizontal=kind==='wood'&&(Math.abs(n.getY(i))>.7?w>d:Math.max(w,d)>h)
      uv.setXY(i,horizontal?v:u,horizontal?u:v)
    }
    place(g.rotateZ(slope),x,y,z,tint,kind)
  }
  function shaft(a,b,r,tint,kind='wood',segments=10){
    const v=new T.Vector3().fromArray(b).sub(new T.Vector3().fromArray(a))
    const g=new T.CylinderGeometry(r,r,v.length(),segments)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.normalize()))
    place(g,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,tint,kind)
  }
  // The dressed plinth and loading apron follow the two-metre site circle.
  box(-.25,.085,-.25,2.1,.39,2.09,0x655643,'clay')
  for(let i=0;i<5;i++){
    box(-1.09+.42*i,.32,-.25,.412,.08,2.09,stone,'clay')
    box(-1.09+.42*i,.104,.985,.412,.3,.38,stone,'clay')
    box(-1.09+.42*i,.04,1.31,.412,.18,.27,stone,'clay')
  }
  box(1.165,.12,.09,.56,.45,.69,stone,'clay')

  phase=1
  // Open cart bay with through-tenoned bents, knee braces and a rear workbench.
  const sides=[-1,1]
  box(-.25,1.38,-1.13,1.83,2.04,.135,masonry,'clay')
  for(const s of sides){
    const x=-.25+s*.9
    box(x,.88,-.25,.12,1.04,1.75,masonry,'clay')
    for(const z of [-1.12,-.25,.62]){
      box(x,1.49,z,.146,2.26,.146,oak)
      box(x,2.28,z,.18,.08,.18,wrought,'iron')
      box(x,.51,z,.188,.29,.188,stone,'clay')
    }
    for(const y of [1.4,2.39,2.63])box(x,y,-.25,.17,.134,2.03,oak)
    for(let i=0;i<9;i++)box(x,1.9,-1.03+i*.195,.046,.88,.041,spur)
    for(const z of [-1.12,.62]){
      box(x-s*.177,2.305,z,.625,.098,.109,oak,-s*PI/4)
      for(const y of [2.28,2.59])
        shaft([x,y,z-.11],[x,y,z+.11],.025,wrought,'iron')
    }
    box(-.25,2.57,s*.87-.25,2.17,.145,.143,oak)
    box(-.25+s*.64,.637,-.77,.122,.56,.13,oak)
  }
  box(-.25,.94,-.77,1.55,.09,.45,heartwood)
  for(let i=0;i<5;i++)shaft([-.89,1.04+i*.159,-.84],[.2,1.04+i*.159,-.84],.081,heartwood)
  // Two rimmed cart wheels propped against the front post.
  for(const [x,y,z,r] of [[-.996,.747,.794,.44],[-.65,.605,.976,.33]]){
    place(new T.TorusGeometry(r,.046,6,24),x,y,z,heartwood,'wood')
    place(new T.TorusGeometry(r+.04,.018,5,24),x,y,z,wrought,'iron')
    for(let i=0;i<5;i++){
      const dx=r*cos(i*PI/5),dy=r*sin(i*PI/5)
      shaft([x-dx,y-dy,z],[x+dx,y+dy,z],.024,oak)
    }
    shaft([x,y,z-.08],[x,y,z+.092],.09,heartwood)
    shaft([x,y,z+.092],[x,y,z+.111],.053,wrought,'iron')
  }
  // Braced jib with twin cheeks, a pulley and a sling carrying a squared spar.
  const head=[.33,2.53,1.33],mast=[1.17,2.53,.1]
  shaft([1.17,.345,.1],[1.17,2.88,.1],.13,oak,'wood',12)
  for(const y of [.5,1.2,2.3,2.74])shaft([1.17,y,.1],[1.17,y+.067,.1],.141,wrought,'iron',12)
  shaft([1.17,1.26,.1],[.55,2.53,1.01],.085,oak)
  for(const s of sides){
    const offset=([x,y,z])=>[x+s*.065,y,z+s*.045]
    shaft(offset(mast),offset(head),.057,oak)
    shaft([.33,1.405,1.33],[.33+s*.456,.94,1.33],.016,rope)
    const x=.33+s*.456
    box(x,.843,1.33,.056,.217,.223,wrought,'iron')
  }
  shaft([.263,2.53,1.285],[.397,2.53,1.375],.14,wrought,'iron',16)
  shaft([.33,2.5,1.33],[.33,1.4,1.33],.024,rope)
  shaft([.33,2.65,1.33],[1.17,2.83,.1],.016,rope)
  box(.33,.845,1.33,1.38,.2,.202,heartwood)
  box(-1.15,1.84,.709,.325,.8,.029,0xffffff,'cloth')
  box(-1.15,1.56,.731,.323,.037,.023,0xd3ae67,'iron')

  phase=2
  // Lap courses on both pitches, closed by a row of individual ridge caps.
  const rise=[.68,.9,.57,.48][style],run=1.1,slope=Math.atan2(rise,run)
  const ridge=2.7+rise
  for(const s of sides){
    for(let row=0;row<7;row++){
      const t=(row+.5)/7
      const count=style<2?9+row%2:3
      for(let j=0;j<count;j++){
        box(-.25+s*t*run,ridge-t*rise,.805-(j+.5)*2.1/count,
          Math.hypot(run,rise)/7+.022,.083,2.1/count-.006,roof,'clay',-s*(slope-.115))
      }
    }
    for(const z of [-1.285,.79]){
      box(-.25+s*.53,ridge-rise*.5-.096,z,Math.hypot(run,rise),.125,.09,oak,'wood',-s*slope)
    }
    for(let j=0;j<5;j++){
      const h=rise*(1-(j+.75)/5)
      for(const z of [-1.12,.62])box(-.25+s*(j+.5)*.181,2.65+h/2,z,.177,h+.06,.061,heartwood)
    }
  }
  for(let i=0;i<9;i++)shaft([-.25,ridge,-1.31+i*.238],[-.25,ridge,-1.076+i*.238],.093,roof,'clay')
  if(style===1){
    shaft([-.25,2.68,.81],[-.25,ridge+.235,.81],.064,oak)
    shaft([-.25,3.72,.81],[-.25,3.845,.81],.09,0xb68b42,'iron')
  }else if(style===2){
    box(.38,3.21,-.78,.335,1.04,.335,masonry,'clay')
    for(const y of [3.18,3.52,3.7])box(.38,y,-.78,.391,.064,.391,wrought,'iron')
    box(.38,3.742,-.78,.243,.027,.243,0x28251e,'clay')
  }else if(style===3){
    for(const s of sides)for(const z of [-.9,-.26,.38])
      box(-.25+s*.54,3.03,z,.795,.035,.61,0x294965,'iron',-s*slope)
  }
  for(const [key,parts] of batches){
    const [stage,kind]=key.split(':')
    const mesh=new T.Mesh(mergeGeometries(parts),materials[kind])
    mesh.name=kind
    mesh.userData.phase=Number(stage)
    mesh.castShadow=mesh.receiveShadow=true
    root.add(mesh)
  }
  return root
}

export function siegeWorkshopModel(team,epoch=4){
  const style=epochStyle(epoch)
  if(!templates.has(style))templates.set(style,workshop(style))
  if(!liveries.has(team)){
    const cloth=finish('wood').clone()
    cloth.color.set(team)
    liveries.set(team,cloth)
  }
  const building=templates.get(style).clone()
  building.getObjectByName('cloth').material=liveries.get(team)
  return building
}
