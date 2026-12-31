import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {epochStyle} from './epoch-style.js'

const {PI, sin, cos} = Math
const cache = new Map()
const detailMaterial=new T.MeshStandardMaterial({vertexColors:true,roughness:.86})
function generator(seed) {
  return () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296
}

// Tileable variations in fibre colour, cut ends and surface relief.
function material(reeds) {
  const size=256, pixels=new Uint8Array(size*size*4), rand=generator(208)
  const fibres=Array.from({length:size},()=>rand())
  for(let y=0;y<size;y++) for(let x=0;x<size;x++){
    const u=x*2*PI/size,v=y*2*PI/size
    const strand=fibres[(x+Math.round(1.7*sin(v)+sin(v*3+sin(u*6))))&255]
    const grain=reeds ? .55*strand+.24*rand()+.21*(.5+.5*sin(u*13+sin(v))) :
      .51*rand()+.18*strand+.17*(.5+.5*sin(u*5+sin(v*8)))+.14*(.5+.5*cos(u*21+v*15))
    const shade=Math.round(87+167*grain)
    pixels.set([shade,shade,shade,255],(y*size+x)*4)
  }
  const map=new T.DataTexture(pixels,size,size)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.anisotropy=4
  map.needsUpdate=true
  return new T.MeshStandardMaterial({vertexColors:true,map,bumpMap:map,bumpScale:reeds ? .026 : .012,
    roughness:.92,side:T.DoubleSide})
}

function add(group,geo,mat,name) {
  const mesh=new T.Mesh(geo,mat)
  mesh.castShadow=mesh.receiveShadow=true
  if(name)mesh.name=name
  group.add(mesh)
}

const granaryStyles=[
  {base:0x6a462c,wall:0xe5bd85,post:0x72583e,foot:0xa89b80,rib:0x765135,hoop:0x67452a,doorA:0x93633b,doorB:0x654127,doorC:0x694729,latch:0x382a1b,step:0x745132,roof:0xd1a458,trim:0xa07442,cap:0x9e7139,capTop:0x624329,iron:0x4b5356,solar:0x1f394b},
  {base:0x6b635b,wall:0xbfb7a6,post:0x69635c,foot:0x999184,rib:0x7d766b,hoop:0x4d4a44,doorA:0x5e4735,doorB:0x4a3729,doorC:0x4f3b2c,latch:0x2f2a24,step:0x5a5045,roof:0x555b5f,trim:0x3f4448,cap:0x4b5155,capTop:0x34393c,iron:0x4b5356,solar:0x1f394b},
  {base:0x6e5445,wall:0xa85f46,post:0x4d5255,foot:0x777d7e,rib:0x4a4f51,hoop:0x3f4548,doorA:0x5b4032,doorB:0x493329,doorC:0x4e372c,latch:0x2f3436,step:0x4d423a,roof:0x59696d,trim:0x3d484b,cap:0x4b585c,capTop:0x30383b,iron:0x4b5356,solar:0x1f394b},
  {base:0x899394,wall:0xd4d8d5,post:0x778184,foot:0xaab2b0,rib:0x6c7779,hoop:0x5b6668,doorA:0x505d62,doorB:0x3e494d,doorC:0x454f53,latch:0x2a3336,step:0x6b7475,roof:0x5e7d8b,trim:0x3f555f,cap:0x4f6b77,capTop:0x334750,iron:0x687478,solar:0x1f394b},
]

