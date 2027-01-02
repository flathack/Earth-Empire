import {ferry,ferryPose} from './ferry-model.js'
import {frigate,frigatePose} from './frigate-model.js'
import {warRaft,raftPose} from './war-raft.js'
import {boatTier} from './model-key.js'
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {finish} from './house.js'
import {hull} from './skiff.js'
import {epochStyle} from './epoch-style.js'
import {scenery,sceneryMesh} from './scenery.js'

const {sin,cos,PI}=Math
const bark=0x5d3925,oak=0x96623e,ash=0xbe925e,rope=0xc3a77a,linen=0xe7d8b0
const water=-.32,up=new T.Vector3(0,1,0)
const templates=new Map(),hullTints=new Map()
const v=(...p)=>new T.Vector3(...p)
const stripe=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.88})
const dockTints=[null,[.88,.86,.80],[1.0,.80,.68],[.78,.86,.90]]

// Batch by material, preserving the local fibres on every pile and board.
export function workshop(style=0){
  const parts=new Map(),ratio=dockTints[style]??null
  function add(g,tint,material=finish('wood')){
    const batch=parts.get(material)??[]
    const rgb=[],c=new T.Color(tint)
    if(ratio&&material!==stripe)c.multiply(new T.Color(...ratio))
    for(let i=0;i<g.attributes.position.count;i++)rgb.push(c.r,c.g,c.b)
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    batch.push(g.index?g.toNonIndexed():g)
    parts.set(material,batch)
  }
  function spar(a,b,r,color=oak,material=finish('wood')){
    const from=v(...a),dir=v(...b).sub(from)
    const g=new T.CylinderGeometry(.92*r,r,dir.length(),8)
    const uv=g.attributes.uv
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*6*r,uv.getY(i)*dir.length())
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,dir.normalize()))
    add(g.translate(...from.lerp(v(...b),.5).toArray()),color,material)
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

