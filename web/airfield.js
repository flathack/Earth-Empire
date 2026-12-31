import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {finish} from './house.js'
import {runwayDimensions} from './construction.js'

// Revision one retains the short strip. The arched hangar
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

// The long runway stays inside the same 20 × 1.6 strip as the simulation.
// Put the overruns inside both thresholds and leave a light-free taxi exit.
const lamp=new T.MeshStandardMaterial({vertexColors:true,emissive:0xffe6aa,emissiveIntensity:.46})
function runway(b,modern){
  const {box,add}=b,grit=finish('clay'),z=1.06
  box(0,-.268,z,20,.664,1.6,0x645e4f,grit)
  const grass=[0x999757,0xb2a568,0x928850,0xb9a367,0x898c50]
  for(let i=0;i<20;i++){
    const x=i-9.5
    if(modern)box(x,.08,z,.999,.036,1.599,i===0||i===19?0x706d63:[0x525354,0x565758,0x545556][i%3],grit)
    else for(let j=0;j<5;j++)box(x,.08,z+(j-2)*.32,.999,.036,.32,grass[(j+(i%3===0?2:0))%5],grit)
  }
  // Taxi centreline from the hangar, curving into the eastbound lane.
  box(-.68,.125,.255,.029,.012,.51,amber)
  add(new T.RingGeometry(.535,.565,24,1,PI,PI/2).rotateX(-PI/2).translate(-.13,.124,.51),amber)
  for(const s of [-1,1]){
    for(let i=0;i<8;i++)box(s*8.54,.108,z+(i-3.5)*.148,.54,.014,.078,ivory)
    for(let i=0;i<2;i++){
      const dz=(i?1:-1)*.49
      box(s*6.17,.108,z+dz,.66,.014,.144,ivory)
      for(let j=0;j<3;j++)box(s*(4.67+j*.17),.108,z+dz,.092,.014,.13,ivory)
      for(let j=0;j<2;j++)add(new T.BoxGeometry(.61,.013,.047)
        .rotateY(s*(i?1:-1)*.83).translate(s*(9.26+.44*j),.108,z+dz*.46),amber)
    }
    // A row of recessed edge lights, red near each stopway.
    for(let i=-11;i<=11;i++){
      const x=i*.88
      if(s<0&&x> -1.6&&x<.3)continue
      box(x,.119,z+s*.739,.087,.055,.079,steel)
      box(x,.16,z+s*.739,.067,.037,.063,Math.abs(i)>10?signal:ivory,lamp)
    }
    if(modern){
      if(s>0)box(0,.108,z+.65,17.85,.012,.026,ivory)
      else for(const [x,w] of [[-5.22,7.4],[4.58,8.68]])box(x,.108,z-.65,w,.012,.026,ivory)
    }
    // 09 / 27, read from each approach. Segment order starts at the top.
    const digits=s<0?['abcdef','abcdfg']:['abdeg','abc']
    const bars=[[.274,0],[.137,.103],[-.137,.103],[-.274,0],[-.137,-.103],[.137,-.103],[0,0]]
    digits.forEach((digit,i)=>{
      for(const ch of digit){
        const [u,v]=bars[ch.charCodeAt(0)-97]
        box(s*(7.58-u),.109,z-s*(v+(i-.5)*.36),v?.27:.055,.013,v?.052:.254,ivory)
      }
    })
  }
  for(let i=-8;i<=8;i++)box(i*.82,.109,z,.46,.013,.041,ivory)
}

// Full-size slabs, paint and lamps are authored separately so the small
// apron, tower and taxiway keep their size on the continental map.
function continentalRunway({box,add},modern,aviation){
  const {length,width,center:z}=runwayDimensions(aviation)
  const half=length/2,edge=width/2,grit=finish('clay')
  box(0,-.268,z,length,.664,width,0x645e4f,grit)
  const concrete=[0x555759,0x545556,0x525354,0x585959]
  const grass=[0x999757,0xb2a568,0x928850,0xb9a367,0x898c50]
  for(let i=0;i<length/5;i++)for(let j=0;j<4;j++){
    const color=modern?concrete[(i*3+j)%4]:grass[(i+j*3)%5]
    box(i*5-half+2.5,.08,z+(j-1.5)*width/4,4.995,.036,width/4-.005,color,grit)
  }
  // Taxi from the door to a quarter-circle ending on the centreline.
  box(-.68,.125,(z-1.5)/2,.09,.012,z-1.5,amber)
  add(new T.RingGeometry(1.455,1.545,32,1,PI,PI/2).rotateX(-PI/2).translate(.82,.124,z-1.5),amber)
  for(const s of [-1,1]){
    for(let i=0;i<8;i++)box(s*(half-6),.108,z+(i-3.5)*.8,3,.014,.39,ivory)
    for(const side of [-1,1]){
      box(s*(half-18),.108,z+side*2.35,3.8,.014,.72,ivory)
      for(let j=0;j<3;j++)box(s*(half-25+j*.84),.108,z+side*2.35,.44,.014,.7,ivory)
      for(let j=0;j<2;j++)add(new T.BoxGeometry(2.6,.013,.17)
        .rotateY(s*side*.83).translate(s*(half-1.3-j*1.9),.108,z+side*.96),amber)
    }
    for(let x=-half+2;x<half;x+=4){
      if(s<0&&Math.abs(x)<3)continue
      box(x,.119,z+s*(edge-.23),.21,.055,.17,steel)
      box(x,.16,z+s*(edge-.23),.15,.048,.12,Math.abs(x)>half-5?signal:ivory,lamp)
    }
    if(modern){
      if(s>0)box(0,.108,z+edge-.56,length-9,.012,.12,ivory)
      else for(const side of [-1,1])box(side*(half-.5)/2,.108,z-edge+.56,half-8.5,.012,.12,ivory)
    }
  }
  for(let x=-half+15;x<=half-15;x+=5)box(x,.109,z,2.4,.013,.15,ivory)
}

