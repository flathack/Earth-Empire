import * as T from 'three'
import {finish} from './house.js'

const {sin,cos,PI}=Math
const marble=0xe7d9bb,stone=0xc4ad8c,base=0x9c866e,bronze=0xc5964d
const brick=0xb06a44,lapis=0x28567b,turquoise=0x3e827e,oak=0x663b25
const cloth=Symbol('team')
const cube=new T.BoxGeometry()
const templates=new Map(),dyes=new Map(),stages=new WeakMap()

// Place each architectural element directly in one indexed batch per finish.
// UV distances are in world metres. Repeat the same masonry across all teams.
function build(kind){
  const root=new T.Group(),batches=new Map()
  const transform=new T.Matrix4(),normalTransform=new T.Matrix3()
  const p=new T.Vector3(),n=new T.Vector3(),tint=new T.Color()
  function place(shape,c,x,y,z,w=1,h=1,d=1,yaw=0,roll=0,finishName='clay'){
    if(c===cloth)finishName='reed'
    if(!batches.has(finishName))batches.set(finishName,{position:[],normal:[],color:[],uv:[],index:[],parts:[]})
    const b=batches.get(finishName),offset=b.position.length/3
    transform.makeRotationFromEuler(new T.Euler(0,yaw,roll,'YXZ')).scale(p.set(w,h,d)).setPosition(x,y,z)
    normalTransform.getNormalMatrix(transform)
    tint.set(c===cloth?0xffffff:c).multiplyScalar(.96+.075*sin(41*x+91*y+67*z))
    const {position,normal}=shape.attributes
    let top=-Infinity
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i).applyMatrix4(transform)
      top=Math.max(top,p.y)
      n.fromBufferAttribute(normal,i).applyNormalMatrix(normalTransform)
      const shade=(.62+.38*T.MathUtils.smoothstep(p.y,0,.52))*(.91+.09*n.y)
      b.position.push(p.x,p.y,p.z)
      b.normal.push(n.x,n.y,n.z)
      b.color.push(tint.r*shade,tint.g*shade,tint.b*shade)
      b.uv.push(Math.abs(n.x)>.7?p.z:p.x,Math.abs(n.y)>.7?p.z:p.y)
    }
    const idx=shape.index,start=b.index.length
    for(let i=0;i<(idx?.count??position.count);i++)b.index.push(offset+(idx?idx.getX(i):i))
    b.parts.push({top,start,end:b.index.length})
  }
  function box(c,x,y,z,w,h,d,yaw=0,roll=0){
    place(cube,c,x,y+h/2,z,w,h,d,yaw,roll,c===oak?'wood':'clay')
  }
  function drum(c,x,y,z,bottom,top,h,sides=12){
    const g=new T.CylinderGeometry(top,bottom,h,sides)
    place(g,c,x,y+h/2,z,1,1,1,PI/sides)
  }
  function steps(w,d,count){
    for(let i=0;i<count;i++)box(i?stone:base,0,i*.13-.08,0,w-i*.23,.135,d-i*.23)
  }
  function banner(x,y,z,yaw=0){
    box(cloth,x,y,z,.32,.72,.027,yaw)
    for(const dy of [0,.715])box(bronze,x,y+dy,z,.39,.042,.048,yaw)
  }
  function column(x,y,z,height,r){
    box(stone,x,y,z,r*2.7,.1,r*2.7)
    drum(marble,x,y+.1,z,r,r*.79,height-.25,12)
    drum(bronze,x,y+height-.15,z,r*.84,r*1.14,.08)
    box(marble,x,y+height-.07,z,r*2.56,.07,r*2.56)
  }
  // Square-headed spandrel with a genuinely open semicircular vault.
  function vault(r,h,depth){
    const s=new T.Shape()
    s.moveTo(-r,h)
    s.lineTo(-r,0)
    s.absarc(0,0,r,PI,0,true)
    s.lineTo(r,h)
    return new T.ExtrudeGeometry(s,{depth,bevelEnabled:false,curveSegments:5}).translate(0,0,-depth/2)
  }
  function pediment(w,h,d,c,y,z){
    const s=new T.Shape()
    s.moveTo(-w/2,0)
    s.lineTo(0,h)
    s.lineTo(w/2,0)
    place(new T.ExtrudeGeometry(s,{depth:d,bevelEnabled:false}),c,0,y,z-d/2)
  }

  if(kind==='babel'){
    // Recessed buttresses on five brick terraces, ceremonial axial stair.
    steps(5.52,5.52,2)
    for(let i=0;i<5;i++){
      const w=4.98-.77*i,y=.18+i*.81
      box(0xb07d57,0,y,0,w,.8,w)
      for(let k=0;k<4;k++){
        const a=k*PI/2
        for(let j=i-6;j<=6-i;j++){
          const u=j*.39,v=w/2
          box(0xc38f66,u*cos(a)+v*sin(a),y,v*cos(a)-u*sin(a),.2,.72,.14,a)
        }
      }
      box(base,0,y+.68,0,w+.17,.075,w+.17)
      box(stone,0,y+.755,0,w+.23,.06,w+.23)
    }
    for(let i=0;i<26;i++)box(stone,0,-.035,3.54-i*.099,1.02,(i+1)*.164,.104)
    box(stone,0,4.14,.795,1.02,.108,.398)
    for(const side of [-1,1]){
      const x=side*.57
      box(0xa8724b,x,2.21,2.303,4.92,.15,.15,PI/2,1.027)
      banner(side*.85,.24,2.58)
    }
    box(lapis,0,4.23,0,1.25,1.06,1.25)
    box(oak,0,4.23,.63,.44,.81,.05)
    box(bronze,0,5.29,0,1.46,.13,1.46)
    for(const x of [-.54,.54])for(const z of [-.54,.54])drum(bronze,x,5.42,z,.09,.015,.39)
  }else if(kind==='ishtar'){
    steps(6.6,3.5,2)
    const blue=0x254972
    place(vault(1,1.74,1.56),lapis,0,1.85,0)
    for(const side of [-1,1]){
      const x=1.99*side
      box(blue,x,.18,0,1.98,4.12,2.63)
      for(const [y,c] of [[.23,stone],[.46,turquoise],[1.37,bronze],[2.46,bronze],[3.57,turquoise],[4.12,bronze]])
        box(c,x,y,0,2.03,.095,2.69)
      for(let i=0;i<5;i++)for(const f of [-1,1]){
        box(lapis,x+(i-2)*.423,4.3,f*1.15,.28,.36,.33)
        box(bronze,x+(i-2)*.423,4.66,f*1.15,.31,.06,.36)
        if(f===1&&i>0&&i<4)box(lapis,x+side*.83,4.3,f*(i-2)*.575,.32,.36,.3)
      }
      for(const f of [-1,1]){
        for(let i=0;i<4;i++)for(const y of [.96,1.98,3.05]){
          box(bronze,x+(i-1.5)*.443,y-.105,f*1.332,.184,.184,.054,0,PI/4)
        }
        banner(x,1.58,f*1.397)
      }
      for(let i=0;i<7;i++)box(stone,side*1.04,.18+i*.24,0,.116,.226,2.75)
      for(let j=0;j<21;j++){
        const a=(j+.5)*PI/21
        box(j%2?stone:bronze,1.07*cos(a),1.85+1.07*sin(a)-.071,side*.8,.18,.142,.12,0,a)
      }
    }
    box(bronze,0,3.54,0,2.08,.12,1.67)
    for(let j=-2;j<=2;j++)for(const f of [-1,1]){
      box(blue,j*.4,3.66,.645*f,.26,.29,.29)
      box(bronze,j*.4,3.95,.645*f,.29,.052,.32)
    }
  }else if(kind==='zeus'){
    steps(4.42,6.53,4)
    box(stone,0,.44,0,2.26,2.34,3.95)
    for(const f of [-1,1]){
      box(oak,0,.44,2*f,.9,1.72,.085)
      for(const x of [-.72,.72])banner(x,1.37,2.04*f)
      for(let i=-4;i<=4;i++)column(1.55*f,.44,i*.666,2.34,.182)
      for(let i=0;i<4;i++)column((i-1.5)*.62,.44,2.664*f,2.34,.182)
    }
    box(marble,0,2.78,0,3.64,.18,5.91)
    box(lapis,0,2.96,0,3.6,.18,5.86)
    for(let i=-8;i<=8;i++)for(const f of [-1,1])box(marble,1.82*f,2.96,i*.34,.068,.18,.109)
    box(marble,0,3.14,0,3.87,.12,6.1)
    pediment(3.84,.85,6.06,stone,3.26,0)
    for(const f of [-1,1]){
      pediment(3.06,.61,.03,lapis,3.3,3.04*f)
      box(bronze,0,3.395,3.07*f,.255,.255,.052,0,PI/4)
      box(brick,1*f,3.62,0,2.24,.15,6.24,0,-f*.416)
      for(let j=-14;j<=14;j++)box(0xc57750,f,3.74,j*.218,2.22,.048,.045,0,-f*.416)
    }
    box(0x9e5436,0,4.14,0,.12,.1,6.38)
  }else if(kind==='alexandria'){
    // Archive wings flanking an open reading court and an elevated rotunda.
    steps(5.72,5.51,3)
    box(0x457775,0,.31,1.05,1.94,.035,1.67)
    for(let i=0;i<4;i++)box(marble,0,.32,1.99-.09*i,2.16,.025,.048)
    for(const f of [-1,1]){
      const x=2.04*f
      box(stone,x,.31,0,.94,1.5,4.74)
      for(let j=-3;j<=3;j++){
        const z=j*.67
        column(f*1.31,.31,z,1.5,.117)
        box(oak,f*2.52,.98,z,.045,.58,.23)
        box(bronze,f*2.56,.91,z,.08,.08,.32)
      }
      box(marble,f*1.91,1.81,0,1.52,.15,4.86)
      box(0x9f4f34,f*1.91,1.96,0,1.58,.18,4.94)
      for(let j=-12;j<=12;j++)box(brick,f*1.91,2.14,j*.2,1.58,.036,.063)
      banner(x,.84,2.43)
      for(let j=-3;j<=3;j++)column(j*.53,.31,2.21*f,1.5,.122)
      box(marble,0,1.81,2.21*f,3.1,.19,.52)
      box(brick,0,2,2.21*f,3.14,.103,.58)
    }
    drum(stone,0,.31,-.99,1.22,1.22,2.39,16)
    for(let i=0;i<16;i++){
      const a=i*PI/8
      column(1.35*sin(a),.31,1.35*cos(a)-.99,2.39,.104)
      box(oak,1.209*sin(a),1.42,1.209*cos(a)-.99,.23,.79,.05,a)
    }
    drum(marble,0,2.7,-.99,1.58,1.58,.2,16)
    drum(bronze,0,2.9,-.99,1.6,1.6,.08,16)
    for(let i=0;i<8;i++){
      const radius=k=>1.51*Math.sqrt(1-(k/8)**2)
      drum(turquoise,0,2.98+i*.135,-.99,radius(i),radius(i+1),.138,24)
    }
    drum(bronze,0,4.06,-.99,.108,.014,.28)
  }else if(kind==='pharos'){
    drum(base,0,-.08,0,3.78,3.6,.28,24)
    for(let i=0;i<3;i++)box(stone,0,.2+.17*i,0,4.4-i*.38,.17,4.4-i*.38)
    drum(marble,0,.71,0,2.24,1.6,3.22,4)
    for(let i=0;i<4;i++){
      const a=i*PI/2
      for(let j=0;j<4;j++)for(const u of [-.71,0,.71]){
        const v=1.52-.101*j
        box(oak,u*cos(a)+v*sin(a),1+j*.72,v*cos(a)-u*sin(a),.17,.39,.135,a)
      }
      banner(sin(a)*1.31,3.09,cos(a)*1.31,a)
    }
    box(oak,0,.71,1.52,.62,.97,.15)
    for(const x of [-.35,.35])box(stone,x,.71,1.54,.092,1,.17)
    box(bronze,0,1.68,1.54,.87,.088,.19)
    for(let i=0;i<3;i++)box(i===1?bronze:stone,0,3.93+i*.118,0,2.54+.19*i,.12,2.54+.19*i)
    drum(marble,0,4.28,0,1.27,1.01,2.14,8)
    for(let i=0;i<8;i++){
      const a=i*PI/4
      box(oak,1.065*sin(a),4.93,1.065*cos(a),.214,.65,.128,a)
      drum(stone,.68*sin(a),6.69,.68*cos(a),.088,.078,.94,8)
    }
    drum(stone,0,6.42,0,1.08,1.31,.27,8)
    drum(bronze,0,6.69,0,.46,.54,.19)
    drum(0xffbb5b,0,6.88,0,.38,.04,.68)
    drum(turquoise,0,7.63,0,1.04,.18,.56,8)
    drum(bronze,0,8.19,0,.18,.01,.46)
  }else if(kind==='colosseum'){
    drum(base,0,-.08,0,3.96,3.96,.21,48)
    const arc=vault(.302,.411,.45)
    const rim=new T.RingGeometry(3.15,3.96,32,1,PI/32).rotateX(-PI/2)
    for(let level=0;level<3;level++){
      const y=.13+.923*level
      for(let j=0;j<28;j++){
        const a=j*PI/14,k=a+PI/28
        box(stone,3.536*sin(k),y,3.536*cos(k),.215,.913,.53,k)
        place(arc,j%3?marble:stone,3.538*sin(a),y+.453,3.538*cos(a),1,1,1,a)
        drum(marble,3.813*sin(k),y,3.813*cos(k),.082,.071,.832,8)
        box(marble,3.56*sin(a),y+.859,3.56*cos(a),.89,.064,.747,a)
        if(level===2&&j%4===0)banner(3.829*sin(a),y+.045,3.829*cos(a),a)
      }
    }
    place(rim,stone,0,2.9,0)
    drum(0xd7b588,0,.13,0,1.61,1.61,.12,32)
    for(let j=0;j<10;j++){
      const r=1.59+j*.16
      const tread=new T.RingGeometry(r,r+.16,48).rotateX(-PI/2)
      place(tread,marble,0,.43+j*.214,0)
      place(new T.CylinderGeometry(r,r,.214,48,1,true),base,0,.323+j*.214,0)
    }
    place(new T.CylinderGeometry(3.18,3.18,2.84,48,1,true),stone,0,1.48,0)
  }else throw new RangeError('unknown wonder')
  const height=Math.max(...[...batches.values()].flatMap(b=>b.parts.map(part=>part.top)))
  for(const [name,b] of batches){
    const geometry=new T.BufferGeometry()
    for(const key of ['position','normal','color','uv'])
      geometry.setAttribute(key,new T.Float32BufferAttribute(b[key],key==='uv'?2:3))
    // Keep every beam, column and roof intact. Draw complete pieces from
    // bottom to top without rebuilding vertices for every construction tick.
    const sorted=[],limits=Array(21).fill(0)
    for(const part of b.parts.sort((a,b)=>a.top-b.top)){
      for(let j=part.start;j<part.end;j++)sorted.push(b.index[j])
      const stage=Math.max(1,Math.ceil(part.top/height*20))
      for(let j=stage;j<=20;j++)limits[j]=sorted.length
    }
    geometry.setIndex(sorted)
    stages.set(geometry,{limits,variants:new Map()})
    if(kind==='colosseum')geometry.scale(1,1,.81)
    const mesh=new T.Mesh(geometry,finish(name))
    mesh.castShadow=mesh.receiveShadow=true
    mesh.name=kind+'-'+name
    root.add(mesh)
  }
  return root
}

export function wonderModel(kind,color){
  if(!templates.has(kind))templates.set(kind,build(kind))
  const root=templates.get(kind).clone()
  if(!dyes.has(color)){
    const dye=finish('reed').clone()
    dye.color.set(color)
    dyes.set(color,dye)
  }
  root.getObjectByName(kind+'-reed').material=dyes.get(color)
  return root
}

// A draw range belongs to its geometry. Only the small range wrappers are
// phase-specific, so two construction sites never alter each other's mesh.
export function wonderProgress(root,fraction){
  const level=Math.min(20,Math.max(0,Math.ceil(fraction*20)))
  for(const mesh of root.children){
    const base=mesh.userData.fullGeometry??mesh.geometry
    const plan=stages.get(base)
    if(!plan)continue
    mesh.userData.fullGeometry=base
    if(level===20){mesh.geometry=base;continue}
    if(!plan.variants.has(level)){
      const part=new T.BufferGeometry()
      for(const [key,value] of Object.entries(base.attributes))part.setAttribute(key,value)
      part.setIndex(base.index)
      part.setDrawRange(0,plan.limits[level])
      plan.variants.set(level,part)
    }
    mesh.geometry=plan.variants.get(level)
  }
}
