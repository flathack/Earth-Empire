import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {finish} from './house.js'

// A short section of the runway lies across the apron. The arched hangar
// faces +Z, leaving an unobstructed path from its sliding doors to the strip.
const templates=new Map(),liveries=new Map()
const {sin,cos,PI}=Math
const paint=new T.MeshStandardMaterial({vertexColors:true,metalness:.28,roughness:.63})
const windows=new T.MeshStandardMaterial({vertexColors:true,metalness:.32,roughness:.2})
const insignia=new T.MeshStandardMaterial({vertexColors:true,roughness:.6})
const steel=0x465055,silver=0xc0c1b6,ivory=0xf5ebd3,shadow=0x202827
const signal=0xda502b,amber=0xf7b849

// The rolled zinc sheet follows the arc of the hangar, so the corrugation
// runs continuously down both slopes. Bake the ridges and rivet seams once.
let zinc
function sheet(){
  if(zinc)return zinc
  const n=256,albedo=new Uint8Array(n*n*4),relief=new Uint8Array(n*n*4)
  for(let i=0;i<n*n;i++){
    const u=i%n,v=i>>8,a=PI*u/8,b=PI*v/32
    const lap=v%64<2,grain=sin(i*435.52)*6
    const k=191+cos(a)*22+sin(b)*5+grain-(lap?24:0)
    albedo.set([k,k,k,255],4*i)
    const dx=.62*sin(a),dy=lap?.45:0,f=127/Math.hypot(dx,dy,1)
    relief.set([128+f*dx,128+f*dy,128+f,255],4*i)
  }
  function map(bytes){
    const t=new T.DataTexture(bytes,n,n)
    t.wrapS=t.wrapT=T.RepeatWrapping
    t.generateMipmaps=true
    t.minFilter=T.LinearMipmapLinearFilter
    t.magFilter=T.LinearFilter
    t.anisotropy=4
    t.needsUpdate=true
    return t
  }
  zinc=new T.MeshStandardMaterial({vertexColors:true,map:map(albedo),normalMap:map(relief),
    metalness:.39,roughness:.53,side:T.DoubleSide})
  return zinc
}

function batch(){
  const parts=new Map()
  function add(shape,tint,material=paint){
    const g=shape.index?shape.toNonIndexed():shape
    const c=new T.Color(tint),data=new Float32Array(g.attributes.position.count*3)
    for(let i=0;i<data.length;i+=3)c.toArray(data,i)
    g.setAttribute('color',new T.BufferAttribute(data,3))
    if(!parts.has(material))parts.set(material,[])
    parts.get(material).push(g)
  }
  function box(x,y,z,w,h,d,c,m){
    add(new T.BoxGeometry(w,h,d).translate(x,y,z),c,m)
  }
  function rod(a,b,r,c,top=r,segments=6){
    const from=new T.Vector3(...a),to=new T.Vector3(...b)
    const dir=to.clone().sub(from),mid=from.lerp(to,.5)
    const g=new T.CylinderGeometry(top,r,dir.length(),segments)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize()))
    add(g.translate(mid.x,mid.y,mid.z),c)
  }
  function build(name){
    const group=new T.Group()
    group.name=name
    for(const [material,pieces] of parts){
      const mesh=new T.Mesh(mergeGeometries(pieces),material)
      mesh.castShadow=mesh.receiveShadow=true
      if(material===insignia)mesh.name='airfield-livery'
      group.add(mesh)
    }
    return group
  }
  return {add,box,rod,build}
}

function apron(modern){
  const b=batch(),{box}=b,grit=finish('clay')
  // Recessed edge drains and separate concrete apron slabs.
  for(let i=0;i<5;i++)for(let j=0;j<3;j++)
    box(-1.78+i*.89,-.075,-1.62+j*.79,.885,.36,.785,
      [0xaba897,0xa29f8b,0xb6b1a3][(i+j)%3],grit)
  box(0,.045,.36,4.52,.113,.056,shadow)
  for(let i=0;i<31;i++)box(-2.2+i*.146,.104,.36,.027,.014,.067,silver)
  // Vary the wheel tracks on the first generation's dry grass strip.
  const grass=[0x999757,0xb2a568,0x928850,0xb9a367,0x898c50]
  for(let i=0;i<5;i++)box(0,-.045,.56+i*.25,5.25,.285,.25,modern?0x57595a:grass[i],grit)
  for(const s of [-1,1]){
    for(let i=0;i<6;i++)box(2.33*s,.107,.63+.182*i,.36,.014,.066,ivory)
    for(let i=0;i<7;i++){
      const x=-2.46+i*.82
      box(x,.119,1.06+s*.665,.075,.09,.075,steel)
      box(x,.18,1.06+s*.665,.068,.04,.068,i===0||i===6?signal:ivory)
    }
    if(modern)box(0,.104,1.06+s*.58,5.22,.012,.026,ivory)
  }
  for(let i=-3;i<=3;i++)box(i*.57,.108,1.06,.3,.019,.042,ivory)
  return b.build('airfield-apron')
}

