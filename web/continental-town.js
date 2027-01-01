import {modernTown} from './modern-town.js'
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {finish} from './house.js'
import {epochStyle} from './epoch-style.js'

const templates=new Map(),dyes=new Map()
const sides=[-1,1],ivory=0xffefcb,brass=0xe6b04c,iron=0x333632
const {PI,sin,cos}=Math
function council(type,style){
  const upper=type!=='settlement',capital=type==='capital'
  const wall=[0xe9c895,0xe5d6be,0xbc7053,0xe5e4d8][style]
  const stone=[0xe8c698,0xb7af9c,0xeddfbf,0xe6ebec][style]
  const trim=[0x8c4230,0x603824,0x384849,0x485967][style]
  const roof=[0xbb5532,0x49505d,0x426e67,0x839ba5][style]
  const glass=[0x442d1f,0x463738,0x2d3f4a,0x48677a][style]
  const frame=style===2?ivory:trim
  const parts={clay:[],tile:[],wood:[],door:[],team:[]}
  const top=upper?5.9:3.02
  let seed=3412
  function add(g,x,y,z,tint,kind='clay'){
    g.translate(x,y,z)
    const {position,uv,normal}=g.attributes
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    const c=new T.Color(tint).multiplyScalar(.92+.14*seed/4294967296)
    const rgb=new Float32Array(position.count*3)
    for(let i=0;i<position.count;i++){
      const a=position.getX(i),b=position.getY(i),d=position.getZ(i)
      if(kind==='tile')uv.setXY(i,(a+.598)/1.196,Math.abs(d)/1.16)
      else uv.setXY(i,Math.abs(normal.getX(i))>.7?d:a,Math.abs(normal.getY(i))>.7?d:b)
      const shade=.68+.32*T.MathUtils.smoothstep(b,0,.7)
      rgb[3*i]=c.r*shade
      rgb[3*i+1]=c.g*shade
      rgb[3*i+2]=c.b*shade
    }
    g.setAttribute('color',new T.BufferAttribute(rgb,3))
    parts[kind].push(g.index?g.toNonIndexed():g)
  }
  function box(x,y,z,w,h,d,c,k,tilt=0){
    add(new T.BoxGeometry(w,h,d).rotateX(tilt),x,y,z,c,k)
  }
  function shaft(x,y,z,r,h,c,n=12){
    add(new T.CylinderGeometry(r,r,h,n),x,y,z,c)
  }
  function disk(x,y,z,r,c){
    add(new T.CylinderGeometry(r,r,.04,24).rotateX(PI/2),x,y,z,c)
  }
  function beam(a,b,r,c){
    const from=new T.Vector3(...a),dir=new T.Vector3(...b).sub(from)
    const g=new T.CylinderGeometry(r,r,dir.length(),6)
    const mid=from.addScaledVector(dir,.5)
    add(g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize())),...mid.toArray(),c,'wood')
  }
  // An 8 × 5 m hall, 25 cm walls. Keep a clear route between the counters
  // on the west side and the switchback stairs on the east side.
  box(0,.06,0,8,.16,5,0xa69e90)
  box(0,.06,2.75,2.4,.16,.5,0xbfb5a0)
  box(0,(top+.14)/2,-2.375,8,top-.14,.25,wall)
  box(0,(top+2.34)/2,2.375,1.8,top-2.34,.25,wall)
  for(const s of sides){
    box(s*3.875,(top+.14)/2,0,.25,top-.14,4.5,wall)
    box(s*2.45,(top+.14)/2,2.375,3.1,top-.14,.25,wall)
    for(const z of [-2.4,2.4]){
      box(s*3.92,(top+.14)/2,z,.36,top-.14,.36,style===1?trim:stone)
      if(style!==1)for(let y=.33;y<top;y+=.42)box(s*3.9,y,z,.454,.34,.394,stone)
    }
    for(const y of upper?[.34,2.93,top-.1]:[.34,top-.1]){
      box(s*4,y,0,.18,.16,5.25,style===1?trim:stone)
      if(y<.4)box(s*2.56,y,2.54,2.94,.16,.17,stone)
      else if(s===1)box(0,y,2.54,8.2,.16,.17,style===1?trim:stone)
      if(s===1)box(0,y,-2.54,8.2,.16,.17,style===1?trim:stone)
    }
    // West records counters, and stores on the same level in the outpost.
    for(const sign of upper?[-1]:sides){
      box(sign*2.48,.93,s,1.75,.09,.75,trim,'wood')
      for(const dx of sides)for(const dz of sides)
        box(sign*2.48+dx*.78,.515,s+dz*.31,.07,.75,.07,trim,'wood')
    }
    for(let j=0;j<5;j++)box(s*(.09+.18*j),1.24,2.5,.18,2.2,.1,style===3?iron:0x75442a,'door')
    box(s*1.013,1.24,2.53,.225,2.2,.21,trim)
    for(const y of [.68,1.78]){
      box(s*.45,y,2.561,.7,.84,.065,style===3?glass:0x9d6135,'wood')
      for(const dy of sides)box(s*.45,y+dy*.39,2.607,.71,.055,.047,trim,'wood')
    }
    disk(s*.15,1.15,2.623,.065,brass)
    for(const offset of upper?[0,2.88]:[0]){
      const y=offset+1.65
      for(const face of sides){
        // Paired glazed lights with deeply projecting sills and drip caps.
        const x=s*2.52,z=face*2.52
        box(x,y,z,1.62,1.6,.06,glass)
        for(let i=-2;i<=2;i++)box(x+i*.405,y,z+face*.05,.065,1.65,.07,frame,'wood')
        for(const dy of [-.81,.18,.8])box(x,y+dy,z+face*.05,1.68,.068,.07,frame,'wood')
        for(const dy of [-.88,.89])box(x,y+dy,z+face*.05,1.89,.1,.23,stone)
        if(style===1){
          for(const d of sides)box(x+d*1.1,y,z,.108,2.8,.14,trim,'wood')
          for(const d of sides)beam([x,y-1.39,z+face*.043],[x+d*.93,y-.86,z+face*.043],.05,trim)
        }
        const side=s*4.04
        box(side,y,face*1.12,.1,1.53,1.2,glass)
        for(const i of [-1,0,1])box(side+s*.055,y,face*1.12+i*.6,.083,1.54,.064,frame)
        for(const dy of [-.79,.21,.79])box(side+s*.057,y+dy,face*1.12,.094,.078,1.32,frame)
      }
    }
  }
  if(upper){
    box(-1.125,2.94,0,5.25,.16,4.5,stone)
    box(2.625,2.94,1.48,2.25,.16,1.54,stone)
    // 16 risers at 18 cm. Two runs of seven 28 cm treads meet a 1 m landing.
    box(2.625,1.5,-1.75,2.25,.16,1,stone)
    for(let i=1;i<=7;i++){
      box(2.08,.08+.18*i,.85-.28*i,1.06,.12,.28,trim,'wood')
      box(3.17,1.52+.18*i,-1.39+.28*i,1.06,.12,.28,trim,'wood')
    }
    box(0,4.49,2.537,1.55,1.95,.093,glass)
    for(const x of [-.75,0,.75])box(x,4.49,2.615,.065,1.99,.076,frame)
    for(const y of [3.51,4.84,5.45])box(0,y,2.615,1.57,.068,.076,frame)
  }
  // Twin gate posts support either the seal or a projecting council balcony.
  box(0,2.44,2.559,2.42,.2,.24,stone)
  const span=capital?3.5:1.28
  if(upper){
    box(0,2.921,3,2*span+.44,.198,1.15,stone)
    for(const x of capital?[-3.5,-1.31,1.31,3.5]:[-1.28,1.28]){
      shaft(x,1.48,3.24,.148,2.72,stone)
      for(const y of [.14,2.69])box(x,y,3.24,.45,.28,.45,stone)
      if(capital)shaft(x,4.45,3.24,.148,2.9,stone)
    }
    for(let i=-Math.floor(span/.21);i<=Math.floor(span/.21);i++)
      box(i*.21,3.52,3.51,.049,1,.053,trim)
    box(0,4.04,3.51,2*span+.23,.081,.093,trim)
    for(const s of sides){
      box(s*span,3.53,3.5,.135,1.08,.14,stone)
      box(s*span,4.04,3.02,.08,.08,.98,trim)
    }
  }
  // Dressed banners and a gilt eight-pointed compass rose.
  if(!upper){
    box(0,2.77,2.663,.154,.47,.357,trim)
    box(0,2.974,2.859,1.04,.073,.12,brass)
  }
  for(const s of sides){
    // Bronze casing and translucent amber panes on each side of the door.
    box(s*1.231,2.06,2.64,.09,.04,.32,iron)
    shaft(s*1.231,1.83,2.744,.099,.31,0xe9a64a,6)
    for(const y of [1.66,2])shaft(s*1.231,y,2.744,.117,.074,iron,6)
    if(!upper){
      box(s*2.52,.411,2.615,1.38,.108,.54,trim,'wood')
      for(const dx of sides)box(s*2.52+dx*.53,.21,2.704,.124,.42,.26,trim,'wood')
    }
  }
  const banner=upper?3.39:2.739,face=upper?3.598:2.89
  box(0,banner,face,.87,upper?1.38:.48,.054,0xffffff,'team')
  if(capital)for(const s of sides){
    box(s*2.42,3.48,face,.73,1.18,.05,0xffffff,'team')
    box(s*2.42,3.01,face+.033,.73,.067,.028,brass)
  }
  const r=upper?.305:.193
  disk(0,banner,face+.049,r,brass)
  disk(0,banner,face+.08,r*.86,trim)
  for(let i=0;i<4;i++)add(new T.OctahedronGeometry(1).scale(r*.151,r*.91,.038).rotateZ(i*PI/4),0,banner,face+.115,brass)
  box(0,top-.08,0,8,.16,5,stone)
  const run=capital?3.58:2.86,rise=[1.36,2.21,1.5,.25][style]
  const pitch=Math.atan(rise/run),peak=top+rise
  for(const s of sides){
    const roofMaterial=style===0?'tile':style===1?'wood':'clay'
    const slope=Math.hypot(run,rise)
    box(0,top+rise/2,s*run/2,8.65,.124,slope+.02,roof,roofMaterial,s*pitch)
    box(0,top,s*run,8.7,.177,.14,trim)
    for(let i=-14;i<=14;i++){
      const tile=style===0
      if(tile||i%3===0)box(i*.299,top+rise/2+.065,s*run/2,tile?.073:.048,.059,slope,style<2?roof:trim,roofMaterial,s*pitch)
    }
    const g=new T.Shape()
    g.moveTo(-run,0)
    g.lineTo(0,rise)
    g.lineTo(run,0)
    g.closePath()
    add(new T.ExtrudeGeometry(g,{depth:.15,bevelEnabled:false}).rotateY(PI/2),s*3.93-.075,top-.03,0,wall)
    for(const a of sides)beam([s*4.3,peak,0],[s*4.3,top,a*run],.093,trim)
    if(style===1)box(s*4.05,top+rise/2,0,.115,rise,.135,trim)
  }
  box(0,peak+.05,0,8.76,.18,.204,trim)
  for(const s of sides){
    if(style===1){
      box(3.21*s,top+rise*.54,-1.3,.57,rise+.9,.62,0x985442)
      box(3.21*s,top+rise+.45,-1.3,.714,.15,.745,stone)
      box(3.21*s,top+rise+.53,-1.3,.44,.026,.44,iron)
    }else if(style===3){
      box(s*2.66,peak+.02,-1.26,1.41,.4,1.07,trim)
      for(let i=-3;i<=3;i++)box(s*2.66+i*.187,peak+.236,-1.26,.109,.04,1.04,roof)
    }
  }
  if(upper){
    const w=capital?1.21:.81,h=capital?1.94:1.54,y=peak+h
    // Open louvred watch lantern on the ridge, with a clock or sun emblem.
    const base=top-.08
    box(0,(base+y-1)/2,0,w*2,y-1-base,w*2,stone)
    for(const yBand of [peak+.08,y-1.047])box(0,yBand,0,w*2+.134,.096,w*2+.134,trim)
    for(const s of sides){
      for(const a of sides)box(s*(w-.094),peak+(h-1)/2,a*(w-.094),.23,h-1,.23,style===1?trim:ivory)
      for(let j=-1;j<=1;j++)box(j*(w-.25)*.6,peak+(h-1)/2,s*w,.084,(h-1)*.52,.057,trim)
    }
    box(0,y-.51,0,2*w-.1,.99,2*w-.1,glass)
    for(const s of sides)for(const a of sides)
      box(s*(w-.094),y-.5,a*(w-.094),.203,1.01,.203,stone)
    box(0,y,0,w*2+.23,.18,w*2+.23,stone)
    for(const s of sides)for(let i=0;i<4;i++){
      box(s*w,y-.88+.203*i,0,.08,.09,2*w-.37,trim)
      box(0,y-.88+.203*i,s*w,2*w-.37,.09,.04,trim)
    }
    disk(0,y-.52,w+.015,.482,brass)
    disk(0,y-.52,w+.04,.418,style?ivory:trim)
    for(let i=0;i<12;i++){
      const t=i*PI/6
      add(new T.BoxGeometry(.043,style?.085:.126,.024).rotateZ(-t),.341*sin(t),y-.52+.341*cos(t),w+.069,style?iron:brass)
    }
    if(style){
      beam([0,y-.52,w+.09],[-.19,y-.423,w+.09],.029,iron)
      beam([0,y-.52,w+.09],[.202,y-.319,w+.09],.024,iron)
    }else disk(0,y-.52,w+.082,.216,brass)
    let apex=y
    if(capital&&style!==1){
      add(new T.SphereGeometry(w,28,12,0,PI*2,0,PI/2).scale(1,1.07,1),0,y+.045,0,style===0?roof:0x40877a)
      apex+=w*1.07
      for(let i=0;i<12;i++){
        const angle=i*PI/6
        const at=t=>[w*cos(t)*cos(angle),y+.06+w*sin(t)*1.07,w*cos(t)*sin(angle)]
        for(let j=0;j<5;j++)beam(at(j*PI/10),at((j+1)*PI/10),.026,brass)
      }
    }else{
      const spire=[.82,1.83,1.02,.45][style]
      add(new T.ConeGeometry((w+.2)*Math.SQRT2,spire,4).rotateY(PI/4),0,y+.085+spire/2,0,roof)
      apex+=spire
    }
    shaft(0,apex+.336,0,.043,.69,brass)
    add(new T.SphereGeometry(.132,10,6),0,apex+.68,0,brass)
  }
  const root=new T.Group()
  for(const [kind,batch] of Object.entries(parts)){
    if(!batch.length)continue
    const mesh=new T.Mesh(mergeGeometries(batch),finish(kind==='team'||kind==='door'?'wood':kind))
    mesh.name=type+'-'+kind
    mesh.castShadow=mesh.receiveShadow=true
    root.add(mesh)
  }
  return root
}

export function continentalTown(type,team,epoch=3){
  if(!['town','capital','settlement'].includes(type))throw Error('Unsupported civic stage')
  if(type==='town'&&epoch>=12)return modernTown(true,team,epoch)
  const style=epochStyle(epoch),key=type+style
  if(!templates.has(key))templates.set(key,council(type,style))
  if(!dyes.has(team)){
    const mat=finish('wood').clone()
    mat.color.set(team)
    dyes.set(team,mat)
  }
  const root=templates.get(key).clone()
  root.getObjectByName(type+'-team').material=dyes.get(team)
  return root
}