function granary(style=0){
  const p=granaryStyles[style]
  const group=new T.Group(), rand=generator(934), wood=[], straw=[]
  let roofLift=0
  function part(geometry,color,x,y,z,rotation=0,roof=false){
    geometry.rotateY(rotation).translate(x,y+roofLift,z)
    const rgb=[],c=new T.Color(color).multiplyScalar(.84+.27*rand())
    const {position,uv}=geometry.attributes
    for(let i=0;i<position.count;i++){
      const shade=.91+.16*rand()
      rgb.push(c.r*shade,c.g*shade,c.b*shade)
      if(roof)uv.setXY(i,uv.getX(i)*8,uv.getY(i)*.56)
    }
    geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    const batch=roof ? straw : wood
    batch.push(geometry.index ? geometry.toNonIndexed() : geometry)
  }
  function round(x,y,z,top,base,h,color,segments=12,roof=false) {
    part(new T.CylinderGeometry(top,base,h,segments),color,x,y,z,0,roof)
  }
  function beam(x,y,z,w,h,d,angle,color){
    part(new T.BoxGeometry(w,h,d),color,x,y,z,angle)
  }

  // Elevated clay-lined bin on staddles, with a timber lip and lashing hoops.
  if(style===3)round(0,.14,0,1.21,1.24,.28,p.base,40)
  round(0,.25,0,1.18,1.14,.14,p.base,40)
  round(0,1.59,0,1.08,1.14,2.57,p.wall,40)
  for(let i=0;i<18;i++){
    const a=2*PI*i/18,x=sin(a),z=cos(a)
    if(i%2===0&&style!==3){
      round(.93*x,.065,.93*z,.115,.147,.175,p.post,8)
      round(.93*x,.16,.93*z,.22,.21,.076,p.foot,9)
    }
    if(i>1&&i<17)round(1.118*x,1.56,1.118*z,.038,.045,2.52,p.rib,7)
  }
  for(const y of [.38,.44,2.56,2.62])round(0,y,0,1.172,1.172,.043,p.hoop,48)
  // Recessed planks sit in front of the hoops, between the two jambs.
  beam(0,1.38,1.085,1.14,2.12,.18,0,p.doorB)
  for(let i=0;i<8;i++)beam((i-3.5)*.12,1.38,1.19,.115,2.12,.04,0,p.doorA)
  for(const x of [-.53,.53])beam(x,1.38,1.14,.1,2.12,.21,0,p.doorB)
  beam(0,2.49,1.145,1.22,.1,.22,0,p.doorB)
  for(const y of [.57,2.18]){
    beam(0,y,1.23,.94,.085,.044,0,p.doorC)
    for(const x of [-.39,-.18,.18,.39])round(x,y,1.256,.014,.014,.044,p.latch,8)
  }
  beam(.23,1.31,1.23,.28,.072,.054,0,p.latch)
  beam(0,.16,1.209,1.06,.32,.282,0,p.step)
  beam(0,.08,1.452,.98,.16,.204,0,p.step)

  roofLift=1.14
  if(style===3){
    // Modern concrete silo with smooth metal cap, vent, antenna and rooftop solar panel.
    round(0,2.0,0,.16,1.52,.56,p.roof,48,true)
    round(0,2.3,0,.12,.17,.1,p.cap,24,true)
    round(0,2.52,0,.09,.12,.32,p.cap,16)
    round(0,2.7,0,.16,.14,.06,p.trim,16)
    part(new T.BoxGeometry(.55,.045,.4).rotateX(.4),p.solar,.08,2.39,.78)
    for(const dx of [-.18,0,.18])part(new T.BoxGeometry(.025,.025,.43).rotateX(.4),p.iron,.08+dx,2.415,.78)
    part(new T.CylinderGeometry(.016,.024,1.1,8),p.trim,0,2.8,0)
    for(const y of [3.02,3.2])part(new T.BoxGeometry(.34,.028,.028),p.trim,0,y,0)
    part(new T.SphereGeometry(.045,8,6),p.trim,0,3.37,0)
  }else{
    // Overlapping bundles leave uneven eaves around the lower rim.
    for(let i=0;i<5;i++){
      const base=1.575-i*.31,top=base-.38,y=1.69+i*.24
      const g=new T.CylinderGeometry(Math.max(.036,top),base,.34,112)
      const {position}=g.attributes
      for(let j=0;j<position.count;j++){
        const a=Math.atan2(position.getX(j),position.getZ(j))
        const scale=1+.016*sin(a*22)+.014*cos(a*37)
        position.setXYZ(j,position.getX(j)*scale,position.getY(j)+.026*sin(a*13)+.012*cos(a*41),position.getZ(j)*scale)
      }
      g.computeVertexNormals()
      part(g,p.roof,0,y,0,i*.7,true)
    }
    for(let i=0;i<96;i++){
      const a=2*PI*i/96
      const radius=1.473+.018*sin(a*22)+.014*cos(a*37)
      part(new T.CylinderGeometry(.019,.028,.154,5).rotateX(-.76),p.trim,
        radius*sin(a),1.526+.023*sin(a*13)+.014*cos(a*41),radius*cos(a),a)
    }
    round(0,2.88,0,.074,.148,.31,p.cap,14,true)
    round(0,2.9,0,.12,.12,.045,p.capTop,16)
    if(style===1){
      // Medieval stone buttresses and a taller iron finial over slate roofing.
      for(let i=0;i<8;i++){
        const a=(i+.5)*PI/4+(i===0?.19:i===7?-.19:0),x=1.27*sin(a),z=1.27*cos(a)
        part(new T.BoxGeometry(.18,2.48,.25).rotateY(a),p.base,x,1.24-roofLift,z)
        part(new T.BoxGeometry(.22,.12,.29).rotateY(a),p.foot,x,2.54-roofLift,z)
      }
      part(new T.CylinderGeometry(.018,.032,.42,8),p.iron,0,3.22,0)
      part(new T.SphereGeometry(.06,8,6),p.trim,0,3.45,0)
    }else if(style===2){
      // Industrial brick silo with an external iron vent stack and ladder.
      const sx=1.16,sz=-.72
      part(new T.CylinderGeometry(.095,.13,3.55+roofLift,10),p.iron,sx,(3.55-roofLift)/2,sz)
      for(const y of [1.25,2.2,3.05])round(sx,y,sz,.135,.135,.065,p.hoop,12)
      round(sx,3.58,sz,.16,.13,.08,p.capTop,12)
      round(sx,3.66,sz,.05,.16,.08,p.trim,10)
      // Side ladder, clear of the doorway and terminating at the eaves.
      roofLift=0
      for(const z of [-.19,.19]){
        round(-1.28,1.405,z,.021,.021,2.53,p.trim,8)
        for(const y of [.42,2.43])beam(-1.17,y,z,.24,.036,.036,0,p.iron)
      }
      for(let y=.25;y<2.6;y+=.28)beam(-1.28,y,0,.044,.035,.42,0,p.trim)
    }
  }
  add(group,mergeGeometries(wood),material(false))
  add(group,mergeGeometries(straw),material(true))
  return group
}

