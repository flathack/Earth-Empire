import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {finish} from './house.js'
import {modernTown} from './modern-town.js'

// The heart of every settlement (#646): a paved round plaza with its own
// landmark for seven periods, so it never looks like one more house. Small
// plots have a radius of 3 m, large plots carry a wider hall and side wings.
// Doors are 1.8 × 2.2 m, a little narrower in the glass halls.
const starts=[1,3,5,7,9,12,14]
export const townPeriod=epoch=>Math.max(0,starts.findLastIndex(first=>(Number.isFinite(epoch)?epoch:3)>=first))
// The roof of the last period changes once more in the Space Age.
export const townStyle=epoch=>epoch>=15?starts.length:townPeriod(epoch)
export const nextTownPeriod=epoch=>[...starts,15].find(first=>first>epoch)
export const plazaRadius=large=>large?4.55:2.95
// Damage smoke rises from the main roof, 3 cm above its surface.
const roofs=[[4.59,4.58,7.27,7.8,6.61,6.52,6.52,8.06],[5.43,5.3,8.04,8.15,6.91,6.39,6.39,6.39]]
export const townSmoke=(large,epoch)=>[large?1.5:1,roofs[+large][townStyle(epoch)],large?-.9:-.4]

const {PI,sin,cos,hypot,atan,atan2,floor,sqrt}=Math,sides=[-1,1],white=0xffffff
const templates=new Map(),dyes=new Map()
let glow

