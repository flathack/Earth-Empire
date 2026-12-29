import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {finish} from './house.js'
import {hull} from './skiff.js'

const {sin,cos,PI}=Math
const bark=0x5d3925,oak=0x96623e,ash=0xbe925e,rope=0xc3a77a,linen=0xe7d8b0
const water=-.32,up=new T.Vector3(0,1,0)
const templates=new Map()
const v=(...p)=>new T.Vector3(...p)
const stripe=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.88})

// Batch by material, preserving the local fibres on every pile and board.
function workshop(){
  const parts=new Map()
  function add(g,tint,material=finish('wood')){
    const batch=parts.get(material)??[]
    const rgb=[],c=new T.Color(tint)
    for(let i=0;i<g.attributes.position.count;i++)rgb.push(c.r,c.g,c.b)
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    batch.push(g.index?g.toNonIndexed():g)
    parts.set(material,batch)
  }
  function spar(a,b,r,color=oak){
    const from=v(...a),dir=v(...b).sub(from)
    const g=new T.CylinderGeometry(.92*r,r,dir.length(),8)
    const uv=g.attributes.uv
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*6*r,uv.getY(i)*dir.length())
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,dir.normalize()))
    add(g.translate(...from.lerp(v(...b),.5).toArray()),color)
  }
  function line(a,b,c,r=.013,tint=rope){
    const path=new T.QuadraticBezierCurve3(v(...a),v(...b),v(...c))
    add(new T.TubeGeometry(path,8,r,5),tint)
  }
  function finishBatch(){
    const root=new T.Group()
    for(const [mat,pieces] of parts){
      const mesh=new T.Mesh(mergeGeometries(pieces),mat)
      mesh.castShadow=mesh.receiveShadow=true
      root.add(mesh)
    }
    return root
  }
  function creel(x,y,z,r){
    // Woven pots taper at the neck. Thin hoops hold the split reeds together.
    const profile=[[0,0],[.65,0],[1,.55],[.87,1.18],[.56,1.43],[.38,1.43],[.53,.81],[0,.6]]
    add(new T.LatheGeometry(profile.map(([w,h])=>new T.Vector2(w*r,h*r)),16)
      .translate(x,y,z),ash,finish('reed'))
    for(const [w,h] of [[.85,.32],[.98,.63],[.91,.96],[.51,1.42]])
      add(new T.TorusGeometry(w*r,.046*r,5,16).rotateX(PI/2).translate(x,y+h*r,z),bark)
  }
  return {add,spar,line,creel,finishBatch}
}

