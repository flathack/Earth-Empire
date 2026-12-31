import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {finish} from './house.js'

// A fitting-out shed with an open launch bay, a rail slip and a lattice jib.
// The deck and its telescoping last child follow the dockPose shore convention.
const templates=new Map(),paint=new Map(),surfaces=new Map()
const iron=0x465159,rail=0x939998,tar=0x272d2e,ochre=0xd59138,brick=0xb27659
const vector=p=>new T.Vector3(...p)
const up=new T.Vector3(0,1,0)

// The mortar joints, seams and the zinc ridges use the same height field
// for their baked shading and tangent-space relief, including the wrap.
function skin(name){
  if(surfaces.has(name))return surfaces.get(name)
  const n=256,heights=new Float32Array(n*n),pixels=new Uint8Array(4*n*n),normals=new Uint8Array(4*n*n)
  const masonry=name==='brick'
  let seed=725
  const grain=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  for(let i=0;i<heights.length;i++){
    const u=i%n,v=Math.floor(i/n)
    const course=v>>4,tile=(u+16*(course%2))%256
    const joint=(tile%32<2||v%16<2)
    const ripple=Math.cos(u*Math.PI/8)
    const variation=Math.sin(course*787+(tile>>5)*17)
    const h=masonry?(joint?0:1):.75*ripple+(u%128<2?.4:0)
    heights[i]=h+.16*grain()
    const shade=masonry?(joint?142:206+23*variation):200+22*ripple+11*Math.sin(u*.22)
    const k=shade+28*grain()
    pixels.set([k,k,k,255],4*i)
  }
  for(let i=0;i<heights.length;i++){
    const dx=heights[i%n?i-1:i+n-1]-heights[i]
    const dy=heights[(i+n)%heights.length]-heights[i]
    const f=127/Math.hypot(dx,dy,1)
    normals.set([128+f*dx,128+f*dy,128+f,255],4*i)
  }
  function map(bytes){
    const t=new T.DataTexture(bytes,n,n)
    t.wrapS=t.wrapT=T.RepeatWrapping
    t.generateMipmaps=true
    t.magFilter=T.LinearFilter
    t.minFilter=T.LinearMipmapLinearFilter
    t.anisotropy=4
    t.needsUpdate=true
    return t
  }
  const material=new T.MeshStandardMaterial({map:map(pixels),normalMap:map(normals),
    vertexColors:true,metalness:masonry?0:.38,roughness:masonry?.9:.61})
  surfaces.set(name,material)
  return material
}

const steel=new T.MeshStandardMaterial({vertexColors:true,roughness:.62,metalness:.43})
const glass=new T.MeshStandardMaterial({vertexColors:true,roughness:.23,metalness:.22})
const teamBase=new T.MeshStandardMaterial({vertexColors:true,roughness:.7})
function batch(){
  const parts=new Map()
  function add(shape,tint,material=steel){
    const g=shape.index?shape.toNonIndexed():shape
    const c=new T.Color(tint),data=new Float32Array(g.attributes.position.count*3)
    for(let i=0;i<data.length;i+=3)c.toArray(data,i)
    g.setAttribute('color',new T.BufferAttribute(data,3))
    if(!parts.has(material))parts.set(material,[])
    parts.get(material).push(g)
  }
  function box(x,y,z,w,h,d,color,material,angle=0){
    add(new T.BoxGeometry(w,h,d).rotateZ(angle).translate(x,y,z),color,material)
  }
  function beam(a,b,r,color){
    const dir=vector(b).sub(vector(a)),mid=vector(a).lerp(vector(b),.5)
    const shape=new T.CylinderGeometry(r,r,dir.length(),6)
    shape.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,dir.normalize()))
    add(shape.translate(...mid.toArray()),color)
  }
  function build(name){
    const group=new T.Group()
    group.name=name
    for(const [material,pieces] of parts){
      const mesh=new T.Mesh(mergeGeometries(pieces),material)
      if(material===teamBase)mesh.name='yard-livery'
      mesh.castShadow=mesh.receiveShadow=true
      group.add(mesh)
    }
    return group
  }
  return {add,box,beam,build}
}

