import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {epochStyle} from './epoch-style.js'
import {finish} from './house.js'

// A small hall on a common 8 × 5 m stone platform. Two banks of three
// 2.4 m benches fit beside the 1.8 m aisle. The rear bay is for the altar.
const halls=new Map(),dyes=new Map()
const {PI,sin,cos}=Math
const sides=[-1,1]
const bronze=0xba873d,gilt=0xedbf65,oak=0x774827,dark=0x393631,glass=0x234451
function hall(style){
  const stone=[0xe1b77d,0xc0ad8e,0xe2d6be,0xeaeae1][style]
  const wall=[0xca925b,0x948778,0xa16349,0xc6c7bd][style]
  const cap=[0xa45530,0x475159,0x488075,0x59696f][style]
  const parts={clay:[],wood:[],door:[],metal:[],team:[]}
  let seed=1209
  function add(g,x,y,z,c,kind='clay'){
    g.translate(x,y,z)
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    const color=new T.Color(c).multiplyScalar(.89+.2*seed/4294967296)
    const rgb=new Float32Array(g.attributes.position.count*3)
    for(let i=0;i<rgb.length;i+=3)color.toArray(rgb,i)
    g.setAttribute('color',new T.BufferAttribute(rgb,3))
    parts[kind].push(g.index?g.toNonIndexed():g)
  }
  function box(x,y,z,w,h,d,c,kind,roll=0){
    const g=new T.BoxGeometry(w,h,d)
    const {uv,normal}=g.attributes
    for(let i=0;i<uv.count;i++)
      uv.setXY(i,uv.getX(i)*(normal.getX(i)?d:w),uv.getY(i)*(normal.getY(i)?d:h))
    add(g.rotateZ(roll),x,y,z,c,kind)
  }
  function round(x,y,z,top,base,h,c,n=16,kind='clay'){
    add(new T.CylinderGeometry(top,base,h,n).rotateY(PI/n),x,y,z,c,kind)
  }
  // Sunburst in relief, repeated on the bronze doors and the upper facade.
  function sun(x,y,z,r){
    add(new T.CylinderGeometry(r*.55,r*.55,.07,24).rotateX(PI/2),x,y,z,bronze,'metal')
    add(new T.SphereGeometry(r*.4,12,6).scale(1,1,.4),x,y,z+.03,gilt,'metal')
    for(let i=0;i<12;i++){
      const a=i*PI/6
      box(x-.8*r*sin(a),y+.8*r*cos(a),z,.105*r,.38*r,.058,gilt,'metal',a)
    }
  }
  const height=[3.51,3.8,3.66,3.4][style]
  const h=height-.14
  box(0,.07,0,8,.14,5,stone)
  box(0,.07,2.75,2.54,.14,.5,stone)
  box(0,.14+h/2,-2.375,8,h,.25,wall)
  box(0,2.34+(height-2.34)/2,2.375,1.8,height-2.34,.25,wall)
  for(const s of sides){
    box(s*3.875,.14+h/2,0,.25,h,4.5,wall)
    box(s*2.45,.14+h/2,2.375,3.1,h,.25,wall)
    // Double doors and heavy stone jambs. Keep decoration clear of the head.
    for(let i=0;i<5;i++)box(s*(.09+.18*i),1.24,2.5,.18,2.2,.1,style===3?glass:oak,'door')
    box(s*1.03,1.24,2.54,.26,2.2,.22,stone)
    for(const y of [.27,2.21]){
      box(s*1.055,y,2.56,.31,.16,.28,stone)
      box(s*.45,y,2.572,.87,.075,.035,bronze,'metal')
    }
    for(const x of [.07,.83])box(s*x,1.24,2.568,.048,1.87,.033,bronze,'metal')
    sun(s*.45,1.56,2.59,.249)
    box(s*.13,1.07,2.599,.043,.31,.068,gilt,'metal')
    // Stone skirting, quoin returns and recessed side windows.
    for(let j=0;j<10;j++)box(s*4,.24,(j-4.5)*.49,.18,.43,.48,stone)
    for(let j=0;j<16;j++){
      const x=(j-7.5)*.5
      if(s>0&&Math.abs(x)<1.1)continue
      box(x,.24,s*2.5,.49,.43,.18,stone)
    }
    for(const a of sides){
      box(s*3.94,height/2,2.46*a,.33,height,.33,stone)
      for(let i=0;i<8;i++)box(s*3.94,.37+i*.4,2.46*a,.39,.2,.39,stone)
      const z=1.15*a
      box(s*4,1.94,z,.082,1.81,1.08,glass)
      for(const y of [.99,2.88])box(s*4.04,y,z,.22,.115,1.4,stone)
      for(let j=-2;j<=2;j++)box(s*4.06,1.94,z+j*.26,.08,1.82,.05,style===3?bronze:stone)
      box(s*4.062,1.95,z,.085,.064,1.08,stone)
      // Recesses with coloured glass on the rear elevation.
      box(s*2,1.91,a*2.503,.98,1.67,.04,glass)
      for(const d of [-.49,0,.49])box(s*2+d,1.91,a*2.54,.068,1.71,.105,stone)
      for(const y of [1.035,2.785])box(s*2,y,a*2.55,1.23,.12,.17,stone)
      for(let j=-1;j<=1;j++)box(s*2,1.94+j*.39,a*2.55,1,.038,.06,gilt,'metal')
      if(style===1||style===2){
        add(new T.CircleGeometry(.49,18,0,PI),s*2,2.75,a*2.53,glass)
        add(new T.TorusGeometry(.49,.073,5,14,PI),s*2,2.75,a*2.57,stone)
      }
    }
    // A silk hanging, attached to a metal rail above the stone base.
    box(s*3.14,2.99,2.619,.92,.065,.09,bronze,'metal')
    box(s*3.14,1.99,2.626,.65,2,.054,0xffffff,'team')
    for(const dx of [-.282,.282])box(s*3.14+dx,1.99,2.661,.024,1.99,.018,gilt,'metal')
    for(const y of [1.08,1.18,2.88])box(s*3.14,y,2.66,.649,.033,.02,gilt,'metal')
    sun(s*3.14,2.26,2.682,.231)
    for(const x of [1.32,3.92]){
      const px=s*x
      if(style===0||style===2){
        box(px,.103,2.735,.492,.206,.492,stone)
        round(px,1.78,2.735,.141,.184,2.92,stone,12)
        for(const y of [.24,.36,3.19,3.29])round(px,y,2.735,.225,.225,.094,stone)
        box(px,3.385,2.735,.48,.12,.47,stone)
        if(style===2)box(px,3.525,2.735,.42,.18,.42,stone)
      }else{
        box(px,height/2,2.645,.25,height,.25,stone)
        box(px,.41,2.645,.4,.75,.41,stone)
      }
    }
  }
  box(0,2.47,2.58,2.51,.26,.29,stone)
  box(0,2.64,2.625,2.71,.105,.35,stone)
  sun(0,3.016,2.613,.308)
  box(0,height-.032,0,8.48,.19,5.92,stone)
  box(0,height+.115,0,8.63,.118,6.01,cap)
  if(style===0){
    // Sloping terracotta roof, individual tile courses and a carved pediment.
    const slope=Math.atan(1.68/4.3)
    for(const s of sides){
      const shape=new T.Shape()
      shape.moveTo(-4.3,0)
      shape.lineTo(4.3,0)
      shape.lineTo(0,1.68)
      shape.closePath()
      add(new T.ShapeGeometry(shape),0,height+.161,s*2.86,wall)
      for(let j=0;j<11;j++){
        const f=(j+.5)/11
        box(s*f*4.5,height+1.93-f*1.76,0,.48,.147,6.12,cap,'clay',-s*slope)
      }
      for(let j=-9;j<=9;j++)
        box(s*2.25,height+1.14,j*.321,4.88,.079,.062,0xc77641,'clay',-s*slope)
      for(const z of [-3.04,3.04])
        box(s*2.25,height+1.04,z,4.89,.216,.135,stone,'clay',-s*slope)
      for(let j=-10;j<=10;j++)box(j*.388,height-.214,s*2.548,.14,.161,.14,stone)
    }
    box(0,height+1.994,0,.27,.189,6.24,cap)
    sun(0,height+.82,2.921,.529)
  }else if(style===1){
    // Slate hip roof and an open square belfry with a cast bell.
    const hip=new T.CylinderGeometry(.94,4.16,1.8,4,1,false,PI/4).scale(1.47,1,1)
    add(hip,0,height+1.062,0,cap)
    box(0,5.72,0,2.05,.26,1.97,stone)
    round(0,6.874,0,.074,.086,.276,dark,8,'metal')
    for(const x of [-.79,.79])for(const z of [-.76,.76])
      box(x,6.44,z,.231,1.34,.231,oak,'wood')
    box(0,7.072,0,2.035,.175,1.96,oak,'wood')
    round(0,6.433,0,.215,.436,.78,bronze,16,'metal')
    round(0,6.049,0,.441,.498,.078,gilt,16,'metal')
    round(0,7.789,0,0,1.663,1.29,cap,4)
    round(0,8.472,0,.048,.067,.516,bronze,8,'metal')
    add(new T.SphereGeometry(.129,10,7),0,8.73,0,gilt,'metal')
  }else if(style===2){
    // Patinated copper dome on a windowed drum and ribbed stone parapet.
    for(const s of sides){
      box(0,4.11,s*2.59,8.04,.45,.21,wall)
      box(s*3.91,4.11,0,.21,.45,5.08,wall)
      box(0,4.38,s*2.59,8.14,.108,.29,stone)
      box(s*3.91,4.38,0,.29,.108,5.08,stone)
    }
    round(0,4.434,0,2.078,2.078,1.225,glass,24)
    for(const y of [3.95,4.99])round(0,y,0,2.235,2.235,.174,stone,24)
    for(let i=0;i<24;i++){
      const a=i*PI/12
      round(2.04*cos(a),4.49,2.04*sin(a),.089,.108,1.01,stone,8)
    }
    add(new T.SphereGeometry(2.145,32,12,0,2*PI,0,PI/2).scale(1,.87,1),0,5.055,0,cap,'metal')
    for(let i=0;i<8;i++)
      add(new T.TorusGeometry(2.15,.032,5,16,PI).scale(1,.87,1).rotateY(i*PI/8),0,5.055,0,0x779288,'metal')
    round(0,7.036,0,.157,.246,.368,bronze,12,'metal')
    add(new T.SphereGeometry(.155,12,6),0,7.31,0,gilt,'metal')
  }else{
    // Modern clerestory. Elliptical roof rings shade vertical bronze fins.
    const oval=(y,r,h,c)=>add(new T.CylinderGeometry(r,r,h,40).scale(1.55,1,1),0,y,0,c)
    oval(3.701,2.43,.31,stone)
    oval(4.5,2.19,1.43,glass)
    oval(5.246,2.5,.148,stone)
    oval(5.364,2.31,.102,cap)
    oval(5.441,1.83,.078,glass)
    for(let i=0;i<40;i++){
      const a=i*PI/20
      add(new T.BoxGeometry(.086,1.54,.259).rotateY(Math.atan2(cos(a),1.55*sin(a))),
        3.405*cos(a),4.487,2.2*sin(a),bronze,'metal')
    }
  }
  const node=new T.Group()
  for(const [kind,batch] of Object.entries(parts)){
    if(!batch.length)continue
    const mat=finish(kind==='door'||kind==='wood'?'wood':'clay')
    const mesh=new T.Mesh(mergeGeometries(batch),mat)
    if(kind==='metal'){
      mesh.material=mat.clone()
      mesh.material.metalness=.45
      mesh.material.roughness=.38
    }
    mesh.castShadow=mesh.receiveShadow=true
    mesh.name='temple-'+kind
    node.add(mesh)
  }
  return node
}

export function continentalTemple(team,epoch=3){
  const style=epochStyle(epoch)
  if(!halls.has(style))halls.set(style,hall(style))
  const node=halls.get(style).clone()
  if(!dyes.has(team)){
    const dye=finish('clay').clone()
    dye.color.set(team)
    dyes.set(team,dye)
  }
  node.getObjectByName('temple-team').material=dyes.get(team)
  return node
}