function workshop(large){
  const parts={clay:[],wood:[],tile:[],reed:[],door:[],team:[],glow:[]}
  let seed=7177
  function add(g,x,y,z,tint,kind='clay'){
    g.translate(x,y,z)
    const {position,uv,normal}=g.attributes
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    const c=new T.Color(tint).multiplyScalar(kind==='team'?1:.9+.17*seed/4294967296),rgb=new Float32Array(position.count*3)
    for(let i=0;i<position.count;i++){
      const a=position.getX(i),b=position.getY(i),d=position.getZ(i)
      uv.setXY(i,Math.abs(normal.getX(i))>.7?d:a,Math.abs(normal.getY(i))>.7?d:b)
      const shade=kind==='glow'?1:.7+.3*T.MathUtils.smoothstep(b,-.1,.8)
      rgb.set([c.r*shade,c.g*shade,c.b*shade],3*i)
    }
    g.setAttribute('color',new T.BufferAttribute(rgb,3))
    parts[kind].push(g.index?g.toNonIndexed():g)
  }
  const box=(x,y,z,w,h,d,c,k,turn=0,tilt=0)=>add(new T.BoxGeometry(w,h,d).rotateX(tilt).rotateY(turn),x,y,z,c,k)
  const shaft=(x,y,z,r,h,c,k,n=12,top=r)=>add(new T.CylinderGeometry(top,r,h,n),x,y,z,c,k)
  const ball=(x,y,z,r,c,k,tall=1)=>add(new T.SphereGeometry(r,14,9).scale(1,tall,1),x,y,z,c,k)
  function beam(a,b,r,c,k='wood',top=r,n=6){
    const from=new T.Vector3(...a),dir=new T.Vector3(...b).sub(from),g=new T.CylinderGeometry(top,r,dir.length(),n)
    const mid=from.addScaledVector(dir,.5)
    add(g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize())),...mid.toArray(),c,k)
  }
  // A gabled roof along X with overhang, both gables closed.
  function gable(x,y,z,w,d,rise,c,k,wall,wallKind='clay'){
    const run=d/2,pitch=atan(rise/run),slope=hypot(run,rise)
    for(const s of sides)box(x,y+rise/2,z+s*run/2,w,.14,slope+.06,c,k,0,s*pitch)
    const g=new T.Shape([new T.Vector2(-run+.2,0),new T.Vector2(0,rise-.08),new T.Vector2(run-.2,0)])
    for(const s of sides)add(new T.ExtrudeGeometry(g,{depth:.12,bevelEnabled:false}).rotateY(PI/2),x+s*(w/2-.3)-.06,y,z,wall,wallKind)
    box(x,y+rise+.05,z,w+.08,.16,.2,c,'wood')
  }
  // Two leaves in a frame, 1.8 × 2.2 m.
  function door(y,z,c,frame,kind='wood'){
    for(const s of sides){
      for(let j=0;j<4;j++)box(s*(.1125+.225*j),y+1.1,z,.21,2.2,.09,c,'door')
      box(s*1,y+1.17,z+.03,.2,2.34,.2,frame,kind)
      for(const dy of [.45,1.7])box(s*.45,y+dy,z+.06,.8,.07,.04,frame,'wood')
      ball(s*.13,y+1.08,z+.08,.05,0xd0a050,'wood')
    }
    box(0,y+2.31,z+.03,2.2,.22,.22,frame,kind)
  }
  function banner(x,y,z,w,h,turn=0){
    box(x,y,z,w,h,.045,white,'team',turn)
    box(x,y+h/2+.03,z,w+.16,.07,.08,0x5d4128,'wood',turn)
  }
  function flag(x,z,height,w=1.25,base=0){
    beam([x,base,z],[x,height,z],.055,0x6a4a2c,'wood',.035,8)
    ball(x,height+.06,z,.09,0xd9ab4b,'wood')
    // Cloth hangs in two soft waves.
    for(let i=0;i<5;i++)box(x+(i+.5)*w/5+.04,height-.42-.05*i,z+.07*sin(i*1.5),w/5+.02,.72,.035,white,'team',.35*cos(i*1.5))
  }
  // Round paving with rings of slabs. The kerb hides uneven ground.
  function plaza(c,kerb,joints){
    const r=plazaRadius(large)
    shaft(0,-.16,0,r-.02,.4,c,'clay',48)
    for(let i=0;i<40;i++){const a=i*PI/20;box((r-.14)*sin(a),.02,(r-.14)*cos(a),.1+2*PI*r/48,.2,.24,kerb,'clay',a)}
    for(const k of [.52,.76])add(new T.TorusGeometry(r*k,.035,4,44).rotateX(PI/2),0,.045,0,joints)
    for(let i=0;i<12;i++){const a=(i+.5)*PI/6;box(r*.7*sin(a),.045,r*.7*cos(a),.05,.03,r*.52,joints,'clay',a)}
  }
  function fire(x,z,y=0,size=1){
    for(let i=0;i<9;i++){const a=i*2*PI/9;ball(x+.42*size*cos(a),y+.07,z+.42*size*sin(a),.13*size,0x85796a,'clay',.8)}
    for(let i=0;i<4;i++)beam([x+.33*size*cos(i*1.6),y+.06,z+.33*size*sin(i*1.6)],[x,y+.38*size,z],.055*size,0x4b3222)
    for(const [dx,h,r] of [[0,.85,.17],[.12,.55,.12],[-.11,.6,.11]])add(new T.ConeGeometry(r*size,h*size,7),x+dx*size,y+(.12+h/2)*size,z+dx*.6*size,dx?0xff8a1e:0xffc34a,'glow')
  }
  function lantern(x,z,height=2.6){
    shaft(x,height/2,z,.07,height,0x2c3434,'wood',8,.045)
    shaft(x,.15,z,.15,.3,0x2c3434,'wood',8)
    shaft(x,height+.17,z,.13,.32,0xffd98a,'glow',6,.16)
    add(new T.ConeGeometry(.22,.2,6),x,height+.43,z,0x2c3434,'wood')
  }
  // Clock faces on all four sides of a square tower.
  function clock(x,y,z,half,r,face,hand){
    for(let k=0;k<4;k++){
      const a=k*PI/2,put=(g,d)=>{g.rotateY(a);return [x+sin(a)*(half+d),y,z+cos(a)*(half+d)]}
      let g=new T.CylinderGeometry(r*1.14,r*1.14,.07,24).rotateX(PI/2);add(g,...put(g,0),0xc89a45,'wood')
      g=new T.CylinderGeometry(r,r,.07,24).rotateX(PI/2);add(g,...put(g,.03),face,'clay')
      for(let i=0;i<12;i++){g=new T.BoxGeometry(.04,.12*r/.6,.03).translate(0,r*.82,0).rotateZ(-i*PI/6);add(g,...put(g,.07),hand,'wood')}
      for(const [turn,l,w] of [[1,.5,.07],[-.9,.74,.05]]){g=new T.BoxGeometry(w,r*l,.03).translate(0,r*l/2,0).rotateZ(turn);add(g,...put(g,.09),hand,'wood')}
    }
  }
  function battlement(x,y,z,half,c){
    for(const s of sides)for(let i=-2;i<=2;i++){
      box(x+i*half*.47,y+.24,z+s*half,half*.27,.48,.2,c)
      box(x+s*half,y+.24,z+i*half*.47,.2,.48,half*.27,c)
    }
    box(x,y-.06,z,2*half+.3,.18,2*half+.3,c)
  }
  // Semicircular head of a window or an arcade.
  const arch=(x,y,z,w,d,c,k='clay')=>{
    const shape=new T.Shape();shape.absarc(0,0,w/2+.14,0,PI);shape.absarc(0,0,w/2,PI,0,true)
    add(new T.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false,curveSegments:8}),x,y,z-d/2,c,k)
  }
  return {add,box,shaft,ball,beam,gable,door,banner,flag,plaza,fire,lantern,clock,battlement,arch,parts}
}