function apron(modern,extended,aviation){
  const b=batch(),{box}=b,grit=finish('clay')
  // Recessed edge drains and separate concrete apron slabs.
  for(let i=0;i<5;i++)for(let j=0;j<3;j++)
    box(-1.78+i*.89,-.075,-1.62+j*.79,.885,.36,.785,
      [0xaba897,0xa29f8b,0xb6b1a3][(i+j)%3],grit)
  box(0,.045,.36,4.52,.113,.056,shadow)
  for(let i=0;i<31;i++)box(-2.2+i*.146,.104,.36,.027,.014,.067,silver)
  if(extended){
    if(aviation===4)continentalRunway(b,modern,aviation)
    else runway(b,modern)
    return b.build('airfield-apron')
  }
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
  const {rod,add}=b,roof=sheet(),concrete=finish('clay')
  // Add headroom below the rail. Keep the apron, roof curvature and
  // hardware above the doorway at their original dimensions.
  const lift=1.35
  const raised=y=>y+lift*T.MathUtils.clamp((y-.13)/1.1,0,1)
  function box(x,y,z,w,h,d,c,m){
    const low=raised(y-h/2),high=raised(y+h/2)
    b.box(x,(low+high)/2,z,w,high-low,d,c,m)
  }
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
  const arc=(i,z)=>[x-1.446*cos(i*PI/24),1.31+lift+.692*sin(i*PI/24),z]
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
  const top=modern?4.14:3.58
  box(x,1.31,z,1.36,2.43,1.27,wall,concrete)
  for(let i=0;i<3;i++)box(x+.69,1.65,z-.38+i*.36,.035,.68,.266,0x445861,windows)
  box(x,1.13,z+.65,.88,2.06,.054,steel)
  box(x,2.25,z+.71,1.1,.075,.298,steel)
  for(const s of [-1,1])box(x+.555*s,1.598,z+.642,.15,.55,.036,0x44636f,windows)
  const drum=(y,h,r1,r2,c,m)=>add(new T.CylinderGeometry(r2,r1,h,8).rotateY(PI/8).translate(x,y,z),c,m)
  drum((top+2.45)/2,top-2.45,.564,modern?.3:.497,wall,concrete)
  for(let i=0;i<(modern?3:2);i++){
    const r=modern?.55-.058*i:.567-.023*i
    drum(2.69+i*.39,.115,r,modern?.54-.058*i:r-.008,modern?steel:signal)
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

function fieldGear(b,extended){
  const {rod,box}=b
  // Fabric tapers and sags towards the tail. Guy wires meet at the swivel.
  const x=-2.295,z=extended?.14:.416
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

function template(modern,extended,aviation){
  const model=new T.Group(),body=batch(),gear=batch()
  hangar(body,modern)
  tower(body,modern)
  fieldGear(gear,extended)
  model.add(apron(modern,extended,aviation),body.build('airfield-buildings'),gear.build('airfield-signals'))
  model.userData.mountRadius=3.23
  return model
}

export function airfieldModel(team,epoch,extended=false,aviation=3){
  const modern=epoch>=12,key=Number(modern)+(extended?(aviation===4?4:2):0)
  if(!templates.has(key))templates.set(key,template(modern,extended,aviation))
  const node=templates.get(key).clone()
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

// Outline the union of the terminal clearance and the concrete strip.
// Local shape Y points north after the marker's -90° X rotation.
const outlines=new Map()
export function markAirfield(marker,aviation=3){
  if(!outlines.has(aviation)){
    const {length,width,center}=runwayDimensions(aviation)
    function boundary(path,pad){
      const r=3.2+pad,w=length/2+pad,top=width/2-center+pad,bottom=-center-width/2-pad
      const a=Math.asin(top/r),b=Math.asin(Math.max(-1,bottom/r))
      path.absarc(0,0,r,a,PI-a,false)
      path.lineTo(-w,top)
      path.lineTo(-w,bottom)
      if(bottom> -r)path.absarc(0,0,r,PI-b,2*PI+b,false)
      path.lineTo(w,bottom)
      path.lineTo(w,top)
      path.closePath()
      return path
    }
    const shape=boundary(new T.Shape(),.11)
    shape.holes.push(boundary(new T.Path(),.015))
    outlines.set(aviation,new T.ShapeGeometry(shape,32))
  }
  marker.geometry=outlines.get(aviation)
  marker.position.y=.145
  marker.scale.setScalar(1)
}