function pier(team,style=0){
  // Local -Z points out to the river. Keep the deck at a fixed height above
  // the current while the piles reach into the bed on either bank.
  const w=workshop(style),extension=workshop(style)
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
  // Lift a timber shelter on the landward half with human headroom (>= 2.10 m
  // above the 0.194 m deck). One bay stays open for unloading and the shaded
  // side is screened with vertical willow slats.
  const h=workshop(style),lift=.71
  for(const side of [-1,1]){
    const z=.31+side*.74
    for(const x of [-1.02,.53]){
      h.spar([x,.18,z],[x,1.91+lift,z],.068,bark)
      h.spar([x,1.46+lift,z],[x,1.85+lift,z-side*.42],.047,oak)
      h.spar([x,1.49+lift,z],[x+(x<0?.42:-.42),1.88+lift,z],.035,ash)
    }
    h.spar([-1.22,1.86+lift,z],[.76,1.86+lift,z],.066,bark)
    h.spar([-.25,1.84+lift,z],[-.25,2.52+lift,z],.05,bark)
    h.spar([-.25+side*.75,1.814+lift,-.59],[-.25+side*.75,1.814+lift,1.22],.057,oak)
    for(let j=0;j<4;j++){
      const dx=.18+.25*j
      const g=new T.BoxGeometry(.409,.128,1.95)
      g.rotateZ(-side*.65).translate(-.25+side*dx,2.55+lift-dx*.81,.31)
      h.add(g,[0xcd9d56,0xbe934e,0xb38545,0xa4783a][j],finish('reed'))
    }
    for(let j=0;j<22;j++){
      const a=.31+(j-10.5)*.09
      h.spar([-.25+side*.88,1.831+lift,a],[-.25+side*(1.09+.036*sin(j*9)),1.64+lift+.025*cos(j),a],.047,j%3?0xb38546:0xc3995b)
    }
    h.spar([-.25+side,1.7+lift,-.68],[-.25+side,1.7+lift,1.29],.037,bark)
    for(const x of [-1.32,.82])
      h.spar([x,1.705+lift,z+side*.225],[-.25,2.574+lift,z+side*.225],.052,oak)
    h.add(new T.BoxGeometry(1.54,.135,.039).translate(-.25,1.757+lift,z+side*.092),team,stripe)
  }
  h.spar([-.25,2.56+lift,-.74],[-.25,2.56+lift,1.39],.108,ash)
  for(let i=0;i<13;i++)h.spar([-1.03,.22,-.38+.112*i],[-1.03,1.87+lift,-.37+.112*i],.05,i%3?oak:bark)
  for(const y of [.42,1.12,1.82,2.33])h.spar([-1.08,y,-.44],[-1.08,y,1.06],.043,ash)
  for(const [x,y,z,r] of [[-.67,.194,.67,.26],[-.52,.194,.13,.24],[-.84,.194,-.19,.18],[.86,.194,-.39,.19]])
    h.creel(x,y,z,r)
  // Suspended net with sagging headline, floats and crossed strands.
  const netLift=.35
  const net=(u,t)=>[.935+.035*sin(t*4),1.53+netLift-.91*t-.49*u*(1-u),.98-1.42*u]
  for(const z of [-.47,1.03])h.spar([.94,.18,z],[.94,1.71+netLift,z],.047,oak)
  h.line([.935,1.55+netLift,-.47],[.935,1.25+netLift,.25],[.935,1.55+netLift,1.03],.019)
  for(let i=0;i<=12;i++){
    const u=i/12
    h.add(new T.SphereGeometry(.041,7,5).translate(...net(u,0)),i%3?ash:linen)
    for(const s of [-1,1]){
      const end=Math.min(1,2*(s===1?1-u:u))
      if(!end)continue
      h.line(net(u,0),net(u+s*end*.25,end*.5),net(u+s*end*.5,end),.006,0xa58c67)
    }
  }
  const box=(x,y,z,w,height,d,color,material=stripe)=>{
    h.add(new T.BoxGeometry(w,height,d).translate(x,y,z),color,material)
  }
  // The hook tip is measured from the deck, not from the pulley centre.
  function hoist(x,z,top,bottom,color){
    const cy=bottom+.088
    h.spar([x,top,z],[x,cy+.15,z],.013,0x303941,stripe)
    box(x,cy+.15,z,.14,.12,.08,color)
    h.add(new T.CylinderGeometry(.047,.047,.09,12).rotateX(PI/2).translate(x,cy+.15,z),0xc99548,stripe)
    h.spar([x,cy+.10,z],[x,cy+.064,z],.018,color,stripe)
    h.add(new T.TorusGeometry(.07,.018,8,32,1.6*PI).rotateZ(PI/2).translate(x,cy,z),color,stripe)
  }
  if(style===1){
    // Medieval stone watchtower with slate cap and two stone bollards.
    const tx=1.24,tz=1.28,th=3.85
    box(tx,th/2,tz,.62,th,.62,0x969184,stripe)
    box(tx,th+.07,tz,.76,.14,.76,0xaaa493,stripe)
    for(const dx of [-1,1])for(const dz of [-1,1])box(tx+dx*.25,th+.25,tz+dz*.25,.22,.24,.22,0x969184,stripe)
    box(tx,th-.54,tz+.325,.13,.4,.035,0x24201b,stripe)
    h.add(new T.PlaneGeometry(.32,.72,4,4).translate(tx,th-1.25,tz+.33),team,stripe)
    for(const [x,z] of [[-1.25,1.35],[1.05,-1.35]]){
      box(x,.34,z,.3,.48,.3,0x8f8a7e,stripe)
      box(x,.61,z,.22,.1,.22,0xa8a292,stripe)
    }
  }else if(style===2){
    // Industrial iron dockside crane, brick stack and mooring bollards.
    const iron=0x4a5357,glow=0xf1d27a
    const cx=-1.05,cz=-1.34
    box(cx,.55,cz,.56,1.0,.56,0x9a5a43,stripe)
    box(cx,1.1,cz,.64,.14,.64,iron,stripe)
    h.spar([cx,1.16,cz],[cx,3.95,cz],.075,iron,stripe)
    h.spar([cx,3.75,cz],[.28,4.07,-1.35],.062,iron,stripe)
    h.spar([cx,3.6,cz],[-.28,3.9,-1.15],.05,iron,stripe)
    h.spar([cx,3.83,cz-.02],[cx-.62,3.35,cz-.02],.05,iron,stripe)
    box(cx-.63,3.23,cz-.02,.3,.3,.32,0x6b7477,stripe)
    hoist(.2,-1.35,4.05,2.46,iron)
    h.spar([cx,3.85,cz],[cx+.45,3.85,cz],.04,iron,stripe)
    const px=1.24,pz=1.18,ph=4.25
    h.add(new T.CylinderGeometry(.17,.21,ph,8).translate(px,ph/2,pz),0xa65d45,stripe)
    for(const y of [2.4,3.15,3.85])h.add(new T.CylinderGeometry(.24,.24,.07,10).translate(px,y,pz),iron,stripe)
    h.add(new T.CylinderGeometry(.25,.25,.13,10).translate(px,ph+.06,pz),iron,stripe)
    h.add(new T.CylinderGeometry(.15,.15,.1,10).translate(px,ph+.18,pz),0x30383b,stripe)
    for(const [x,z] of [[-1.2,1.38],[1.1,-1.35],[.98,-.2]]){
      h.add(new T.CylinderGeometry(.09,.12,.34,8).translate(x,.18,z),iron,stripe)
      h.add(new T.CylinderGeometry(.13,.13,.06,8).translate(x,.38,z),glow,stripe)
    }
  }else if(style===3){
    // Modern container gantry, two cargo boxes, solar mast and mooring posts.
    const steel=0x748388,glass=0x1f394b,solar=0x1f394b
    const gx=1.24,gz=-.62
    for(const z of [gz-.52,gz+.52])box(gx,1.875,z,.14,3.55,.14,steel,stripe)
    box(gx,3.7,gz,.16,.14,1.36,steel,stripe)
    // Carry the trolley over the apron, clear of the roof and the side posts.
    const railZ=gz-.65
    for(const z of [railZ,gz+.52]){
      box(gx-.44,3.7,z,1.04,.14,.16,steel)
      h.spar([gx,3.28,z===railZ?gz-.52:z],[gx-.62,3.67,z],.04,steel,stripe)
    }
    box(.42,3.7,gz-.065,.14,.14,1.17,steel)
    box(.42,3.55,railZ,.23,.17,.22,glass)
    hoist(.42,railZ,3.55,2.61,steel)
    const cx=-.72,cz=-1.36
    box(cx,.56,cz,.86,.76,.86,0x4f7d8c,stripe)
    for(const y of [.21,.43,.65,.87])box(cx,y,cz+.435,.88,.025,.02,steel,stripe)
    box(cx+.42,.56,cz+.43,.07,.56,.025,team,stripe)
    box(cx+.08,1.1,cz-.02,.7,.36,.78,0x9a6a4c,stripe)
    box(cx+.08,1.28,cz, .02,.2,.74,0x2e454c,stripe)
    const lx=-1.2,lz=1.34,lh=3.55
    h.spar([lx,.16,lz],[lx,lh,lz],.055,steel,stripe)
    box(lx+.1,lh+.06,lz,.62,.06,.44,solar,stripe)
    for(const dz of [-.12,0,.12])box(lx+.1,lh+.1,lz+dz,.64,.025,.025,steel,stripe)
    box(lx+.02,lh-.06,lz,.2,.16,.16,glass,stripe)
    for(const [x,z] of [[-1.28,1.0],[1.12,-1.36]]){
      h.add(new T.CylinderGeometry(.085,.11,.32,8).translate(x,.17,z),steel,stripe)
    }
  }
  const shelter=h.finishBatch()
  const root=new T.Group()
  root.add(deck,shelter)
  return root
}