const fieldStyles=[
  {soil:0x805436,base:0x615121,stalk:0xb8a34d,grain:0xe4b65b,height:1,wood:0x604a36,woodDark:0x453526,straw:0xc7a45c,metal:0x4b5356,panel:0x1f394b,pipe:0x557785,leaf:0x5f9b54,leafDark:0x355a32,brick:0x8b5a42},
  {soil:0x6d4c36,base:0x525124,stalk:0xa99b55,grain:0xd6b45e,height:.95,wood:0x5c4532,woodDark:0x3e2f23,straw:0xc7a45c,metal:0x4b5356,panel:0x1f394b,pipe:0x557785,leaf:0x5f9b54,leafDark:0x355a32,brick:0x8b5a42},
  {soil:0x6c4730,base:0x495a2d,stalk:0xb2a04b,grain:0xe8bf60,height:1.08,wood:0x64503c,woodDark:0x403329,straw:0xc7a45c,metal:0x4b5356,panel:0x1f394b,pipe:0x557785,leaf:0x5f9b54,leafDark:0x355a32,brick:0x8b5a42},
  {soil:0x4d4036,base:0x355a32,stalk:0x5f9b54,grain:0x8bbd66,height:.82,wood:0x6d7577,woodDark:0x4a5355,straw:0xc7a45c,metal:0x8a979b,panel:0x1f394b,pipe:0x557785,leaf:0x5f9b54,leafDark:0x355a32,brick:0x8b5a42},
]

