import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {finish} from './house.js'
import {epochStyle} from './epoch-style.js'

// Two treatment bays on each side. Each 2 × .86 m cot faces a 3.5 m aisle.
// The passage from the porch is wide enough for a litter and two bearers.
const templates=new Map(),dyes=new Map()
const sides=[-1,1],ivory=0xf5ebd4,slate=0x465657,ochre=0xc2914e
function ward(style){
  const pale=[0xe9cd9f,0xe3d8bd,0xeee7d2,0xe0e7e5][style]
  const trim=[0x724324,0x543629,0x9d503b,0x56696f][style]
  const roof=[0xbc8150,0x586365,0x627a77,0x87979e][style]
  const glass=[0x302d22,0x354346,0x385460,0x405e6c][style]
  const green=[0x426e52,0x3c705a,0x3e756a,0x28726c][style]
  const parts={clay:[],wood:[],reed:[],door:[],team:[]}
  let seed=672
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  function add(g,x,y,z,tint,kind='wood'){
    g.translate(x,y,z)
    const {position,uv,normal}=g.attributes
    const rgb=new Float32Array(3*position.count)
    const color=new T.Color(tint).multiplyScalar(.92+.13*random())
    for(let i=0;i<position.count;i++){
      const a=position.getX(i),b=position.getY(i),c=position.getZ(i)
      uv.setXY(i,Math.abs(normal.getX(i))>.7?c:a,Math.abs(normal.getY(i))>.7?c:b)
      const shade=.74+.26*T.MathUtils.smoothstep(b,0,.51)
      rgb[3*i]=color.r*shade
      rgb[3*i+1]=color.g*shade
      rgb[3*i+2]=color.b*shade
    }
    g.setAttribute('color',new T.BufferAttribute(rgb,3))
    parts[kind].push(g.index?g.toNonIndexed():g)
  }
  function box(x,y,z,w,h,d,tint,kind='wood',slope=0){
    add(new T.BoxGeometry(w,h,d).rotateX(slope),x,y,z,tint,kind)
  }
  function stone(...args){box(...args,'clay')}
  function beam(a,b,r,color){
    const from=new T.Vector3(...a),dir=new T.Vector3(...b).sub(from)
    const g=new T.CylinderGeometry(r,r,dir.length(),6)
    const mid=from.addScaledVector(dir,.5)
    add(g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize())),...mid.toArray(),color)
  }
  // An enamel mortar and two leaf blades, legible above the entry awning.
  function seal(x,y,z){
    for(const [r,d,c] of [[.405,0,ochre],[.37,.024,green]])
      add(new T.CylinderGeometry(r,r,.033,32).rotateX(Math.PI/2),x,y,z+d,c,'clay')
    const cup=new T.Shape()
    cup.moveTo(-.25,0)
    cup.quadraticCurveTo(0,-.39,.25,0)
    cup.closePath()
    add(new T.ShapeGeometry(cup),x,y,z+.046,ivory,'clay')
    box(x,y-.205,z+.049,.24,.046,.026,ivory)
    for(const s of sides)add(new T.SphereGeometry(1,8,4).scale(.065,.127,.018).rotateZ(-s*.65),x+s*.094,y+.131,z+.048,ivory,'clay')
  }
  stone(0,.06,0,8,.16,5,0xa6a098)
  stone(0,.06,2.75,2.4,.16,.5,0xbfb5a0)
  stone(0,1.64,-2.375,8,3,.25,pale)
  stone(0,2.74,2.375,1.8,.8,.25,pale)
  for(const s of sides){
    stone(s*3.875,1.64,0,.25,3,4.5,pale)
    stone(s*2.45,1.64,2.375,3.1,3,.25,pale)
    for(const y of [.4,2.92]){
      stone(s*4,y,0,.1,.17,5.08,trim)
      if(s>0)stone(0,y,-2.51,8,.17,.1,trim)
      stone(s*2.54,y,2.51,2.94,.17,.1,trim)
    }
    // Shaded casements beneath a woven valance, with transom lights.
    for(const sign of sides){
      const x=s*2.55,z=sign*2.535
      box(x,1.7,z,1.91,1.57,.055,glass,'clay')
      for(let j=-2;j<=2;j++)box(x+j*.474,1.7,z+sign*.043,.055,1.61,.062,style<2?trim:ivory)
      for(const y of [.905,1.49,2.086,2.49])box(x,y,z+sign*.045,1.94,.057,.074,style<2?trim:ivory)
      stone(x,.86,z,2.12,.1,.31,0xb9ac94)
      for(const a of sides){
        box(x+a*1.12,1.69,z,.215,1.66,.08,green)
        for(let i=0;i<8;i++)box(x+a*1.12,1.06+i*.179,z+sign*.058,.21,.062,.047,style===3?slate:trim)
      }
    }
    for(const z of [-1.22,1.22]){
      box(s*4.02,1.69,z,.087,1.53,1.49,glass,'clay')
      for(const y of [.875,1.51,2.06,2.48])box(s*4.077,y,z,.107,.068,1.63,trim)
      for(let j=-2;j<=2;j++)box(s*4.086,1.69,z+j*.37,.078,1.61,.055,style<2?trim:ivory)
      stone(s*4.05,.82,z,.3,.085,1.75,0xb5ac96)
    }
    for(const z of [-2.46,0,2.46])box(s*4,.14+1.5,z,.2,3,.17,trim)
    for(let j=0;j<5;j++)box(s*(.09+.18*j),1.24,2.5,.18,2.2,.1,style===3?slate:trim,'door')
    box(s*.995,1.24,2.53,.19,2.2,.21,trim)
    for(const y of [.42,1.21,2.09])box(s*.45,y,2.563,.874,.072,.054,green)
    for(const x of [.18,.43,.68]){
      box(s*x,1.7,2.557,.225,.61,.033,glass,'clay')
      box(s*x,.82,2.557,.23,.49,.032,style<2?0x926041:green)
    }
    box(.105*s,1.104,2.592,.038,.258,.066,ochre)
    // Four cots with rolled linen by the walls.
    for(const a of sides){
      const x=2.75*s,z=1.1*a
      for(const dx of [-.9,.9])for(const dz of [-.37,.37])box(x+dx,.396,z+dz,.052,.512,.052,trim)
      box(x,.608,z,2,.1,.86,trim)
      box(x,.728,z,1.97,.14,.83,ivory,'clay')
      box(x-.31*s,.81,z,1.31,.064,.85,green,'clay')
      add(new T.CylinderGeometry(.104,.104,.72,8).rotateX(Math.PI/2),x+.796*s,.89,z,ivory,'clay')
    }
    // Timber troughs of medicinal herbs on the front terrace.
    const x=2.56*s
    box(x,.199,2.848,1.94,.398,.46,trim)
    box(x,.4,2.848,1.84,.034,.39,0x523c29,'clay')
    for(const dx of [-.89,0,.89])box(x+dx,.22,3.085,.062,.44,.038,slate)
    for(let i=0;i<11;i++){
      const px=x-.81+i*.16
      for(let j=0;j<3;j++){
        const h=.14+.17*random()
        add(new T.SphereGeometry(1,6,3).scale(.065,h*.52,.032).rotateZ((j-1)*.84).rotateY(random()*2),px,.394+h*.4,2.84+.16*(random()-.5),j===1?0x728137:0x51682b,'clay')
      }
    }
  }
  // Stretcher canopy and a matching pair of shorter sunshades.
  for(const i of [-1,0,1]){
    const x=i*2.55,y=i?2.67:2.55
    for(let k=-4;k<=4;k++){
      const kind=k%2?'team':'wood'
      box(x+k*.25,y,2.956,.25,.049,.865,k%2?0xffffff:ivory,kind,.22)
      box(x+k*.25,y-.151,3.366,.249,.121,.043,k%2?0xffffff:ivory,kind)
    }
    for(const s of sides)beam([x+s*1.08,y-.46,2.59],[x+s*1.08,y-.094,3.34],.034,trim)
  }
  box(0,2.42,2.546,2.24,.16,.198,trim)
  box(0,2.755,2.816,.153,.174,.602,trim)
  box(0,3.102,3.072,.106,.721,.079,trim)
  seal(0,3.102,3.137)
  // Hipped ward roof and a raised lantern with opening louvres.
  if(style<3){
    const rise=[1.54,2.09,1.075][style],peak=3.12+rise
    const material=style===0?'reed':'clay'
    const pitch=Math.atan(rise/2.83)
    for(const s of sides){
      for(let i=0;i<13;i++){
        const t=(i+.5)/13
        box(0,peak-rise*t,s*2.83*t,3.06+5.66*t,.126,Math.hypot(rise,2.83)/13+.026,roof,material,pitch*s)
        add(new T.BoxGeometry(5.66*t,.12,Math.hypot(rise,2.83)/13+.045).rotateX(s*pitch).rotateY(Math.PI/2),s*(1.53+2.83*t),peak-rise*t,0,roof,material)
      }
      for(const a of sides)beam([s*1.53,peak,0],[s*4.37,3.12,a*2.84],.14,trim)
      box(0,3.09,2.82*s,8.74,.19,.12,trim)
      box(4.36*s,3.09,0,.12,.19,5.74,trim)
    }
    box(0,peak+.04,0,3.25,.18,.24,trim)
    stone(0,peak-.03,0,2.84,.79,.98,pale)
    for(const s of sides){
      box(0,peak+.13,s*.51,2.68,.37,.036,glass)
      for(let j=-5;j<=5;j++)box(.25*j,peak+.13,s*.54,.043,.388,.056,trim)
      box(0,peak+.444,s*.32,3.16,.11,.744,roof,material,s*.34)
    }
    box(0,peak+.59,0,3.21,.09,.13,trim)
    if(style===2){
      stone(2.94,3.97,-.65,.642,1.91,.612,trim)
      stone(2.94,4.92,-.65,.795,.142,.785,0xad9d89)
      stone(2.94,4.993,-.65,.5,.015,.48,slate)
    }
  }else{
    stone(0,3.178,0,8.54,.21,5.42,roof)
    for(const s of sides){
      stone(0,3.474,s*2.57,8.25,.405,.165,pale)
      stone(4.044*s,3.474,0,.165,.405,5.24,pale)
      box(0,3.376,s*2.68,8.33,.137,.051,green)
      for(const z of [-1.14,1.14]){
        box(s*1.934,3.53,z,3.18,.27,1.91,slate)
        for(let i=-4;i<=4;i++)box(s*1.934+.346*i,3.703,z,.324,.082,1.88,0x365374,'clay')
      }
    }
    stone(0,3.75,0,.56,.982,3.9,pale)
    for(let i=-5;i<=5;i++)box(0,4.25,i*.319,.53,.04,.16,slate)
  }
  const root=new T.Group()
  for(const [kind,batch] of Object.entries(parts)){
    if(!batch.length)continue
    const mesh=new T.Mesh(mergeGeometries(batch),finish(kind==='team'||kind==='door'?'wood':kind))
    mesh.name='hospital-'+kind
    mesh.castShadow=mesh.receiveShadow=true
    root.add(mesh)
  }
  return root
}

export function continentalHospital(team,epoch=3){
  const style=epochStyle(epoch)
  if(!templates.has(style))templates.set(style,ward(style))
  if(!dyes.has(team)){
    const mat=finish('wood').clone()
    mat.color.set(team)
    dyes.set(team,mat)
  }
  const root=templates.get(style).clone()
  root.getObjectByName('hospital-team').material=dyes.get(team)
  return root
}