let keel
function tintedHull(style){
  const mesh=keel.clone()
  let material=hullTints.get(style)
  if(!material){
    material=keel.material.clone()
    material.color.setRGB(...dockTints[style])
    hullTints.set(style,material)
  }
  mesh.material=material
  return mesh
}
function pennant(w,team,x,y,z,length,height){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute([
    x,y,z, x-length,y+height*.34,z, x-length*.93,y-height*.25,z
  ],3))
  g.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,1,1],2))
  g.computeVertexNormals()
  w.add(g,team,stripe)
}

// Motor refits share the skiff's 0.68 scale. Build the cockpit around a
// seated operator, keeping the deck clear between the seat and the wheel.
function helm(w,team,digital){
  const trim=digital?0xced4cb:0x687366,steel=0x45535b,dark=0x233035
  const box=(x,y,z,a,b,c,color)=>w.add(new T.BoxGeometry(a,b,c).translate(x,y,z),color,stripe)
  const pad=(x,y,z,a,b,c,r,color)=>w.add(new RoundedBoxGeometry(a,b,c,1,r).translate(x,y,z),color,stripe)
  const bar=(a,b,r,color=steel)=>w.spar(a,b,r,color,stripe)
  w.add(new T.BoxGeometry(2.52,.07,.82).translate(-.1,.405,0),digital?0x899691:0x825c3b)
  // Seat, pedestal and backrest.
  box(-.67,.47,0,.46,.06,.48,steel)
  bar([-.67,.47,0],[-.67,1,0],.09)
  pad(-.67,1.015,0,.58,.11,.68,.048,digital?dark:0xa87541)
  pad(-1,1.31,0,.09,.69,.68,.04,trim)
  pad(-.94,1.38,0,.06,.48,.64,.029,digital?dark:0xa87541)
  box(-1.05,1.51,0,.02,.12,.66,team)
  for(const s of [-1,1]){
    bar([-.96,.99,s*.33],[-.96,1.39,s*.33],.016)
    bar([-.96,.99,s*.33],[-.5,.99,s*.33],.016)
    bar([-.64,.51,s*.16],[-.64,.95,s*.16],.013)
    bar([-.67,.51,0],[-.64,.51,s*.16],.013)
    bar([-.67,.95,0],[-.64,.95,s*.16],.013)
  }
  // Slender footwell, dashboard and a 34 cm steering wheel.
  pad(.55,.95,0,.31,1.02,.62,.06,trim)
  pad(.51,1.54,0,.44,.22,.74,.046,trim)
  box(.28,1.54,0,.03,.19,.68,dark)
  box(.74,1.49,0,.025,.12,.7,team)
  for(const s of [-1,1]){
    bar([.278,1.55,s*.21],[.255,1.55,s*.21],.07,0xd7d0bc)
    bar([.25,1.55,s*.21],[.25,1.59,s*.24],.007,dark)
    for(let i=0;i<4;i++)box(.548,1.03+.064*i,s*.311,.17,.028,.012,dark)
  }
  bar([.31,1.56,0],[.12,1.61,0],.046)
  w.add(new T.TorusGeometry(.23,.021,6,24).rotateY(PI/2).translate(.12,1.61,0),digital?dark:oak,stripe)
  for(let i=0;i<3;i++){
    const a=2*PI*i/3
    bar([.12,1.61,0],[.12,1.61-.23*cos(a),.23*sin(a)],.014)
  }
  bar([.41,1.28,.35],[.31,1.56,.39],.02)
  w.add(new T.SphereGeometry(.052,8,6).translate(.31,1.56,.39),0xb24630,stripe)
  if(digital){
    box(.48,1.76,0,.09,.24,.46,dark)
    box(.43,1.76,0,.018,.2,.4,0x538e97)
    bar([-1.28,1.57,.34],[-1.28,1.57,.42],.03)
    for(const s of [-1,1]){
      bar([-1.26,.43,s*.34],[-1.28,2.37,s*.34],.033,trim)
      box(-1.82,.42,s*.25,.3,.33,.21,dark)
      box(-1.63,.42,s*.25,.14,.1,.19,steel)
      bar([.83,.41,s*.4],[.85,.85,s*.37],.019)
      bar([.85,.85,s*.37],[1.53,.52,s*.22],.019)
    }
    box(-1.28,2.37,0,.13,.09,.82,trim)
    bar([-1.28,2.4,0],[-1.28,2.61,0],.05)
    box(-1.28,2.64,0,.1,.07,.76,trim)
    w.add(new T.TorusGeometry(.307,.065,8,24).translate(-1.28,1.22,.42),0xe86a29,stripe)
    pennant(w,team,-1.28,2.36,0,.36,.19)
  }else{
    bar([-1.24,.42,-.22],[-1.24,1.84,-.22],.094)
    bar([-1.24,1.68,-.22],[-1.24,1.78,-.22],.103,team)
    bar([.68,1.6,0],[.68,2.04,0],.022)
    pennant(w,team,.68,2.02,0,.3,.17)
    box(.99,.615,0,.4,.35,.55,oak)
    for(const s of [-1,1])box(.99,.616,s*.18,.41,.36,.04,steel)
  }
}