function pier(team){
  // Local -Z points out to the river. Keep the deck at a fixed height above
  // the current while the piles reach into the bed on either bank.
  const w=workshop(),extension=workshop()
  for(let i=0;i<21;i++){
    const z=1.28-.15*i,beam=i<14?2.75:i<17?1.38:2.33
    const g=new T.BoxGeometry(beam+.04*cos(i*11),.087,.142)
    g.attributes.uv.array.forEach((value,k,uv)=>{if(k%2===0)uv[k]=value*.17+i*.19})
    const boards=i<14?w:extension
    boards.add(g.rotateY(.0016*sin(i)).translate(0,.15+.004*sin(i*7),i<14?z:z+.75),
      [0x9a6b45,0xaa7d53,0x885738,0xaf8055,0x976441][i%5])
  }
  for(const s of [-1,1]){
    w.spar([s*.54,.044,-.75],[s*.54,.044,1.39],.085,bark)
    extension.spar([s*.54,.044,-1.10],[s*.54,.044,0],.085,bark)
    for(const [group,x,z] of [[w,1.24,1.21],[w,1.24,-.58],[extension,1.07,-.93]]){
      const top=.54+.06*cos(z*7+s)
      group.spar([s*x,-1.05,z],[s*x,top,z],.085,bark)
      group.spar([s*x,top,z],[s*x,top+.008,z],.074,ash)
      for(let j=0;j<3;j++)
        group.add(new T.TorusGeometry(.09,.014,5,12).rotateX(PI/2).translate(s*x,top-.084-j*.024,z),rope)
    }
    w.line([s*1.24,.47,1.21],[s*1.25,.25,.32],[s*1.24,.43,-.58])
    w.spar([-1.26,.036,.3+s*.91],[1.26,.036,.3+s*.91],.084,bark)
  }
  for(let i=0;i<2;i++)
    w.add(new T.BoxGeometry(1.05,.11,.21).translate(.38,.112-.094*i,1.47+.21*i),oak)
  const deck=w.finishBatch()
  const apron=extension.finishBatch()
  apron.position.z=-.75
  deck.add(apron)
  // Lift a timber shelter on the landward half. One bay stays open for
  // unloading and the shaded side is screened with vertical willow slats.
  const h=workshop()
  for(const side of [-1,1]){
    const z=.31+side*.74
    for(const x of [-1.02,.53]){
      h.spar([x,.18,z],[x,1.91,z],.068,bark)
      h.spar([x,1.46,z],[x,1.85,z-side*.42],.047,oak)
      h.spar([x,1.49,z],[x+(x<0?.42:-.42),1.88,z],.035,ash)
    }
    h.spar([-1.22,1.86,z],[.76,1.86,z],.066,bark)
    h.spar([-.25,1.84,z],[-.25,2.52,z],.05,bark)
    h.spar([-.25+side*.75,1.814,-.59],[-.25+side*.75,1.814,1.22],.057,oak)
    for(let j=0;j<4;j++){
      const dx=.18+.25*j
      const g=new T.BoxGeometry(.409,.128,1.95)
      g.rotateZ(-side*.65).translate(-.25+side*dx,2.55-dx*.81,.31)
      h.add(g,[0xcd9d56,0xbe934e,0xb38545,0xa4783a][j],finish('reed'))
    }
    for(let j=0;j<22;j++){
      const a=.31+(j-10.5)*.09
      h.spar([-.25+side*.88,1.831,a],[-.25+side*(1.09+.036*sin(j*9)),1.64+.025*cos(j),a],.047,j%3?0xb38546:0xc3995b)
    }
    h.spar([-.25+side,1.7,-.68],[-.25+side,1.7,1.29],.037,bark)
    for(const x of [-1.32,.82])
      h.spar([x,1.705,z+side*.225],[-.25,2.574,z+side*.225],.052,oak)
    h.add(new T.BoxGeometry(1.54,.135,.039).translate(-.25,1.757,z+side*.092),team,stripe)
  }
  h.spar([-.25,2.56,-.74],[-.25,2.56,1.39],.108,ash)
  for(let i=0;i<13;i++)h.spar([-1.03,.22,-.38+.112*i],[-1.03,1.87,-.37+.112*i],.05,i%3?oak:bark)
  for(const y of [.42,1.24,1.68])h.spar([-1.08,y,-.44],[-1.08,y,1.06],.043,ash)
  for(const [x,y,z,r] of [[-.67,.194,.67,.26],[-.52,.194,.13,.24],[-.84,.194,-.19,.18],[.86,.194,-.39,.19]])
    h.creel(x,y,z,r)
  // Suspended net with sagging headline, floats and crossed strands.
  const net=(u,t)=>[.935+.035*sin(t*4),1.53-.91*t-.49*u*(1-u),.98-1.42*u]
  for(const z of [-.47,1.03])h.spar([.94,.18,z],[.94,1.71,z],.047,oak)
  h.line([.935,1.55,-.47],[.935,1.25,.25],[.935,1.55,1.03],.019)
  for(let i=0;i<=12;i++){
    const u=i/12
    h.add(new T.SphereGeometry(.041,7,5).translate(...net(u,0)),i%3?ash:linen)
    for(const s of [-1,1]){
      const end=Math.min(1,2*(s===1?1-u:u))
      if(!end)continue
      h.line(net(u,0),net(u+s*end*.25,end*.5),net(u+s*end*.5,end),.006,0xa58c67)
    }
  }
  const shelter=h.finishBatch()
  const root=new T.Group()
  root.add(deck,shelter)
  return root
}

