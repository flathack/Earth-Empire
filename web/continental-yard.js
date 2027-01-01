import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {kernel} from './kernel.js'
import {hallParts} from './hall-parts.js'
import {finish} from './house.js'
import {stableHorse} from './mounts.js'
import {levelsFor} from './mount-shapes.js'
import {epochStyle} from './epoch-style.js'

const templates=new Map(),dyes=new Map(),variants=new WeakMap()
const horseMaterial=new T.MeshStandardMaterial({roughness:.82,vertexColors:true,side:T.DoubleSide})
export function stallHorse(far,x=-3,y=.14,z=1.66){
  const horse=stableHorse(0x865434),parts=[]
  horse.position.set(x,y,z)
  horse.updateMatrixWorld()
  horse.traverse(m=>{
    if(!m.isMesh||far&&m.userData.fine)return
    const g=(levelsFor(m.geometry)?.[far?2:1]??m.geometry).clone().applyMatrix4(m.matrixWorld)
    const rgb=new Float32Array(g.attributes.position.count*3)
    for(let i=0;i<rgb.length;i+=3)m.material.color.toArray(rgb,i)
    g.setAttribute('color',new T.BufferAttribute(rgb,3))
    parts.push(g.index?g.toNonIndexed():g)
  })
  const mesh=new T.Mesh(mergeGeometries(parts),horseMaterial)
  mesh.name='stall-horse'
  mesh.castShadow=mesh.receiveShadow=true
  return mesh
}