function vessel(team,transport,level=0,style=0){
  keel??=hull()
  const w=workshop(style)
  const tier=transport?0:Math.max(0,Math.min(4,level))
  if(tier<3){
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
  }
  if(tier>=1&&tier<3){
    // Bronze bands, stem posts and a small pennant mark the first refit.
    for(const [x,y] of [[.199,.8],[.181,1.36],[.16,1.95]])
      w.add(new T.TorusGeometry(.053,.013,6,14).rotateX(PI/2).translate(x,y,0),0x9c6d3c)
    w.spar([1.73,.37,0],[2.08,.66,0],.035,0x9c6d3c)
    w.spar([2.08,.66,0],[2.13,.78,0],.027,0x87623c)
    w.spar([-1.74,.36,0],[-1.95,.62,0],.032,bark)
    pennant(w,team,.11,2.42,0,.36,.22)
    for(const side of [-1,1]){
      w.spar([-1.15,.405,side*.49],[1.06,.405,side*.49],.023,0x87623c)
      for(const x of [-1.15,-.25,.55,1.06])
        w.spar([x,.33,side*(.52+.02*sin(x))],[x,.43,side*(.52+.02*sin(x))],.02,0x87623c)
    }
  }
  if(tier===2){
    // An Imperial-age aft castle, taller mast and topsail change the silhouette.
    w.add(new T.BoxGeometry(1.08,.065,.72).translate(-1.18,.46,0),oak)
    for(const x of [-1.67,-.76])
      for(const side of [-1,1]){
        w.spar([x,.47,side*.31],[x,.8,side*.31],.026,bark)
      }
    for(const side of [-1,1]){
      w.spar([-1.67,.79,side*.31],[-.76,.79,side*.31],.028,ash)
      w.spar([-.76,.48,side*.31],[-.76,.8,side*.31],.026,bark)
      w.spar([-1.67,.8,side*.31],[-1.67,.48,side*.31],.026,bark)
    }
    w.add(new T.BoxGeometry(.028,.17,.5).translate(-1.68,.68,0),team,stripe)
    w.spar([.11,2.46,0],[.05,3.05,0],.032,bark)
    w.spar([.345,2.89,-.56],[-.045,2.89,.56],.026,ash)
    for(let i=0;i<5;i++){
      const cloth=new T.PlaneGeometry(1,1,2,8)
      const p=cloth.attributes.position
      for(let k=0;k<p.count;k++){
        const u=(i+p.getX(k)+.5)/5*2-1,t=p.getY(k)+.5
        const z=u*(.54+.026*sin(PI*t))
        p.setXYZ(k,.04-.28*z+sin(PI*t)*(.19-.05*u*u),2.27+.61*t+.05*u*u*(1-t),z)
      }
      cloth.computeVertexNormals()
      w.add(cloth,i===0||i===4?team:i%2?0xdfd0ad:0xd1c19c,stripe)
    }
    for(const side of [-1,1])
      w.line([.06,3.02,0],[side*1.25,1.82,0],[side*1.84,.5,0],.011)
    w.add(new T.CylinderGeometry(.035,.045,.16,8).translate(-1.75,.88,0),0x4a3829)
    w.add(new T.SphereGeometry(.045,8,6).translate(-1.75,.97,0),0xffd27a,stripe)
  }
  if(tier>=3)helm(w,team,tier===4)
  const metal=(geometry,color)=>{
    w.add(geometry,color,stripe)
  }
  if(style===1){
    // Medieval round shields, a raised prow and a stern staff with team pennant.
    for(const side of [-1,1])for(const x of [-1.02,-.34,.42]){
      w.add(new T.CylinderGeometry(.16,.16,.036,14).rotateX(PI/2).translate(x,.35,side*.535),0x7d5032)
      w.add(new T.TorusGeometry(.16,.022,6,14).translate(x,.35,side*.558),0x9c6d3c,stripe)
      w.add(new T.SphereGeometry(.045,8,6).scale(1,1,.42).translate(x,.35,side*.58),team,stripe)
    }
    w.spar([1.72,.36,0],[1.9,1.03,0],.05,bark)
    w.add(new T.SphereGeometry(.065,8,6).translate(1.92,1.08,0),0x9c6d3c,stripe)
    w.spar([-1.38,.37,0],[-1.55,1.08,0],.032,bark)
    pennant(w,team,-1.55,1.04,0,.28,.18)
  }else if(style===2){
    // Industrial iron belts, rivets and a bow ram.
    for(const side of [-1,1]){
      metal(new T.BoxGeometry(2.15,.105,.036).translate(-.08,.31,side*.56),0x4a5357)
      metal(new T.BoxGeometry(2.35,.075,.036).translate(-.05,.44,side*.548),0x3d4549)
      for(let i=0;i<9;i++)
        w.add(new T.SphereGeometry(.024,6,4).translate(-1.12+i*.27,.31,side*.582),0x747c7d,stripe)
      metal(new T.BoxGeometry(.42,.14,.28).translate(1.86,.34,side*.02),0x4a5357)
    }
    metal(new T.BoxGeometry(.34,.13,.16).translate(2.06,.34,0),0x3d4549)
  }else if(style===3){
    // Motor launches leave clearance between the 1.4 m berth and 2.1 m quay.
    const float=tier>=3?.74:1.02
    for(const side of [-1,1]){
      metal(new T.BoxGeometry(1.52,.15,.17).translate(-.1,.21,side*float),0x748388)
      metal(new T.BoxGeometry(.48,.18,.24).translate(-.78,.22,side*float),0x5e7076)
      w.spar([-.05,.43,side*.55],[-.12,.25,side*(float-.03)],.032,0x748388,stripe)
      w.spar([.78,.41,side*.52],[.58,.25,side*(float-.03)],.028,0x748388,stripe)
      metal(new T.BoxGeometry(1.72,.055,.035).translate(-.06,.47,side*.57),0x4f7f8c)
    }
    w.spar([1.28,.37,0],[1.18,1.42,0],.025,0x59676a,stripe)
    for(const y of [.92,1.14])w.spar([.98,y,0],[1.4,y,0],.017,0x748388,stripe)
    w.add(new T.SphereGeometry(.055,8,6).translate(1.18,1.47,0),0x78cad6,stripe)
  }
  const rig=w.finishBatch()
  rig.add(style===0?keel.clone():tintedHull(style))
  if(transport){
    rig.name='transport-0'
    rig.userData.ferryLevel=0
  }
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
  const imported=scenery('fish')
  body.add(imported?sceneryMesh([...imported.values()][0],1):w.finishBatch())
  const ripple=new T.Mesh(new T.RingGeometry(.425,.45,32,1,0,PI*1.78).rotateX(-PI/2),glints)
  ripple.raycast=()=>{}
  for(let i=0;i<6;i++)root.add(body.clone(),ripple.clone())
  return root
}