// Prehistoric and Stone Age: the great round lodge of the tribe, its fire,
// the totem, tusks beside the entrance and a ring of standing stones.
function tribe(w,large){
  const {add,box,ball,beam,plaza,fire,shaft,banner}=w
  plaza(0x9b8560,0x8b8172,0x7d6a4a)
  const r=large?2.75:1.95,z=large?-.95:-.8,eaves=large?2.75:2.62,peak=large?7.1:5.7,R=r*1.2
  for(let i=0;i<26;i++){
    const a=i*2*PI/26,x=r*sin(a),d=r*cos(a)
    if(d>0&&Math.abs(x)<1.05)continue
    beam([x,-.1,z+d],[x*.97,eaves+.1,z+d*.97],.13,0x6d4c2f)
  }
  add(new T.CylinderGeometry(r*.95,r*.98,eaves,26,1,true,.42/r*2.6,2*PI-.42/r*5.2),0,eaves/2,z,0xa98658,'reed')
  // Thatch in five overlapping layers.
  for(let i=0;i<5;i++){
    const t=i/5,low=R*(1-t)+.34*t,high=R*(1-t-.22)+.34*(t+.22),h=(peak-eaves)*.235
    add(new T.CylinderGeometry(Math.max(.3,high),low+.1,h,30),0,eaves-.12+(peak-eaves)*t+h/2,z,[0x9a7a46,0xa88750,0x94743f,0xa27f49,0x8a6c3b][i],'reed')
  }
  for(let i=0;i<7;i++){const a=i*2*PI/7;beam([.5*cos(a),peak-.75,z+.5*sin(a)],[-.38*cos(a),peak+.75,z-.38*sin(a)],.055,0x5b3f28)}
  // Entrance porch with crossed mammoth tusks.
  const front=z+r
  for(const s of sides){
    beam([s*1,0,front+.12],[s*1,2.62,front+.05],.13,0x58391f)
    let last=[s*1.38,.05,front+.42]
    for(let i=1;i<=7;i++){
      const t=i/7,next=[s*(1.38+.42*sin(t*PI)-1.25*t*t),.05+3.25*t-.25*t*t,front+.42-.2*t]
      beam(last,next,.15*(1-t*.75)+.02,0xe9dfc6,'clay',.15*(1-t*.75-.1)+.02,8)
      last=next
    }
    box(s*.62,1.28,front-.02,.5,2.5,.06,0x7a5233,'door')
  }
  beam([-1.3,2.62,front+.1],[1.3,2.62,front+.1],.13,0x58391f)
  banner(0,2.56,front+R-r+.1,1.15,.5)
  // Totem of three carved heads in the colours of the player.
  const tx=large?-3.1:-1.95,tz=large?2.1:1.45,tall=large?5.4:4.1
  shaft(tx,tall/2,tz,.25,tall,0x7b4f2c,'wood',10,.2)
  for(let i=0;i<3;i++){
    const y=tall*(.3+.27*i)
    shaft(tx,y,tz,.36,tall*.17,[0xa8422c,0xd7c49a,0x3c5d51][i],'wood',8,.31)
    for(const s of sides){ball(tx+s*.14,y+.1,tz+.31,.075,0xf3e7cb,'clay');ball(tx+s*.14,y+.1,tz+.375,.035,0x1d1712,'clay')}
    box(tx,y-.1,tz+.36,.13,.2,.14,0xd99a35,'wood')
    box(tx,y-.27,tz+.32,.34,.07,.06,0x2a1a12,'wood')
  }
  for(const s of sides)box(tx+s*.62,tall*.9,tz,.95,.5,.07,white,'team',0)
  fire(large?2.35:1.75,large?2.35:1.55,.04,large?1.25:.9)
  // Standing stones, a rack of hides and small lodges on large plots.
  const edge=plazaRadius(large)-.5,stones=large?[1.9,2.5,3.14,3.78,4.38]:[2.35,3.93]
  for(const [i,a] of stones.entries()){
    const h=1.5+.5*((i*.37)%1)
    add(new T.CylinderGeometry(.2,.34,h,6).scale(1,1,.7).rotateY(a),edge*sin(a),h/2-.05,edge*cos(a),[0x8b8a80,0x9a968a,0x7d7c74][i%3])
  }
  if(large)for(const s of sides){
    const x=s*3.35,d=.35
    add(new T.ConeGeometry(.98,2.5,9,1).rotateY(s),x,1.22,d,0xb59468,'reed')
    for(let i=0;i<5;i++)beam([x+.3*cos(i*1.26),2,d+.3*sin(i*1.26)],[x-.17*cos(i*1.26),2.95,d-.17*sin(i*1.26)],.03,0x5b3f28)
    box(x-s*.3,.72,d+.77,.55,1.35,.05,0x4f3320,'wood',-s*.35,-.3)
    box(x,1.5,d+.56,.5,.3,.04,white,'team',0,-.36)
  }
}