function hangar(b,modern){
  const {box,rod,add}=b,roof=sheet(),concrete=finish('clay')
  const x=-.68,front=.14,back=-1.92
  const metal=modern?0x71858c:0x78826d,brick=modern?0xa9a89a:0xb67651
  box(x,.72,back,2.77,1.27,.1,brick,concrete)
  box(x,.71,-1.63,2.4,1.22,.04,shadow)
  box(x,.113,-.75,2.59,.015,1.72,0x555955,concrete)
  for(const s of [-1,1]){
    const u=x+s*1.315
    box(u,.44,-.89,.13,.69,2.03,brick,concrete)
    box(u,1.04,-.89,.11,.5,2.03,0x52686c,windows)
    for(let i=0;i<9;i++)box(u,1.03,-1.88+i*.247,.15,.57,.036,steel)
    for(const v of [.78,1.04,1.28])box(u,v,-.89,.16,.037,2.08,silver)
    for(let i=0;i<4;i++){
      const z=front-.66*i
      box(u,.72,z,.19,1.23,.084,steel)
      box(u,.23,z,.23,.25,.13,silver)
    }
    // Two partly retracted sliding leaves and their upper bearing rail.
    const leaf=x+s*1.043
    box(leaf,.69,front,.66,1.14,.08,metal,roof)
    for(const dx of [-.32,0,.32])box(leaf+dx,.69,.19,.021,1.14,.022,steel)
    box(leaf,.89,.212,.646,.13,.016,0xffffff,insignia)
    box(leaf,.21,.203,.64,.094,.024,steel)
    for(const dx of [-.225,.225])box(leaf+dx,1.22,.217,.067,.117,.05,shadow)
    box(x+s*.63,.132,-.68,.022,.012,1.58,amber)
  }
  // Segments use a common parametric curve for the curved skin, fascia and ribs.
  const arc=(i,z)=>[x-1.446*cos(i*PI/24),1.31+.692*sin(i*PI/24),z]
  const shell=new T.PlaneGeometry(1,1,24,1)
  for(let i=0;i<50;i++){
    const j=i%25
    shell.attributes.position.setXYZ(i,...arc(j,i<25?-2.02:.217))
    shell.attributes.uv.setXY(i,i<25?0:1.75,j/12)
  }
  shell.computeVertexNormals()
  add(shell,modern?0x9caab0:0x87958a,roof)
  for(const z of [.158,-1.965]){
    box(x,1.308,z,2.86,.105,.17,steel)
    const cap=new T.Shape()
    for(let i=0;i<=24;i++){
      const [u,v]=arc(i,z)
      if(!i)cap.moveTo(u,v)
      else cap.lineTo(u,v)
    }
    const panel=new T.ShapeGeometry(cap)
    if(z<0)panel.rotateY(PI).translate(2*x,0,0)
    add(panel.translate(0,0,z),metal)
    for(let i=0;i<24;i++)rod(arc(i,z),arc(i+1,z),.045,silver)
    const face=z+Math.sign(z)*.04
    box(x,1.533,face,2.17,.304,.056,0x42626a,windows)
    for(let i=-5;i<=5;i++)box(x+i*.216,1.531,face,.024,.337,.083,steel)
    box(x,1.53,face,2.18,.027,.086,silver)
    box(x,1.811,face,.69,.117,.054,0xffffff,insignia)
  }
  for(let i=0;i<4;i++){
    const z=-1.73+i*.535
    box(x,2.022,z,.39,.095,.361,steel)
    box(x,2.095,z,.49,.055,.41,silver)
  }
  for(const side of [-1,1]){
    const u=x+.965*side
    box(u,1.316,.28,.227,.098,.099,shadow)
    box(u,1.304,.333,.19,.066,.015,0xffdb94)
  }
}