function slipway(ocean){
  const base=batch(),ramp=batch(),concrete=finish('clay')
  base.box(0,-.055,.46,2.85,.45,2.42,0xaaa18f,concrete)
  for(const s of [-1,1]){
    for(const z of [-.54,.08,.72,1.43])base.box(1.34*s,-.22,z,.17,.94,.13,iron)
    ramp.box((ocean?1.31:1.02)*s,-.09,-.55,ocean?.24:.65,.52,1.1,0x968e7e,concrete)
    const bollard=ocean?s*1.31:s>0?1.235:-1.16
    for(const z of [-.18,-.95]){
      ramp.box(bollard,-.36,z,.16,1.14,.14,iron)
      ramp.box(bollard,.21,z,.21,.08,.18,tar)
      ramp.beam([bollard,.23,z],[bollard,.38,z],.05,tar)
      ramp.beam([bollard,.35,z],[bollard,.39,z],.078,rail)
    }
    // Rail heads descend beneath the waterline between the guide walls.
    const track=ocean?.62:.36
    base.box(s*track,.19,-.17,.055,.046,1.16,rail)
    ramp.beam([s*track,.19,0],[s*track,-.62,-1.1],.035,rail)
    ramp.beam([s*(track+.08),.155,0],[s*(track+.08),-.66,-1.1],.058,iron)
    for(let i=0;i<6;i++)ramp.box(s*.72,.183,-.09-.18*i,.075,.025,.165,i%2?tar:ochre)
  }
  for(let i=0;i<9;i++){
    const t=i/8
    const half=ocean?.72:.42
    ramp.beam([-half,.15-.81*t,-1.1*t],[half,.15-.81*t,-1.1*t],.032,iron)
  }
  const deck=base.build('yard-quay'),slip=ramp.build('yard-slipway')
  slip.position.z=-.75
  deck.add(slip)
  return deck
}

function shed(h,modern){
  const {box,beam,add}=h,wall=skin('brick'),roof=skin('zinc')
  const red=modern?0x937765:brick
  box(0,1.33,1.45,2.06,2.34,.15,red,wall)
  box(0,1.25,1.535,1.12,2.16,.035,0x36484a)
  for(let i=0;i<17;i++)box(0,.26+.123*i,1.563,1.1,.022,.025,iron)
  // The landward shutter starts at quay level (0.17 m).
  for(const s of [-1,1])box(s*.586,1.25,1.56,.058,2.16,.09,rail)
  box(0,2.395,1.57,1.26,.13,.14,iron)
  box(0,.255,1.58,1.1,.058,.02,ochre)
  box(0,2.51,.77,2.13,.14,1.57,iron)
  for(const s of [-1,1]){
    const x=s*.975
    box(x,.81,.77,.13,1.28,1.44,red,wall)
    box(x,1.93,.77,.1,1.09,1.44,0x527581,glass)
    for(let j=0;j<=6;j++)box(x+s*.07,1.93,.05+j*.24,.036,1.05,.03,iron)
    for(const y of [1.415,1.91,2.43])box(x+s*.07,y,.77,.04,.046,1.48,rail)
    for(const z of [.05,.77,1.49]){
      box(x,1.33,z,.18,2.37,.09,iron)
      box(x,.28,z,.22,.21,.15,rail)
    }
    // A blacked-out recess behind the two retracted sliding doors.
    box(s*.81,1.3,.04,.32,2.26,.1,iron)
    box(s*.81,1.88,-.018,.31,.23,.023,0xffffff,teamBase)
    box(s*.91,2.29,1.56,.31,.22,.03,0xffffff,teamBase)
    beam([0,3.03,-.026],[s*1.1,2.51,-.026],.045,rail)
    beam([0,2.51,-.026],[s*.56,2.76,-.026],.024,iron)
    // Corrugation follows the fall of the roof from the clerestory.
    const slope=new T.BoxGeometry(1.26,.072,1.73)
    const uv=slope.attributes.uv
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getY(i)*1.5,uv.getX(i))
    add(slope.rotateZ(-s*.434).translate(.555*s,2.768,.775),modern?0x71868b:0x708184,roof)
    box(s*1.13,2.507,.78,.062,.07,1.8,rail)
    for(let j=0;j<3;j++){
      const pane=new T.BoxGeometry(.61,.021,.34).rotateZ(-s*.434)
      add(pane.translate(.64*s,2.796,.28+j*.485),0x6a919e,glass)
      for(const dz of [-.175,0,.175])
        box(.64*s,2.811,.28+j*.485+dz,.66,.028,.017,iron,steel,-s*.434)
    }
    box(.155*s,3.039,.8,.034,.18,1.41,0x8cadb3,glass)
    for(let i=0;i<7;i++)box(.18*s,3.04,.1+i*.23,.03,.19,.025,iron)
  }
  box(0,1.31,.69,1.6,2.28,.06,0x171e1d)
  box(0,3.16,.8,.48,.068,1.53,0x424e50)
  for(const z of [.01,1.54]){
    box(0,2.72,z,1.08,.32,.035,0x43575a,glass)
    box(0,2.79,z-.025,.046,.52,.034,iron)
  }
  const x=-1.195,z=1.16
  add(new T.CylinderGeometry(.104,.185,3.65,16).translate(x,1.99,z),red,wall)
  for(const y of [.5,1.3,1.93,2.4,2.86,3.35,3.785])
    add(new T.CylinderGeometry(.206-y*.022,.206-y*.022,.052,16).translate(x,y,z),iron)
  add(new T.CylinderGeometry(.083,.083,.012,16).translate(x,3.819,z),0x171918)
}