// Copper and Bronze Age: a stepped platform of mud brick with a columned
// council hall, a broad stairway and braziers.
function terrace(w,large){
  const {box,shaft,plaza,fire,banner,door,flag,add}=w
  plaza(0xb89a6b,0xa98a5c,0x8e7248)
  const a=large?2.8:1.85,z=large?-.55:-.42,steps=large?3:2,h=.72
  for(let i=0;i<steps;i++){
    const half=a-i*.42,y=i*h
    box(0,y+h/2-.05,z,2*half,h+.1,2*half,[0xc79a62,0xd1a86e,0xc1925a][i])
    box(0,y+h-.06,z,2*half+.1,.14,2*half+.1,0x9a4f33)
    // Buttresses give the brick faces their rhythm.
    for(const s of sides)for(let j=-3;j<=3;j++){
      box(s*half,y+h/2-.05,z+j*half*.3,.1,h-.1,half*.12,0xb58851)
      box(j*half*.3,y+h/2-.05,z-half,half*.12,h-.1,.1,0xb58851)
    }
  }
  const floor=steps*h,hall=Math.max(1.16,a-steps*.42-.1),run=large?.25:.2,count=Math.round(floor/.18),front=z+a-(steps-1)*.42
  for(let i=0;i<count;i++)box(0,(floor-.18*i)/2-.02,front+run*(i+.5)-.02,2.1,floor-.18*i,run+.01,0xe0c08b)
  for(const s of sides){
    box(s*1.19,floor*.36,front+count*run*.42,.28,floor*.78,count*run*.84,0x9a4f33)
    fire(s*(large?1.75:1.5),z+a-.3,h,.62)
  }
  // Council hall with a colonnade and a second, smaller storey.
  const wall=2.75,deep=hall*.86
  box(0,floor+wall/2,z-.12,2*hall,wall,2*deep,0xdcb781)
  box(0,floor+wall+.1,z-.12,2*hall+.36,.26,2*deep+.36,0x9a4f33)
  box(0,floor+wall+.29,z-.12,2*hall+.2,.14,2*deep+.2,0xe7cb94)
  const face=z-.12+deep
  door(floor,face+.03,0x6b4025,0x8d3b28)
  const upper=hall*.62,top=floor+wall+.36
  box(0,top+.75,z-.12,2*upper,1.5,2*upper,0xd2a66b)
  box(0,top+1.58,z-.12,2*upper+.3,.2,2*upper+.3,0x9a4f33)
  for(const s of sides)for(const d of sides)add(new T.ConeGeometry(.2,.46,4).rotateY(PI/4),s*(upper+.02),top+1.9,z-.12+d*(upper+.02),0xe7cb94)
  for(const s of sides)for(const x of large?[1.3,hall-.1]:[hall-.05]){
    shaft(s*x,floor+1.32,face+.33,.16,2.64,0xb64f33,'clay',12,.2)
    box(s*x,floor+2.66,face+.33,.5,.18,.46,0xe7cb94)
    box(s*x,floor+.08,face+.33,.44,.16,.44,0xe7cb94)
  }
  box(0,floor+2.8,face+.3,2*hall+.3,.16,.6,0x9a4f33)
  // Sun disc on the upper storey.
  const sun=z-.12+upper+.05
  add(new T.CylinderGeometry(.46,.46,.08,28).rotateX(PI/2),0,top+.78,sun,0xe0a93e,'wood')
  for(let i=0;i<12;i++)add(new T.ConeGeometry(.07,.25,4).translate(0,.62,0).rotateZ(i*PI/6),0,top+.78,sun,0xe0a93e,'wood')
  for(const s of sides)banner(s*(hall-.42),floor+1.5,face+.07,.42,1.7)
  for(const s of sides)flag(s*(large?3.35:2.2),large?2.35:1.55,large?5.2:4.2,1.15*(s<0?1:.9))
  if(large)for(const s of sides){
    // Storage jars and obelisks line the plaza.
    for(let i=0;i<4;i++)w.ball(s*(3.6+.28*(i%2)),.3,-.3+.5*i,.24,[0xa65c38,0xb97547][i%2],'clay',1.3)
    shaft(s*2.25,1.25,3.35,.24,2.5,0xd8bd8b,'clay',4,.15)
    add(new T.ConeGeometry(.16,.34,4),s*2.25,2.66,3.35,0xe0a93e,'wood')
  }
}