// Two separate sheds leave a roofless passage even for a loaded siege tower.
// Right wing is stores, left wing contains two stalls or a wheelwright's bay.
function build(type,style,far){
  const stable=type==='stable',industrial=style>=(stable?2:3)
  const {box,block,stripe,disc,add,assemble}=hallParts(type,8165)
  const oak=industrial?0x4b4842:0x70462c,iron=0x343737,brass=0xc6a459
  const wall=industrial?0x9f6250:style?0xc2b49a:0xdfbe8b
  const roof=(stable?[0xc29d5e,0x96432b,0x505e67,0x687976]:
    [0x965132,0x704331,0x605854,0x485c60,0x59626e,0x65727c])[style]
  const eave=stable?2.75:3.26,pitch=industrial?.24:stable?.48:.39
  const ridge=eave+1.23*Math.tan(pitch)
  const slab=0x958978
  for(const s of [-1,1]){
    const x=3*s
    block(x,.06,0,2.4,.16,6.56,slab)
    block(x,eave/2,-3.15,2.4,eave,.2,wall)
    block(4.1*s,eave/2,0,.2,eave,6.28,wall)
    for(const z of [-3.1,-1.55,0,1.55,3.1]){
      box(s*1.9,eave/2,z,.2,eave,.18,oak)
      block(s*1.9,.26,z,.24,.3,.22,slab)
      if(!far)box(s*1.9,eave-.36,z+(z>0?-.3:.3),.125,.85,.115,oak,'wood',z>0?-.78:.78)
    }
    for(const side of [-1,1]){
      box(x+side*1.09,eave-.07,0,.2,.22,6.64,oak)
      const rows=far?1:7
      for(let i=0;i<rows;i++){
        const d=1.23*(i+.5)/rows
        box(x+side*d,ridge-d*Math.tan(pitch),0,1.23/rows/Math.cos(pitch)+.015,.13,6.85,
          roof,stable&&!style?'reed':'clay',0,-side*pitch)
      }
      for(const z of [-3.26,3.26]){
        box(x+side*.615,ridge-.615*Math.tan(pitch)-.04,z,1.26/Math.cos(pitch),.17,.18,oak,'wood',0,-side*pitch)
        if(!far)for(let i=0;i<9;i++){
          const d=.126*(i+.5),h=(1.23-d)*Math.tan(pitch)
          box(x+side*d,eave+h/2,z-.04,.125,h,.095,oak)
        }
      }
    }
    box(x,ridge+.05,0,.18,.17,6.94,industrial?iron:oak)
    box(x,eave-.14,3.17,2.39,.24,.18,oak)
    stripe(x,eave-.14,3.27,2.18,.107,.04)
  }
  // Full-height store on the right, with a window facing the lane.
  for(const z of [-2.32,2.32])block(1.91,eave/2,z,.18,eave,1.53,wall)
  block(1.91,.54,0,.18,1.08,3.1,wall)
  block(1.91,(eave+2.18)/2,0,.18,eave-2.18,3.1,wall)
  box(1.93,1.63,0,.06,1.1,3.1,0x253035)
  for(let i=-3;i<=3;i++)box(1.875,1.63,i*.4,.09,1.1,.055,oak)
  block(3,(eave+2.34)/2,3.1,1.1,eave-2.34,.2,wall)
  for(const s of [-1,1]){
    block(3+s*.875,eave/2,3.1,.65,eave,.2,wall)
    box(3+s*.608,1.24,3.22,.116,2.2,.12,oak)
  }
  for(let i=0;i<8;i++)box(3+(i-3.5)*.1375,1.24,3.13,.1375,2.2,.12,oak,'door')
  for(const y of [.48,1.98])box(3,y,3.21,1.08,.12,.04,iron)
  disc(3.38,1.17,3.237,.063,.085,brass)
  if(stable){
    // Split the 6.1 m shed into two full-depth bays with sliding half gates.
    for(const y of [.42,.8,1.18]){
      box(-2.97,y,0,2.12,.14,.12,oak)
      box(-1.91,y,0,.12,.14,6.18,oak)
      box(-3,y,3.13,2.12,.135,.11,oak)
    }
    for(const x of [-3.98,-2.02])box(x,1.4,3.13,.16,2.64,.15,oak)
    for(let i=0;i<12;i++)box(-3+(i-5.5)*.16,.65,3.08,.153,1.02,.08,oak)
    if(!far)box(-3,.68,3.202,1.94,.09,.055,oak,'wood',0,.39)
    for(let i=0;i<3;i++)box(-3,.39,-2.35+i*.58,1.82,.5,.56,0xc4994d,'reed')
    add(new T.TorusGeometry(.164,.032,7,24,Math.PI*1.53).rotateZ(Math.PI*.735),-3,eave-.14,3.32,brass,'wood')
  }else{
    // Bench, spare spokes, a pair of finished wheels and the forge flue.
    for(const z of [-2.72,-.3,1.4,2.8])for(const x of [-3.79,-2.31])
      box(x,.57,z,.135,.86,.135,oak)
    for(const z of [-1.5,2.1])box(-3,1.03,z,1.78,.14,z<0?2.69:1.75,oak)
    for(const x of [-3.6,-2.42]){
      add(new T.TorusGeometry(.49,.07,6,far?12:28),x,.71,3.11,iron,'wood')
      disc(x,.71,3.11,.115,.26,oak)
      for(let i=0;i<(far?3:6);i++)box(x,.71,3.11,.94,.062,.08,oak,'wood',0,i*Math.PI/(far?3:6))
    }
    for(let i=0;i<5;i++)box(-3.56+.21*i,1.17,2.05,.14,.14,1.43,oak)
    block(3.64,2.2,-2.08,.56,4.4,.68,wall)
    for(const y of [4.1,4.39])block(3.64,y,-2.08,.7,.13,.8,slab)
    if(industrial)for(let i=0;i<3;i++)block(3.64,4.86,-2.31+i*.23,.135,.84,.14,iron)
    if(style>=4)for(const z of [-1.65,1.65]){
      block(-3,ridge+.23,z,1.1,.45,1.65,iron)
      block(-3,ridge+.5,z,1.25,.1,1.79,roof)
    }
  }
  const root=assemble()
  if(stable)root.add(stallHorse(far))
  return root
}

export function yardModel(type,team,epoch){
  const style=type==='stable'?epochStyle(epoch):kernel.workshop_style(epoch)
  const key=type+style
  if(!templates.has(key)){
    const near=build(type,style,false),far=build(type,style,true)
    for(const part of near.children){
      const pair=[part.geometry,far.getObjectByName(part.name).geometry]
      for(const geometry of pair)variants.set(geometry,pair)
    }
    templates.set(key,near)
  }
  const root=templates.get(key).clone()
  if(!dyes.has(team)){
    const material=finish('wood').clone()
    material.color.set(team)
    dyes.set(team,material)
  }
  root.getObjectByName(type+'-team').material=dyes.get(team)
  return root
}

export function yardDetail(node,distance,lite){
  const far=!!kernel.workshop_far(distance,lite,node.userData.yardFar)
  if(node.userData.yardFar===far)return
  node.userData.yardFar=far
  for(const part of node.children){
    const pair=variants.get(part.geometry)
    if(pair)part.geometry=pair[Number(far)]
  }
}