function crane({box,beam,add},modern){
  const enamel=modern?0xecad4b:0xc67836
  const x=1.056,z=-.414
  box(x,.34,z,.65,.38,.61,iron)
  for(const s of [-1,1]){
    for(const d of [-1,1])beam([x+s*.246,.49,z+d*.226],[x+s*.115,1.81,z+d*.11],.054,enamel)
    for(let i=0;i<4;i++){
      const side=i%2?1:-1
      beam([x+side*(.23-.031*i),.52+i*.31,z+.19*s],[x-side*(.199-.031*i),.83+i*.31,z+.19*s],.021,iron)
    }
  }
  add(new T.CylinderGeometry(.31,.31,.16,18).translate(x,1.83,z),tar)
  box(x,2,z,.66,.21,.65,enamel)
  // Deck-operated hoist. The drum pays out over the head of the jib.
  function spool(radius,length,offset,tint){
    add(new T.CylinderGeometry(radius,radius,length,12).rotateX(Math.PI/2)
      .translate(x+.045,2.285,z+offset),tint)
  }
  spool(.126,.31,0,tar)
  for(const s of [-1,1]){
    spool(.166,.024,s*.16,enamel)
    box(x+.045,2.21,z+s*.195,.12,.27,.04,iron)
  }
  spool(.061,.48,0,rail)
  // Controls face the walkway, clear of the bollards and central rails.
  box(x,1.3,-.635,.39,.09,.16,iron)
  box(x,1.3,-.744,.26,.38,.102,enamel)
  box(x,1.3,-.8,.22,.33,.018,tar)
  if(modern){
    for(const s of [-1,1]){
      const y=1.30+s*.076
      beam([x,y,-.805],[x,y,-.844],.045,s>0?0xc33823:0x58ab75)
    }
  }else{
    beam([x,1.23,-.807],[x,1.38,-.91],.023,rail)
    box(x,1.38,-.91,.158,.044,.045,iron)
  }
  // Twin lattice chords, diagonal webs and two stays retain the head sheave.
  function point(t,side,top=0){
    return [(x-.21)*(1-t),2.02+1.53*t+top*(.29-.14*t),z-(1.47+z)*t+side*(.15-.075*t)]
  }
  for(const s of [-1,1]){
    for(const k of [0,1])beam(point(0,s,k),point(1,s,k),.034,enamel)
    for(let i=0;i<8;i++){
      const k=i%2
      beam(point(i/8,s,k),point((i+1)/8,s,1-k),.021,enamel)
      if(s>0)beam(point(i/8,s),point(i/8,-s),.018,iron)
    }
    beam([x+.32,2,z+s*.124],[x+.278,2.886,z+s*.124],.034,enamel)
    beam([x+.278,2.886,z+s*.124],point(1,s,1),.012,tar)
  }
  const [a,b,c]=point(1,0)
  beam([x+.045,2.411,z],[a,b,c],.011,tar)
  beam([a,b,c-.112],[a,b,c+.112],.099,iron)
  for(const s of [-1,1])beam([a+s*.063,b,c],[a+s*.041,2.73,c],.012,tar)
  box(a,2.69,c,.192,.208,.124,enamel)
  add(new T.TorusGeometry(.086,.024,6,16,Math.PI*1.54).rotateZ(1.09).translate(a,2.517,c),iron)
  for(let i=0;i<3;i++){
    const u=-1.195+i*.21
    beam([u,.329,-.649],[u,.329,-.15],.099,i===1?rail:iron)
    beam([u,.329,-.654],[u,.329,-.65],.073,tar)
  }
}

function template(modern,ocean){
  const model=new T.Group(),hall=batch()
  shed(hall,modern)
  crane(hall,modern)
  model.add(slipway(ocean),hall.build('yard-works'))
  return model
}

export function navalYardModel(team,epoch,ocean=false){
  const modern=epoch>=12
  const key=Number(modern)+(ocean?2:0)
  if(!templates.has(key))templates.set(key,template(modern,ocean))
  const node=templates.get(key).clone()
  if(ocean)node.userData.oceanYard=true
  if(!paint.has(team)){
    const material=teamBase.clone()
    material.color.set(team)
    paint.set(team,material)
  }
  node.getObjectByName('yard-livery').material=paint.get(team)
  return node
}