// Early and High Middle Ages: a great hall with a stone keep, a well and
// market stalls.
function keep(w,large){
  const {box,shaft,plaza,gable,door,banner,battlement,add,beam,flag,arch}=w
  plaza(0x8f8a7e,0x77736a,0x6b675f)
  const half=large?2.35:1.45,x=large?.85:.4,z=large?-.9:-.55,deep=large?1.75:1.3
  const stone=0xa9a294,dark=0x857f73,timber=0x4a2f1e
  box(x,1.45,z,2*half,2.9,2*deep,stone)
  for(const s of sides)for(let i=0;i<6;i++){
    box(x+s*half,.28+.48*i,z+deep,.34+.1*(i%2),.42,.34+.1*((i+1)%2),dark)
    box(x+s*half,.28+.48*i,z-deep,.34+.1*(i%2),.42,.34+.1*((i+1)%2),dark)
  }
  // Jettied upper floor in timber framing.
  const wide=half+.16,out=deep+.16
  box(x,2.95,z,2*wide+.1,.2,2*out+.1,timber,'wood')
  box(x,4,z,2*wide,1.95,2*out,0xe4d8bd)
  for(const s of sides){
    const count=large?6:4
    for(let i=0;i<=count;i++)box(x-wide+i*2*wide/count,4,z+s*out,.13,1.95,.09,timber,'wood')
    box(x,4.05,z+s*out,2*wide,.12,.09,timber,'wood')
    for(let i=0;i<4;i++)box(x+s*wide,4,z-out+i*2*out/3,.09,1.95,.13,timber,'wood')
    for(let i=0;i<count;i+=2)beam([x-wide+i*2*wide/count,3.1,z+s*(out+.02)],[x-wide+(i+1)*2*wide/count,4,z+s*(out+.02)],.05,timber)
    for(let i=0;i<count;i++)if(i%2)box(x-wide+(i+.5)*2*wide/count,4.5,z+s*(out+.01),.42,.62,.06,0xf1b85d,'glow')
  }
  gable(x,4.98,z,2*wide+.5,2*out+.5,large?2.9:2.35,0x51545c,'tile',0xe4d8bd)
  // The entrance lies on the axis of the plaza.
  const gate=z+deep+.02
  door(.02,gate,0x62401f,dark,'clay')
  arch(0,2.42,gate+.04,1.9,.24,dark)
  // Keep with battlements and a beacon.
  const side=large?1.12:.84,kx=large?-2.35:-1.4,kz=large?-1.35:-.72,tall=large?9.2:7.2
  box(kx,tall/2,kz,2*side,tall,2*side,stone)
  for(const s of sides)for(const d of sides)for(let i=0;i<tall/.55-1;i++)box(kx+s*side,.3+.55*i,kz+d*side,.3+.1*(i%2),.48,.3+.1*((i+1)%2),dark)
  for(const y of [3.1,5.1,7.1])if(y<tall-1)box(kx,y,kz+side+.01,.2,.85,.06,0x241d18,'wood')
  battlement(kx,tall,kz,side+.18,dark)
  add(new T.ConeGeometry(side*1.1,large?2.2:1.7,4).rotateY(PI/4),kx,tall+(large?1.1:.85),kz,0x51545c,'tile')
  flag(kx,kz,tall+(large?3.9:3),1.3,tall+1)
  banner(kx,tall*.66,kz+side+.07,side*1.05,tall*.24)
  banner(x+half*.62,2.05,z+deep+.08,.5,1.35)
  // Well with a small roof.
  const wx=large?3:1.75,wz=large?2:1.4
  shaft(wx,.42,wz,.5,.84,stone,'clay',14)
  shaft(wx,.845,wz,.37,.02,0x24414a,'wood',14)
  for(const s of sides)beam([wx+s*.46,.7,wz],[wx+s*.46,2.15,wz],.06,timber)
  for(const s of sides)box(wx,2.28,wz+s*.27,1.3,.07,.68,0x6b4a2d,'wood',0,s*.62)
  if(large)for(const [sx,sz,turn] of [[-3.15,1.6,.45],[-2.1,3.05,.25]]){
    const c=cos(turn),s=sin(turn),at=(a,b)=>[sx+a*c+b*s,sz-a*s+b*c]
    for(const a of sides)for(const b of sides){const [px,pz]=at(a*.68,b*.45);beam([px,0,pz],[px,b>0?1.85:2.2,pz],.04,timber)}
    box(sx,.82,sz,1.45,.1,.85,0x7c5731,'wood',turn)
    for(let i=0;i<5;i++){const [px,pz]=at(-.58+.29*i,0);box(px,2.05,pz,.29,.05,1.2,i%2?0xeadfc5:white,i%2?'clay':'team',turn,.35)}
    for(let i=0;i<5;i++){const [px,pz]=at(-.5+.25*i,.05);w.ball(px,.95,pz,.12,[0xb8452c,0xd59a35,0x6b8a37][i%3])}
  }
}