function tower(b,modern){
  const {box,rod,add}=b,x=1.48,z=-.95,concrete=finish('clay')
  const wall=modern?0xb7b7ab:0xe0d4b8
  const top=modern?2.54:1.98
  box(x,.51,z,1.16,.83,1.27,wall,concrete)
  for(let i=0;i<3;i++)box(x+.599,.65,z-.38+i*.36,.035,.28,.266,0x445861,windows)
  box(x,.431,z+.65,.371,.66,.054,steel)
  box(x,.863,z+.71,.63,.057,.298,steel)
  for(const s of [-1,1])box(x+.42*s,.598,z+.642,.243,.281,.036,0x44636f,windows)
  const drum=(y,h,r1,r2,c,m)=>add(new T.CylinderGeometry(r2,r1,h,8).rotateY(PI/8).translate(x,y,z),c,m)
  drum((top+.85)/2,top-.85,.564,modern?.3:.497,wall,concrete)
  for(let i=0;i<(modern?3:2);i++){
    const r=modern?.55-.058*i:.567-.023*i
    drum(1.09+i*.39,.115,r,modern?.54-.058*i:r-.008,modern?steel:signal)
  }
  drum(top-.12,.217,.4,.742,steel)
  drum(top,.083,.786,.786,silver)
  drum(top+.09,.145,.55,.55,0xffffff,insignia)
  drum(top+.331,.36,.539,.647,modern?0x527b89:0x63848c,windows)
  drum(top+.552,.083,.71,.71,steel)
  drum(top+.63,.094,.695,modern?.57:.22,modern?ivory:0x736c60)
  for(let i=0;i<8;i++){
    const point=(k,r,y)=>[x+r*cos(k*PI/4+PI/8),y+top,z+r*sin(k*PI/4+PI/8)]
    rod(point(i,.54,.14),point(i,.657,.516),.018,silver)
    rod(point(i,.736,.028),point(i,.736,.23),.012,steel)
    rod(point(i,.736,.23),point(i+1,.736,.23),.015,silver)
  }
  if(modern){
    drum(top+.767,.21,.131,.115,steel)
    add(new T.SphereGeometry(.31,16,10).translate(x,top+1,z),ivory)
  }else{
    rod([x,top+.63,z],[x,top+1.22,z],.024,steel,.012)
    box(x,top+1.18,z,.59,.034,.034,silver)
    box(x,top+1.25,z,.063,.071,.063,signal)
  }
}

function fieldGear(b){
  const {rod,box}=b
  // Fabric tapers and sags towards the tail. Guy wires meet at the swivel.
  const x=-2.295,z=.416
  rod([x,0,z],[x,1.571,z],.026,steel,.016)
  for(const s of [-1,1])rod([x,1.55,z],[x+.168,1.53,z+s*.132],.009,steel)
  const end=i=>[x+.17+i*.159,1.53-.009*i*i,z+.067*i]
  for(let i=0;i<5;i++)rod(end(i),end(i+1),.138-i*.015,i%2?ivory:signal,.123-i*.015,12)
  for(let i=0;i<3;i++){
    const u=1.057+i*.43
    box(u,.242,-1.835,.51,.31,.361,steel)
    rod([u,.398,-1.83],[u,.61,-1.83],.136,i%2?amber:signal,.136,12)
    rod([u,.57,-1.83],[u,.586,-1.83],.145,silver,.145,12)
  }
}

function template(modern){
  const model=new T.Group(),body=batch(),gear=batch()
  hangar(body,modern)
  tower(body,modern)
  fieldGear(gear)
  model.add(apron(modern),body.build('airfield-buildings'),gear.build('airfield-signals'))
  model.userData.mountRadius=3.23
  return model
}

export function airfieldModel(team,epoch){
  const modern=epoch>=12
  if(!templates.has(modern))templates.set(modern,template(modern))
  const node=templates.get(modern).clone()
  if(!liveries.has(team)){
    const material=insignia.clone()
    material.color.set(team)
    liveries.set(team,material)
  }
  node.getObjectByName('airfield-livery').material=liveries.get(team)
  return node
}

export function airfieldProgress(node,progress){
  for(const [index,start,end] of [[0,0,.18],[1,.18,.89],[2,.89,1]]){
    const part=node.children[index]
    part.visible=progress>start
    part.scale.y=T.MathUtils.smoothstep(progress,start,end)
  }
}