export function fishingModel(type,team,transport=false,level=0,epoch=3,armed=false,frigateLevel=0,ferryLevel=0){
  if(!['dock','boat','fish'].includes(type))return null
  if(type==='boat'&&armed){
    if(Number.isInteger(frigateLevel)&&frigateLevel>=2&&frigateLevel<=10)
      return frigate(frigateLevel,team,workshop,stripe)
    return warRaft(team,workshop,stripe,frigateLevel===1)
  }
  if(type==='boat'&&transport&&Number.isInteger(ferryLevel)&&ferryLevel>=1&&ferryLevel<=5)
    return ferry(ferryLevel,team,workshop,stripe)
  const tier=transport?0:boatTier(level)
  const styled=type==='dock'||type==='boat'
  const style=styled?epochStyle(epoch):0
  const key=type+':'+team+':'+transport+':'+tier+(styled?':'+style:'')
  if(!templates.has(key))templates.set(key,type==='dock'?pier(team,style):type==='boat'?vessel(team,transport,tier,style):shoal())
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

export function fishingPose(node,e,seconds,distance=32,lite=false,visualTick=seconds*10){
  const t=seconds+e.id*.87
  if(e.type==='boat'){
    const rig=node.children[0]
    rig.position.y=water+.018*sin(1.66*t)
    rig.rotation.x=.018*cos(1.36*t)
    rig.rotation.z=.031*sin(1.81*t)
    if(rig.userData.ferryLevel>0)ferryPose(rig,e,t,distance,lite)
    if(rig.userData.frigateLevel>=2)frigatePose(rig,e,t,distance,lite,visualTick)
    if(e.warRaft&&node.userData.rider)raftPose(node,e,seconds,distance,lite)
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