// Renaissance and Imperial Age: a domed palace with arcades and obelisks.
function palace(w,large){
  const {box,shaft,plaza,door,banner,add,ball,arch,flag}=w
  plaza(0xcfc2a5,0xb5a88c,0x9d8f74)
  const half=large?3.05:1.95,z=large?-1.1:-.65,deep=large?1.9:1.3,wall=0xe5cfa4,trim=0xf3ead4,tile=0xa9502f
  box(0,.09,z,2*half+.3,.24,2*deep+.3,trim)
  box(0,2.75,z,2*half,5.3,2*deep,wall)
  for(const y of [2.95,5.35])box(0,y,z,2*half+.26,.2,2*deep+.26,trim)
  for(const s of sides)for(const d of sides)for(let i=0;i<9;i++)box(s*half,.45+.58*i,z+d*deep,.36+.08*(i%2),.5,.36+.08*((i+1)%2),trim)
  const face=z+deep,bays=large?[1.66,2.5]:[1.52]
  door(.2,face+.03,0x6d3f22,trim,'clay')
  arch(0,2.62,face+.06,1.8,.26,trim)
  for(const d of sides)for(const s of sides)for(const x of bays)for(const y of [1.55,4.1]){
    box(s*x,y,z+d*deep,.62,1.3,.09,y>3?0x3a4b55:0x2c3b45,'wood')
    arch(s*x,y+.65,z+d*(deep+.02),.62,.18,trim)
    box(s*x,y-.72,z+d*(deep+.05),.92,.12,.22,trim)
  }
  for(const s of sides)for(const d of [-.5,.5])for(const y of [1.55,4.1]){
    box(s*half,y,z+d*deep,.09,1.4,.6,0x34454f,'wood')
    box(s*(half+.05),y-.76,z+d*deep,.2,.12,.86,trim)
  }
  // Loggia above the door, where edicts are read.
  box(0,3.05,face+.42,2.9,.18,.9,trim)
  for(const s of sides){shaft(s*1.28,1.6,face+.68,.15,2.8,trim,'clay',12,.13);box(s*1.28,.22,face+.68,.42,.3,.42,trim)}
  for(let i=-6;i<=6;i++)shaft(i*.215,3.43,face+.8,.05,.58,trim,'clay',6)
  box(0,3.75,face+.8,2.9,.09,.15,trim)
  box(0,4.15,face+.02,1,2,.08,0x3a4b55,'wood')
  arch(0,5,face+.03,1,.16,trim)
  banner(0,2.85,face+.92,1.05,1.1)
  // Hipped roof, drum and dome with a lantern.
  const roof=(large?1.1:.85)
  const hip=new T.CylinderGeometry(.56,1,roof,4,1).rotateY(PI/4).scale(sqrt(2)*(half+.28),1,sqrt(2)*(deep+.28))
  hip.computeVertexNormals()
  add(hip,0,5.45+roof/2,z,tile,'tile')
  const r=large?1.5:1.08,base=5.45+roof*.75,drum=large?1.45:1.1
  shaft(0,base+drum/2,z,r,drum,wall,'clay',28)
  for(let i=0;i<12;i++){
    const a=i*PI/6
    shaft(r*1.04*sin(a),base+drum/2,z+r*1.04*cos(a),.09,drum,trim,'clay',8)
    box(r*sin(a+PI/12),base+drum*.5,z+r*cos(a+PI/12),.26,drum*.55,.08,0x3a4b55,'wood',a+PI/12)
  }
  shaft(0,base+drum+.06,z,r*1.14,.16,trim,'clay',28)
  const crown=base+drum+.12
  add(new T.SphereGeometry(r*1.03,28,12,0,2*PI,0,PI/2).scale(1,1.12,1),0,crown,z,0x4f8878,'clay')
  for(let i=0;i<8;i++)for(let j=0;j<6;j++){
    const at=t=>{const q=t*PI/2,a=i*PI/4;return [r*1.05*cos(q)*sin(a),crown+r*1.17*sin(q),z+r*1.05*cos(q)*cos(a)]}
    w.beam(at(j/6),at((j+1)/6),.035,0xd8b060,'wood')
  }
  const peak=crown+r*1.15
  for(let i=0;i<6;i++)shaft(.24*cos(i*PI/3),peak+.32,z+.24*sin(i*PI/3),.045,.7,trim,'clay',6)
  add(new T.ConeGeometry(.38,.5,12),0,peak+.9,z,0x4f8878)
  ball(0,peak+1.22,z,.12,0xe0b04a,'wood')
  for(const s of sides){
    flag(s*(half-.1),z+deep-.3,large?8.6:7.2,1.05,5.3)
    const ox=s*(large?3.2:2.15),oz=large?2.35:1.5
    box(ox,.3,oz,.62,.6,.62,trim)
    shaft(ox,1.75,oz,.25,2.4,0xd2bf98,'clay',4,.15)
    add(new T.ConeGeometry(.16,.3,4),ox,3.08,oz,0xe0b04a,'wood')
    if(large){
      // Clipped trees in tubs.
      const px=s*2.05,pz=3.25
      shaft(px,.27,pz,.28,.5,0xa9502f,'clay',12,.34)
      ball(px,.98,pz,.45,0x4d6b2f,'reed',1.15)
      ball(s*3.9,.75,.5,.42,0x4d6b2f,'reed',1.2)
      shaft(s*3.9,.2,.5,.28,.4,0xa9502f,'clay',12,.34)
    }
  }
}