function field(style=0){
  const p=fieldStyles[style]
  const group=new T.Group(),rand=generator(802)
  const soil=new T.PlaneGeometry(3.2,3.2,88,26).rotateX(-PI/2)
  const earth=[],pos=soil.attributes.position
  for(let i=0;i<pos.count;i++){
    // Round off the corners while retaining the furrows across the plot.
    const u=pos.getX(i)/1.6,v=pos.getZ(i)/1.6
    pos.setX(i,1.62*u*Math.sqrt(1-v*v/2))
    pos.setZ(i,1.62*v*Math.sqrt(1-u*u/2))
    const ridge=.5+.5*cos(2*PI*pos.getX(i)/.14+PI)
    const y=.013+.044*ridge+rand()*.015
    pos.setY(i,y)
    const c=new T.Color(p.soil).multiplyScalar(.51+.45*ridge+.26*rand())
    earth.push(c.r,c.g,c.b)
    soil.attributes.uv.setXY(i,pos.getX(i),pos.getZ(i))
  }
  soil.setAttribute('color',new T.Float32BufferAttribute(earth,3))
  soil.computeVertexNormals()
  add(group,soil,material(false))

  const positions=[],colors=[],indices=[]
  function blade(x,z,w,a,levels){
    const dx=w*cos(a),dz=w*sin(a)
    for(let j=0;j<levels.length;j++){
      const [y,lean,width,color]=levels[j],n=positions.length/3
      for(const s of [-1,1]){
        positions.push(x+lean*sin(a)+s*dx*width,y,z-lean*cos(a)+s*dz*width)
        colors.push(color.r,color.g,color.b)
      }
      if(j>0)indices.push(n-2,n-1,n,n-1,n+1,n)
    }
  }
  for(let i=0;i<22;i++)for(let j=0;j<82;j++){
    const x=(i-10.5)*.14+(rand()-.5)*.055,z=(j-40.5)*.037+(rand()-.5)*.03
    // Workers finish within 0.5 m of the centre. Allow for leaning leaves.
    const radius=Math.hypot(x,z)
    if(radius>1.49||radius<.86||Math.abs(x)<.46)continue
    const a=rand()*2*PI,h=(.57+.23*rand()+.08*sin(x*3+z*2))*p.height
    const base=new T.Color(p.base), stalk=new T.Color(p.stalk).multiplyScalar(.65+.45*rand())
    const grain=new T.Color(p.grain).multiplyScalar(.65+.51*rand())
    blade(x,z,.009,a,[[.022,0,1,base],[h*.52,.012,.82,stalk],[h,.052,.57,stalk]])
    blade(x,z,.018,a+1.6,[[.06,0,.6,base],[h*.58,.039,1,stalk],[h*.77,.131,0,grain]])
    blade(x,z,.015,a-1.6,[[.14,0,.51,base],[h*.63,.04,1,stalk],[h*.91,.115,0,stalk]])
    const u=x+.052*sin(a),v=z-.052*cos(a)
    for(const angle of [a,a+PI*.5])
      blade(u,v,.021,angle,[[h-.01,0,.37,stalk],[h+.054,0,1,grain],[h+.119,0,.72,grain],[h+.16,0,0,grain]])
  }
  const crop=new T.BufferGeometry()
  crop.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  crop.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  crop.setIndex(indices)
  crop.computeVertexNormals()
  add(group,crop,new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.83,vertexColors:true}))

  if(style!==0){
    const details=[]
    const tint=(geometry,color)=>{
      const g=geometry.index?geometry.toNonIndexed():geometry
      const c=new T.Color(color),rgb=[]
      for(let i=0;i<g.attributes.position.count;i++)rgb.push(c.r,c.g,c.b)
      g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
      return g
    }
    const box=(x,y,z,w,h,d,color,rotation=[0,0,0])=>{
      const g=tint(new T.BoxGeometry(w,h,d),color)
      g.rotateX(rotation[0]);g.rotateY(rotation[1]);g.rotateZ(rotation[2])
      details.push(g.translate(x,y,z))
    }
    const cyl=(x,y,z,top,bottom,h,color,segments=8,rotation=[0,0,0])=>{
      const g=tint(new T.CylinderGeometry(top,bottom,h,segments),color)
      g.rotateX(rotation[0]);g.rotateY(rotation[1]);g.rotateZ(rotation[2])
      details.push(g.translate(x,y,z))
    }
    const bar=(a,b,r,color)=>{
      const from=new T.Vector3(...a),to=new T.Vector3(...b),d=to.clone().sub(from)
      const g=tint(new T.CylinderGeometry(r*.9,r,d.length(),6),color)
      g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.normalize()))
      details.push(g.translate(...from.lerp(to,.5).toArray()))
    }
    if(style===1){
      // Medieval timber fence and a straw scarecrow.
      for(const side of [-1,1])for(const end of [-1,1]){
        let last
        for(const angle of [.31,.77,1.23]){
          const x=side*1.56*sin(angle),z=end*1.56*cos(angle)
          box(x,.34,z,.075,.68,.075,p.woodDark)
          if(last)for(const y of [.27,.55])bar([last.x,y,last.z],[x,y,z],.033,p.wood)
          last={x,z}
        }
      }
      const sx=-.94,sz=-.68
      cyl(sx,.66,sz,.035,.045,1.28,p.woodDark)
      box(sx,1.06,sz,.78,.065,.06,p.wood)
      box(sx,1.12,sz,.32,.38,.07,p.brick)
      cyl(sx,1.37,sz,.14,.13,.24,p.straw,10)
      cyl(sx,1.51,sz,.18,.06,.12,p.woodDark,10)
      box(sx,1.58,sz,.26,.025,.26,p.woodDark)
    }else if(style===2){
      // Industrial farm wind pump with lattice tower, wheel and vane.
      const wx=.91,wz=-.69,top=2.16
      for(const sx of [-1,1])for(const sz of [-1,1])
        bar([wx+sx*.26,.04,wz+sz*.26],[wx+sx*.1,top,wz+sz*.1],.035,p.woodDark)
      for(const y of [.58,1.12]){
        const hw=.1+(.26-.1)*(1-y/top)
        for(const side of [-1,1]){
          bar([wx-hw,y,wz+side*hw],[wx+hw,y,wz+side*hw],.025,p.metal)
          bar([wx+side*hw,y,wz-hw],[wx+side*hw,y,wz+hw],.025,p.metal)
        }
      }
      box(wx,top+.04,wz,.28,.08,.28,p.metal)
      const wy=top+.36
      const ring=tint(new T.TorusGeometry(.31,.025,6,20),p.metal)
      details.push(ring.translate(wx,wy,wz+.08))
      for(let i=0;i<8;i++){
        const angle=i*PI/4
        const blade=tint(new T.BoxGeometry(.06,.27,.028).translate(0,.18,0).rotateZ(angle),p.wood)
        details.push(blade.translate(wx,wy,wz+.08))
      }
      const hub=tint(new T.CylinderGeometry(.055,.055,.11,10).rotateX(PI/2),p.metal)
      details.push(hub.translate(wx,wy,wz+.08))
      bar([wx,wy,wz-.24],[wx-.22,wy-.02,wz-.62],.026,p.metal)
      box(wx-.26,wy-.02,wz-.65,.3,.24,.035,p.panel)
    }else{
      // Modern irrigated field with overhead sprinkler line and solar sensor mast.
      const x=.96,y=1.21
      cyl(x,y,0,.038,.038,2.32,p.pipe,10,[PI/2,0,0])
      for(const z of [-1.13,1.13])cyl(x,y*.5,z,.045,.05,y,p.metal,8)
      for(const z of [-1.08,-.54,0,.54,1.08]){
        cyl(x,y-.06,z,.022,.022,.16,p.metal,6)
        cyl(x,y-.16,z,.055,.03,.065,p.panel,8)
      }
      const mx=-.93,mz=-.72
      cyl(mx,.72,mz,.03,.045,1.44,p.metal,8)
      box(mx+.1,1.47,mz,.62,.045,.44,p.panel,[.34,0,0])
      for(const dz of [-.16,0,.16]){
        box(mx+.1,1.49,mz+dz,.64,.025,.03,p.woodDark,[.34,0,0])
      }
      box(mx,.14,mz,.24,.26,.2,p.metal)
      box(mx,1.04,mz,.2,.26,.035,p.panel)
      cyl(mx,1.64,mz,.018,.03,.5,p.metal,6)
      box(mx,1.84,mz,.26,.03,.03,p.metal)
    }
    const mesh=new T.Mesh(mergeGeometries(details),detailMaterial)
    mesh.name='detail'
    mesh.castShadow=mesh.receiveShadow=true
    group.add(mesh)
  }
  return group
}

export function farmModel(type,epoch=3) {
  if(type!=='granary' && type!=='farm')throw new Error('Unsupported farm model')
  const style=epochStyle(epoch),key=type+'-'+style
  if(!cache.has(key))cache.set(key,type==='granary'?granary(style):field(style))
  return cache.get(key).clone()
}