let keel
function vessel(team,transport){
  keel??=hull()
  const w=workshop()
  // A short, raked mast supports a square linen sail with painted selvages.
  w.spar([.23,.04,0],[.11,2.46,0],.044,bark)
  w.spar([.48,2.21,-.85],[-.13,2.21,.85],.031,ash)
  for(const side of [-1,1]){
    w.line([.123,2.39,0],[side*.87,1.35,0],[side*1.93,.48,0],.013)
    w.line([.17-.274*side,.765,.78*side],[-.35,.49,.59*side],[-.69,.351,.55*side],.012)
  }
  for(let i=0;i<9;i++){
    const cloth=new T.PlaneGeometry(1,1,3,12)
    const p=cloth.attributes.position
    for(let k=0;k<p.count;k++){
      const u=(i+p.getX(k)+.5)/9*2-1,t=p.getY(k)+.5
      const z=u*(.77+.046*sin(PI*t))
      p.setXYZ(k,.17-.36*z+sin(PI*t)*(.32-.09*u*u),.76+1.436*t+.094*u*u*(1-t),z)
    }
    cloth.computeVertexNormals()
    w.add(cloth,i===0||i===8||transport&&i===4?team:i%2?linen:0xdbccaa,stripe)
  }
  if(transport){
    for(const x of [-1.12,-.59,.66,1.13])
      w.add(new T.BoxGeometry(.27,.055,.82).translate(x,.19,0),ash)
  }else{
    w.creel(-.8,.064,.18,.192)
    w.creel(-.92,.064,-.18,.154)
  }
  const rig=w.finishBatch()
  rig.add(keel.clone())
  rig.scale.setScalar(transport?.83:.68)
  rig.rotation.y=-PI/2
  const root=new T.Group()
  root.add(rig)
  return root
}

const glints=new T.MeshStandardMaterial({color:0xb1cfc7,metalness:.3,roughness:.33,transparent:true,opacity:.67})
function shoal(){
  const root=new T.Group(),body=new T.Group()
  const w=workshop()
  const silver=0x88afab
  w.add(new T.SphereGeometry(1,14,9).scale(.058,.075,.22),silver,stripe)
  w.add(new T.SphereGeometry(1,12,6).scale(.045,.037,.183).translate(0,.051,-.017),0x466763,stripe)
  for(const s of [-1,1]){
    w.add(new T.SphereGeometry(.011,6,5).translate(.037*s,.018,.158),0x151f26,stripe)
    w.add(new T.SphereGeometry(1,8,5).scale(.01,.033,.091).rotateX(s*.46).translate(0,s*.035,-.252),0x526962,stripe)
  }
  body.add(w.finishBatch())
  const ripple=new T.Mesh(new T.RingGeometry(.425,.45,32,1,0,PI*1.78).rotateX(-PI/2),glints)
  ripple.raycast=()=>{}
  for(let i=0;i<6;i++)root.add(body.clone(),ripple.clone())
  return root
}

export function fishingModel(type,team,transport=false){
  if(!['dock','boat','fish'].includes(type))return null
  const key=type+':'+team+':'+transport
  if(!templates.has(key))templates.set(key,type==='dock'?pier(team):type==='boat'?vessel(team,transport):shoal())
  return templates.get(key).clone()
}

export function dockPose(node,z,progress=1){
  node.rotation.y=z<0?PI:0
  const [deck,shelter]=node.children
  // The head stays at |z| = 2.1, alongside the launch at |z| = 1.4.
  const length=T.MathUtils.clamp(Math.abs(z),3.8,5.5)-2.1-.75
  deck.children.at(-1).scale.z=length/1.1
  deck.visible=progress>0
  deck.position.y=-1.24*(1-T.MathUtils.smoothstep(progress,0,.26))
  shelter.visible=progress>.26
  shelter.scale.y=Math.max(.001,T.MathUtils.smoothstep(progress,.26,1))
}

export function fishingPose(node,e,seconds){
  const t=seconds+e.id*.87
  if(e.type==='boat'){
    const rig=node.children[0]
    rig.position.y=water+.018*sin(1.66*t)
    rig.rotation.x=.018*cos(1.36*t)
    rig.rotation.z=.031*sin(1.81*t)
    return
  }
  for(let i=0;i<6;i++){
    const body=node.children[i*2],ring=node.children[i*2+1]
    const a=2.4*i+t*.61,r=.35+.26*(i%3)
    const crest=Math.max(0,cos(2.4*t+4.18*i))
    body.position.set(r*cos(a),water-.044+.14*crest,.63*r*sin(a))
    body.rotation.set(-.3*sin(2.4*t+4.18*i),Math.atan2(-sin(a),.63*cos(a))+.21*sin(10*t+i),.16*sin(t*4+i))
    ring.position.set(body.position.x,water+.012,body.position.z)
    ring.rotation.y=-a
    ring.scale.setScalar(.17+.62*crest)
  }
}