// Industrial Age to the World Wars: a brick town hall with a portico and a
// tall clock tower.
function cityHall(w,large){
  const {box,shaft,plaza,door,banner,add,clock,lantern,flag,gable}=w
  plaza(0x9a958b,0x7d7a73,0x716d66)
  const half=large?3.15:2,z=large?-1.15:-.7,deep=large?1.75:1.2,brick=0x9c4b38,lime=0xddd5c2,slate=0x3c6a61
  box(0,.24,z,2*half+.3,.6,2*deep+.3,lime)
  box(0,3.05,z,2*half,5.1,2*deep,brick)
  for(const y of [2.98,5.6])box(0,y,z,2*half+.3,.24,2*deep+.3,lime)
  const face=z+deep,bays=large?[1.72,2.55]:[1.58]
  for(const d of sides)for(const s of sides){
    for(const x of bays)for(const y of [1.78,4.3]){
      box(s*x,y,z+d*(deep+.02),.8,1.72,.08,lime)
      box(s*x,y,z+d*(deep+.06),.58,1.5,.06,y>3?0xe9c877:0x31424b,y>3?'glow':'wood')
      for(const q of [-.22,.22])box(s*x,y+q,z+d*(deep+.1),.6,.05,.03,lime)
      box(s*x,y,z+d*(deep+.1),.05,1.5,.03,lime)
    }
    for(let i=0;i<8;i++)box(s*half,.8+.62*i,z+d*deep,.34+.1*(i%2),.34,.34+.1*((i+1)%2),lime)
  }
  for(const s of sides)for(const d of [-.52,.52])for(const y of [1.78,4.3]){
    box(s*(half+.02),y,z+d*deep,.08,1.72,.84,lime)
    box(s*(half+.06),y,z+d*deep,.06,1.5,.6,0x31424b,'wood')
  }
  gable(0,5.7,z,2*half+.4,2*deep+.5,large?1.25:1,slate,'wood',brick)
  // Portico: steps, four columns and a pediment.
  const porch=large?1.05:.8,wide=large?1.95:1.5
  for(let i=0;i<3;i++)box(0,.09+.09*(2-i)*1,face+porch+.14+.26*i,2*wide+.3,.18*(3-i)-.02,.28,lime)
  box(0,.27,face+porch/2,2*wide+.2,.54,porch+.1,lime)
  door(.54,face+.03,0x3f2a1e,lime,'clay')
  for(const s of sides)for(const x of [1.28,wide]){
    shaft(s*x,1.98,face+porch-.16,.17,2.8,lime,'clay',14,.14)
    box(s*x,.62,face+porch-.16,.44,.16,.44,lime)
    box(s*x,3.36,face+porch-.16,.42,.16,.42,lime)
  }
  box(0,3.58,face+porch/2,2*wide+.5,.3,porch+.24,lime)
  const pediment=new T.Shape([new T.Vector2(-wide-.3,0),new T.Vector2(0,.95),new T.Vector2(wide+.3,0)])
  add(new T.ExtrudeGeometry(pediment,{depth:porch+.2,bevelEnabled:false}),0,3.72,face-.1,lime)
  add(new T.CylinderGeometry(.3,.3,.06,20).rotateX(PI/2),0,4.06,face+porch+.12,white,'team')
  for(const s of sides)banner(s*(wide-.33),2.3,face+porch+.06,.36,1.5)
  // Clock tower above the ridge.
  const side=large?.92:.72,base=5.6,tall=large?5.6:4.3,y=base+tall,tz=z
  box(0,base+tall/2,tz,2*side,tall,2*side,brick)
  for(const s of sides)for(const d of sides)box(s*side,base+tall/2,tz+d*side,.24,tall,.24,lime)
  for(const level of [.3,.92])box(0,base+tall*level,tz,2*side+.3,.18,2*side+.3,lime)
  clock(0,base+tall*.66,tz,side+.02,side*.66,0xf6efdc,0x22292b)
  for(const s of sides)for(let i=0;i<3;i++){
    box(s*side,y+.55,tz+(i-1)*side*.9,.16,1.1,.16,lime)
    box((i-1)*side*.9,y+.55,tz+s*side,.16,1.1,.16,lime)
  }
  shaft(0,y+.42,tz,.34,.5,0xb98a3e,'wood',14,.2)
  box(0,y+1.15,tz,2*side+.36,.18,2*side+.36,lime)
  add(new T.ConeGeometry((side+.2)*sqrt(2),large?2.5:1.9,4).rotateY(PI/4),0,y+1.2+(large?1.25:.95),tz,slate,'wood')
  flag(0,tz,y+(large?5:4),1.2,y+1.3)
  for(const s of sides){
    lantern(s*(large?2.75:2.05),large?2.75:1.65)
    if(large)lantern(s*4.05,.85)
  }
  if(large)for(const s of sides)for(const d of [1.7]){
    box(s*3.45,.42,d,.5,.1,1.3,0x6b4a2d,'wood',s*-.35)
    for(const q of sides)box(s*3.45+q*.14*s,.2,d+q*.45,.42,.4,.08,0x2c3434,'wood',s*-.35)
  }
}

// Modern to Space Age: the glass civic centre behind a round plaza, with a
// slender tower that carries the emblem of its time.
function beacon(w,large,period){
  const {box,shaft,plaza,add,beam,flag,ball}=w
  plaza(0xb9bfbf,0x8f9898,0x6f7b7d)
  const x=large?-3.55:-2.2,z=large?-1.9:-1.35,tall=large?(period?14.5:12.5):(period?11.5:10)
  const pale=0xe8ebe8,steel=0x44525a
  shaft(x,tall/2,z,.36,tall,pale,'clay',20,.17)
  for(let i=0;i<3;i++){const a=i*2*PI/3+.5;beam([x+.66*cos(a),0,z+.66*sin(a)],[x+.2*cos(a),tall*.62,z+.2*sin(a)],.07,steel,'wood',.04)}
  for(let i=0;i<4;i++)shaft(x,tall*(.3+.13*i),z,.4-.03*i,.16,white,'team',20)
  if(period){
    // Two inclined rings around a shining core.
    ball(x,tall+.25,z,.42,0xa9f2ff,'glow')
    for(const [turn,r] of [[.5,.95],[-.6,1.2]])add(new T.TorusGeometry(r*(large?1:.62),.055,8,40).rotateX(PI/2).rotateZ(turn),x,tall+.25,z,turn>0?pale:0x7fe6ff,turn>0?'clay':'glow')
    const r=plazaRadius(large)*.9
    for(let i=0;i<16;i++){const a=(i+.5)*PI/8;if(cos(a)>.9||Math.abs(sin(a))<.2)continue;box(r*sin(a),.06,r*cos(a),.5,.05,.08,0x7fe6ff,'glow',a)}
  }else{
    shaft(x,tall-.9,z,.85*(large?1:.7),.55,steel,'wood',24,1*(large?1:.7))
    shaft(x,tall-.5,z,1*(large?1:.7),.22,pale,'clay',24)
    beam([x,tall,z],[x,tall+1.9,z],.05,steel,'wood',.02)
    ball(x,tall+1.95,z,.09,0xff5a40,'glow')
  }
  for(const [i,s] of (large?[-3.35,-2.65,3.1]:[-1.95,1.95]).entries())flag(s,large?2.45:1.75,(large?4.6:3.8)+.25*i,1)
  if(large)for(const s of sides)for(let i=0;i<2;i++){
    const px=s*(3.45+.25*i),pz=.2+1.05*i
    if(s>0||i){shaft(px,.2,pz,.34,.4,pale,'clay',16);ball(px,.85,pz,.46,0x55773a,'reed',1.05)}
  }
}

