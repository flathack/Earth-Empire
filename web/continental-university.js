import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {finish} from './house.js'
import {epochStyle} from './epoch-style.js'

// Reading hall with a rooftop astronomical instrument. The 25 cm walls
// enclose 7.5 × 4.5 m. Two 2.85 m reading bays flank the 1.8 m aisle.
const templates=new Map(),dyes=new Map()
const {PI,cos,sin}=Math,sides=[-1,1]
const metals=finish('clay').clone()
metals.metalness=.48
metals.roughness=.38
const glazing=finish('clay').clone()
glazing.roughness=.23
glazing.normalScale.set(.055,.055)
const brass=0xe6b258,ink=0x343338,parchment=0xffe6ad
function hall(style){
  const wall=[0xe2bf8e,0xb6ac97,0xb8664a,0xdedbd0][style]
  const trim=[0xf1d6a5,0xded2b7,0xe5cc9d,0xc0caca][style]
  const frame=[0x80502f,0x563325,0x363f41,0x475462][style]
  const roof=[0xcb7041,0x48576c,0x477468,0x95afb5][style]
  const base=[0x967758,0x80776e,0x8c8275,0x666d71][style]
  const glass=[0x291e17,0x273337,0x254558,0x2d5368][style]
  const root=new T.Group(),parts=new Map()
  root.userData.roofBase=3.48
  let phase=0,seed=421
  function add(g,x,y,z,tint,material='clay'){
    const key=phase+':'+material
    if(!parts.has(key))parts.set(key,[])
    const color=new T.Color(tint)
    seed=seed*16807%2147483647
    color.multiplyScalar(.88+.21*seed/2147483647)
    const rgb=new Float32Array(g.attributes.position.count*3)
    for(let i=0;i<rgb.length;i+=3)color.toArray(rgb,i)
    g.setAttribute('color',new T.BufferAttribute(rgb,3))
    g.translate(x,y,z)
    parts.get(key).push(g.index?g.toNonIndexed():g)
  }
  function box(x,y,z,w,h,d,tint,material,roll=0,pitch=0){
    const g=new T.BoxGeometry(w,h,d)
    const {uv,normal}=g.attributes
    for(let i=0;i<uv.count;i++){
      const u=uv.getX(i)*(normal.getX(i)?d:w),v=uv.getY(i)*(normal.getY(i)?d:h)
      if(material==='wood'&&w>h)uv.setXY(i,v,u)
      else uv.setXY(i,u,v)
    }
    add(g.rotateZ(roll).rotateX(pitch),x,y,z,tint,material)
  }
  function drum(y,r,h,tint,material='clay',n=24,top=r){
    add(new T.CylinderGeometry(top,r,h,n).rotateY(PI/n),0,y,0,tint,material)
  }
  box(0,.06,0,8,.16,5,base)
  box(0,.06,2.75,2.4,.16,.5,trim)
  for(const s of sides){
    for(let i=0;i<10;i++)box(4*s,.19,(i-4.5)*.49,.12,.34,.48,base)
    for(let i=0;i<16;i++){
      const x=(i-7.5)*.5
      if(s>0&&Math.abs(x)<1.1)continue
      box(x,.19,s*2.5,.49,.34,.12,base)
    }
  }
  phase=1
  box(0,1.81,-2.375,8,3.34,.25,wall)
  box(0,2.91,2.375,1.8,1.14,.25,wall)
  for(const s of sides){
    box(s*3.875,1.81,0,.25,3.34,4.5,wall)
    box(s*2.45,1.81,2.375,3.1,3.34,.25,wall)
    for(const k of sides){
      // A paired window with a masonry sill, mullions and a recessed fanlight.
      const x=2.65*s
      box(x,1.69,2.52*k,1.64,1.68,.06,glass,'glass')
      for(let j=-2;j<=2;j++)box(x+j*.409,1.69,2.58*k,.055,1.67,.074,frame,'wood')
      for(const y of [1.32,2.17])box(x,y,2.576*k,1.67,.044,.08,frame,'wood')
      for(const sign of sides)box(x+.87*sign,1.69,2.57*k,.115,1.76,.18,trim)
      box(x,.83,2.57*k,2.01,.115,.33,trim)
      if(style===1||style===2){
        add(new T.CircleGeometry(.82,18,0,PI).scale(1,.73,1),x,2.52,2.556*k,glass,'glass')
        add(new T.TorusGeometry(.869,.09,6,16,PI).scale(1,.73,1),x,2.52,2.59*k,trim)
        for(let i=-2;i<=2;i++){
          const a=i*PI/6
          box(x+.41*sin(a),2.52+.30*cos(a),2.593*k,.039,Math.hypot(.82*sin(a),.60*cos(a)),.046,frame,'wood',-Math.atan2(.82*sin(a),.60*cos(a)))
        }
      }
      box(x,2.54,2.58*k,1.84,.086,.2,trim)
      for(let i=0;i<9;i++)box(s*3.91,.54+.326*i,k*2.425,i%2?.28:.49,.307,i%2?.49:.28,trim)
      const z=1.09*k
      box(s*4.02,1.78,z,.06,1.84,1.54,glass,'glass')
      for(let j=-2;j<=2;j++)box(s*4.07,1.78,z+j*.38,.09,1.86,.049,frame,'wood')
      for(const y of [.82,2.74])box(s*4.06,y,z,.22,.11,1.84,trim)
      for(const y of [1.39,2.18])box(s*4.07,y,z,.08,.048,1.56,frame,'wood')
    }
    // Carved columns, paired standards and brass-bound leaves.
    const x=1.17*s
    if(style===0||style===1)add(new T.CylinderGeometry(.123,.167,2.84,12),x,1.78,2.77,trim)
    else box(x,1.78,2.77,.27,2.84,.27,trim)
    for(const y of [.23,3.18])box(x,y,2.77,.46,.24,.46,trim)
    for(const y of [.39,3.04])box(x,y,2.77,.39,.092,.39,base)
    box(1.575*s,2.20,2.68,.31,1.58,.04,0xffffff,'team')
    for(const y of [2.94,1.54])box(1.575*s,y,2.71,.32,.052,.04,brass,'metal')
    box(1.575*s,3.025,2.59,.48,.06,.27,base)
    for(let i=0;i<6;i++)box(s*(.075+.15*i),1.24,2.5,.15,2.2,.1,style===3?frame:0x825131,'door')
    for(const y of [.36,1.74,2.14])box(.45*s,y,2.567,.86,.06,.026,ink,'metal')
    add(new T.TorusGeometry(.08,.017,6,12),s*.17,1.18,2.61,brass,'metal')
    box(.17*s,1.26,2.58,.07,.07,.088,brass,'metal')
    box(.47*s,1.93,2.555,.69,.27,.026,glass,'glass')
  }
  box(0,2.42,2.65,2.36,.16,.39,trim)
  box(0,2.84,2.56,1.91,.65,.14,frame,'wood')
  // An open book in relief above the single entrance.
  for(const s of sides){
    box(.31*s,2.8,2.659,.64,.41,.06,brass,'metal',s*.14)
    box(.30*s,2.83,2.693,.57,.34,.044,parchment,'wood',s*.14)
    for(let j=0;j<3;j++)box(.31*s,2.75+j*.08,2.719,.43,.018,.02,base,'wood',s*.14)
  }
  box(0,3.33,2.78,3.55,.18,.79,trim)
  box(0,3.43,0,8.34,.18,5.4,base)
  phase=2
  box(0,3.55,0,8.58,.14,5.63,trim)
  for(const s of sides){
    box(0,3.55,s*2.82,8.5,.094,.035,0xffffff,'team')
    box(s*4.29,3.55,0,.035,.094,5.62,0xffffff,'team')
  }
  if(style<2){
    // Long pitched roof with individual sheet seams and opposed gables.
    const rise=style===0?1.09:1.75,run=2.85
    const pitch=Math.atan(rise/run),length=Math.hypot(run,rise)
    for(const s of sides){
      const shape=new T.Shape()
      shape.moveTo(-run,0)
      shape.lineTo(0,rise)
      shape.lineTo(run,0)
      shape.closePath()
      add(new T.ShapeGeometry(shape).rotateY(PI/2),s*4.07,3.61,0,wall)
      for(let i=0;i<7;i++){
        const f=(i+.5)/7
        box(0,3.61+(1-f)*rise,run*f*s,8.66,.102,length/7+.032,roof,'clay',0,s*pitch)
      }
      for(let i=-12;i<=12;i++)box(.358*i,3.676+rise*.5,run*s/2,.055,.064,length+.04,style===0?0xda925b:0x777e84,'clay',0,s*pitch)
    }
    box(0,3.63+rise,0,8.78,.175,.21,trim)
    const deck=3.61+rise
    drum(deck-.11,.83,.63,trim,'clay',8)
    drum(deck+.22,.925,.14,base,'clay',8)
    drum(deck+.43,.39,.29,frame,'wood',8,.25)
    const center=deck+1.29
    // Meridian, equator and inclined ecliptic of the armillary sphere.
    for(const [r,a,b] of [[.72,0,0],[.66,.3,PI/2],[.62,PI/2,0],[.53,1.21,.56]])
      add(new T.TorusGeometry(r,.039,6,28).rotateX(a).rotateY(b),0,center,0,brass,'metal')
    add(new T.CylinderGeometry(.04,.04,1.59,8),0,center,0,base,'metal')
    add(new T.SphereGeometry(.205,12,8),0,center,0,brass,'metal')
  }else{
    // Segmented copper or anodised aluminium observatory. A recessed
    // viewing slit runs across the crown between the two sliding halves.
    for(const s of sides){
      box(0,3.75,2.62*s,8.34,.29,.12,wall)
      box(4.09*s,3.75,0,.16,.29,5.16,wall)
      box(s*3.03,3.74,0,1.31,.24,3.65,frame,'metal')
      for(let i=0;i<5;i++)box(s*3.03,3.875,(i-2)*.705,1.24,.05,.67,glass,'glass')
      for(const dx of [-.61,0,.61])box(s*3.03+dx,3.92,0,.04,.05,3.58,trim,'metal')
    }
    drum(4,1.94,.76,wall)
    for(const y of [3.7,4.28])drum(y,2,.14,base)
    drum(4.39,2.04,.115,brass,'metal')
    for(const s of sides){
      const shell=new T.SphereGeometry(1.93,24,10,0,PI,0,PI/2).rotateY(s*PI/2)
      add(shell,.118*s,4.43,0,roof,'metal')
      add(new T.TorusGeometry(1.93,.042,6,30,PI).rotateY(PI/2),.118*s,4.43,0,base,'metal')
    }
    add(new T.SphereGeometry(1.82,24,10,0,PI*2,0,PI/2),0,4.43,0,ink,'metal')
  }
  for(const [key,batch] of parts){
    const [stage,kind]=key.split(':')
    const material=kind==='metal'?metals:kind==='glass'?glazing:finish(kind==='clay'?'clay':'wood')
    const mesh=new T.Mesh(mergeGeometries(batch),material)
    mesh.userData.phase=Number(stage)
    mesh.name='university-'+kind+(kind==='clay'||kind==='metal'||kind==='glass'?'-'+stage:'')
    mesh.castShadow=mesh.receiveShadow=true
    root.add(mesh)
  }
  return root
}

export function continentalUniversity(team,epoch=3){
  const style=epochStyle(epoch)
  if(!templates.has(style))templates.set(style,hall(style))
  if(!dyes.has(team)){
    const cloth=finish('wood').clone()
    cloth.color.set(team)
    dyes.set(team,cloth)
  }
  const building=templates.get(style).clone()
  for(const mesh of building.children)if(mesh.name==='university-team')mesh.material=dyes.get(team)
  return building
}