// The capital keeps the centre of its period and gains a parade ground: on
// large plots a second paved ring, everywhere tall masts with hanging banners.
const paving=[[0x86724f,0x7d7365],[0xa68759,0x9a4f33],[0x7f7a6f,0x6b675f],[0xbfb191,0xa9502f],[0x8a857c,0x9c4b38],[0xa9b0b0,0x6f7b7d],[0xa9b0b0,0x6f7b7d]]
const masts=[0x5b3f28,0x9a4f33,0x4a2f1e,0xf3ead4,0x2c3434,0xe8ebe8,0xe8ebe8]
function parade(w,large,period){
  const {shaft,box,beam,ball}=w,[slab,kerb]=paving[period],r=large?5.15:2.72,tall=large?5.2:4.2
  if(large){
    shaft(0,-.19,0,5.7,.4,slab,'clay',56)
    for(let i=0;i<48;i++){const a=i*PI/24;box(5.58*sin(a),-.01,5.58*cos(a),.76,.2,.24,kerb,'clay',a)}
  }
  for(const s of sides)for(const a of large?[.44,1.05,1.66,2.27,2.85]:[.5,PI/2]){
    const x=s*r*sin(a),z=r*cos(a),out=s*a
    shaft(x,.2,z,large?.24:.17,.55,kerb,'clay',10,large?.18:.13)
    beam([x,.3,z],[x,tall,z],.06,masts[period],'wood',.045,8)
    ball(x,tall+.1,z,.13,0xe0b04a,'wood')
    // Cloth hangs in front of the mast, facing away from the hall.
    const dx=sin(out),dz=cos(out),d=.1
    box(x+dx*d,tall-.2,z+dz*d,large?.9:.66,.06,.06,0xe0b04a,'wood',out)
    box(x+dx*d,tall-(large?1.2:1),z+dz*d,large?.8:.56,large?1.9:1.5,.04,white,'team',out)
  }
}

const builders=[tribe,terrace,keep,palace,cityHall,beacon,beacon]
function build(period,large,capital){
  const shop=workshop(large),root=new T.Group()
  builders[period](shop,large,period===6)
  if(capital)parade(shop,large,period)
  for(const [kind,list] of Object.entries(shop.parts)){
    if(!list.length)continue
    if(kind==='glow')glow??=new T.MeshStandardMaterial({vertexColors:true,emissive:0xffffff,emissiveIntensity:.55,roughness:.6,side:T.DoubleSide})
    // Emission follows the vertex colour.
    if(kind==='glow'&&!glow.userData.ready){
      glow.userData.ready=true
      glow.customProgramCacheKey=()=>'town-glow'
      glow.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>','totalEmissiveRadiance*=vColor.rgb;')}
    }
    const mesh=new T.Mesh(mergeGeometries(list),kind==='glow'?glow:finish(kind==='team'||kind==='door'?'wood':kind))
    mesh.name=(period>4&&kind!=='team'?'plaza-':'town-')+kind
    mesh.castShadow=kind!=='glow'
    mesh.receiveShadow=true
    root.add(mesh)
  }
  return root
}

export function townCentre(large,team,epoch=3,capital=false){
  const period=townPeriod(epoch),key=period+(large?'L':'S')+(capital?'C':'')
  if(!templates.has(key))templates.set(key,build(period,large,capital))
  if(!dyes.has(team)){
    const mat=finish('wood').clone()
    mat.color.set(team)
    dyes.set(team,mat)
  }
  const root=templates.get(key).clone()
  root.getObjectByName('town-team').material=dyes.get(team)
  if(period>4){
    root.getObjectByName('town-team').name='plaza-team'
    const hall=modernTown(large,team,epoch)
    // The plaza needs room in front of the glass hall.
    hall.position.set(large?.35:.15,.03,large?-.55:-.45)
    hall.scale.set(large?.86:.9,1,large?.9:.9)
    root.add(hall)
    // Detail levels and the tests look for the parts below the root.
    root.userData.townStage=hall.userData.townStage
  }
  root.userData.townPeriod=period
  // Building sites lift the whole centre out of the ground, tower included.
  root.userData.sinkDepth=new T.Box3().setFromObject(root).max.y+.2
  root.userData.barHeight=Math.min(10.5,root.userData.sinkDepth+.4)
  return root
}
