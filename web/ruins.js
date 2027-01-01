import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {finish} from './house.js'
import {arenaAspect} from './wonders.js'
import {footprint} from './construction.js'
import {ruinId,scenery,sceneryNode} from './scenery.js'

const RUIN_TYPES=new Set([
  'wall','gate','tower','babel','ishtar','zeus','alexandria','pharos','colosseum',
  'dock','navalYard','airfield','house','settlement','capital','barracks','archery','stable','siege','town','farm','granary',
  'temple','hospital','university',
])
export const hasRuin=type=>RUIN_TYPES.has(type)
const templates=new Map()
const stone=[0x8e897d,0x77746a,0x9c9380,0x69675f,0x847d6e]
const charred=[0x2b2521,0x382e27,0x49382d]
const rubbleTypes=new Set(['navalYard','airfield','wall','gate','tower','house','settlement','capital','town','barracks','archery','stable','siege','granary','temple','hospital','university'])
const wonders=new Set(['babel','ishtar','zeus','alexandria','pharos','colosseum'])

function sequence(seed){
  seed^=seed>>>16;seed=Math.imul(seed,0x45d9f3b);seed^=seed>>>16
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}
function seedFor(type){
  let h=2166136261
  for(const c of type)h=Math.imul(h^c.charCodeAt(0),16777619)>>>0
  return h
}
function workshop(){
  const parts=new Map()
  function add(g,tint,material){
    const c=new T.Color(tint),rgb=new Float32Array(g.attributes.position.count*3)
    for(let i=0;i<rgb.length;i+=3)c.toArray(rgb,i)
    g.setAttribute('color',new T.BufferAttribute(rgb,3))
    const batch=parts.get(material)??[]
    batch.push(g.index?g.toNonIndexed():g)
    parts.set(material,batch)
  }
  function finishBatch(){
    const root=new T.Group()
    for(const [material,pieces] of parts){
      const mesh=new T.Mesh(mergeGeometries(pieces),material)
      mesh.castShadow=mesh.receiveShadow=true
      root.add(mesh)
    }
    return root
  }
  return {add,finishBatch}
}
function block(w,rand,size,x,z,angle,height,depth,wid,color,kind='clay'){
  const g=new T.BoxGeometry(wid,height,depth)
  g.rotateZ((rand()-.5)*.22).rotateY(angle)
  g.translate(x,height*.34+rand()*height*.12,z)
  w.add(g,color,finish(kind))
}
function beam(w,rand,size,x,z,angle,length,color){
  const g=new T.CylinderGeometry(.035*size,.045*size,length,7)
  g.rotateZ(Math.PI/2+(rand()-.5)*.38).rotateY(angle)
  g.translate(x,.07*size+rand()*.08*size,z)
  // A nearly level timber on a large ruin must not hover above the ground.
  g.computeBoundingBox()
  if(g.boundingBox.min.y>0)g.translate(0,-g.boundingBox.min.y,0)
  w.add(g,color,finish('wood'))
}
function rock(w,rand,size,x,z,r,color){
  const g=new T.DodecahedronGeometry(r,0)
  g.scale(1,.48+rand()*.42,.75+rand()*.4).rotateY(rand()*6.283)
  g.translate(x,r*.38,z)
  w.add(g,color,finish('clay'))
}
function build(type,arena,housing){
  const rand=sequence(seedFor(type))
  const w=workshop(),r=footprint({type,housing}),size=Math.max(.52,r*.92)
  const clay=finish('clay'),wood=finish('wood')
  if(housing===2){
    // Preserve the actual perimeter and open doorway. Fragments stay at
    // masonry scale rather than inflating the compact lodge's debris.
    for(const sign of [-1,1]){
      for(let i=0;i<10;i++){
        const x=(i-4.5)*.8
        if(sign>0&&Math.abs(x)<1)continue
        block(w,rand,size,x,sign*2.39,0,.24+rand()**2*1.12,.32,.76,stone[i%5])
      }
      for(let i=0;i<6;i++)
        block(w,rand,size,sign*3.86,(i-2.5)*.76,0,.22+rand()**2*1.4,.74,.34,stone[i%5])
      for(let i=0;i<4;i++)
        beam(w,rand,2.6,sign*(1+rand()*1.7),rand()*3-1.5,rand()*Math.PI,1.55+rand()*1.5,charred[i%3])
    }
    for(let i=0;i<48;i++)
      rock(w,rand,size,rand()*8.64-4.32,rand()*6.6-3.3,.09+.28*rand(),stone[i%5])
    return w.finishBatch()
  }
  if(type==='colosseum'&&arena===2){
    // Leave broken piers on the original ellipse, with human-scale debris.
    for(let i=0;i<32;i++){
      const a=(i+.5)*Math.PI/16,x=Math.sin(a),z=Math.cos(a)*arenaAspect
      const h=.24+rand()**3*2.7
      block(w,rand,size,x*10.88,z*10.88,a,h,.77,.62,stone[i%5])
      for(let j=0;j<4;j++){
        const d=6+rand()*5.13
        rock(w,rand,size,x*d+z*(rand()-.5),z*d-x*(rand()-.5),.18+.3*rand(),stone[j])
      }
      if(i%3===0)beam(w,rand,size,x*8,z*8,a,2.4,charred[i%3])
    }
    return w.finishBatch()
  }
  if(wonders.has(type)){
    // Wide plinth blocks, broken drums and charred lifting beams.
    for(let i=0;i<10;i++){
      const a=i*2.39996+rand()*.55,d=size*(.24+.54*Math.sqrt(rand())),s=size*(.14+.11*rand())
      const g=new T.BoxGeometry(s*1.7,s*.72,s)
      g.rotateY(a).translate(Math.cos(a)*d,s*.32,Math.sin(a)*d)
      w.add(g,stone[(i+1)%stone.length],clay)
    }
    for(let i=0;i<3;i++){
      const a=1.1+i*2.05,x=Math.cos(a)*size*.38,z=Math.sin(a)*size*.38,len=size*(.36+.16*rand())
      const g=new T.CylinderGeometry(size*(.11+.025*rand()),size*(.12+.025*rand()),len,14)
      g.rotateZ(Math.PI/2+(rand()-.5)*.28).rotateY(a).translate(x,size*(.1+.03*i),z)
      w.add(g,0x9b917c,clay)
    }
    for(let i=0;i<5;i++){
      const a=rand()*6.283,d=size*(.25+.6*rand())
      beam(w,rand,size,Math.cos(a)*d,Math.sin(a)*d,a+1.2,size*(.9+.45*rand()),charred[i%3])
    }
    for(let i=0;i<8;i++){
      const a=rand()*6.283,d=size*(.3+.6*rand())
      rock(w,rand,size,Math.cos(a)*d,Math.sin(a)*d,size*(.07+.09*rand()),stone[i%stone.length])
    }
    return w.finishBatch()
  }
  if(type==='farm'&&housing===1){
    w.add(new T.CylinderGeometry(3.92,3.98,.09,48).translate(0,.01,0),0x6a543e,clay)
    // Keep the cross paths clear between the burned rows.
    for(const sx of [-1,1])for(const sz of [-1,1])for(let i=0;i<7;i++){
      const x=.81+.37*i,end=Math.sqrt(3.65**2-x*x)
      const g=new T.CylinderGeometry(.13,.16,end-.7,6).rotateX(Math.PI/2)
      w.add(g.translate(sx*x,.065,sz*(end+.7)/2),i%2?0x45352b:0x513f32,clay)
      for(let j=0;j<7;j++){
        const h=.08+rand()*.25
        const stalk=new T.CylinderGeometry(.012,.019,h,5).rotateX(rand()-.5)
        w.add(stalk.translate(sx*x,h*.5+.14,sz*(.85+rand()*(end-.85))),charred[j%3],wood)
      }
    }
    return w.finishBatch()
  }
  if(type==='farm'){
    // A low mound of straw and turned earth, with a few burnt fence stakes.
    const mound=new T.SphereGeometry(size*.78,12,6,.1,6.1,0,.55)
    mound.scale(1,.2,.83).translate(0,.02,0)
    w.add(mound,0x5b4a35,clay)
    for(let i=0;i<5;i++){
      const g=new T.CylinderGeometry(.026*size,.038*size,size*(.42+.25*rand()),6)
      g.rotateZ((rand()-.5)*.6).translate((rand()-.5)*size*1.25,size*.18,(rand()-.5)*size*1.15)
      w.add(g,charred[i%3],wood)
    }
    for(let i=0;i<7;i++){
      const a=rand()*6.283,d=size*(.15+.65*rand())
      const g=new T.ConeGeometry(size*.055,size*(.16+.18*rand()),5)
      g.rotateZ(Math.PI/2+(rand()-.5)*.4).rotateY(a).translate(Math.cos(a)*d,size*.05,Math.sin(a)*d)
      w.add(g,0x9f854d,wood)
    }
    for(let i=0;i<4;i++){
      const a=rand()*6.283,d=size*(.1+.55*rand())
      rock(w,rand,size,Math.cos(a)*d,Math.sin(a)*d,size*(.06+.07*rand()),stone[i%stone.length])
    }
    return w.finishBatch()
  }
  if(type==='dock'){
    // Snapped piles, scattered deck boards and a loose rope coil at the bank.
    for(let i=0;i<4;i++){
      const x=(i-1.5)*size*.39,z=(rand()-.5)*size*.34,h=size*(.52+.35*rand())
      const g=new T.CylinderGeometry(.045*size,.065*size,h,7)
      g.rotateZ((rand()-.5)*.35).translate(x,h*.36,z)
      w.add(g,i%2?0x5a402d:0x6d4c33,wood)
    }
    for(let i=0;i<5;i++){
      const a=rand()*6.283,d=size*(.12+.6*rand()),g=new T.BoxGeometry(size*(.6+.55*rand()),.045*size,size*.16)
      g.rotateY(a).rotateZ((rand()-.5)*.35).translate(Math.cos(a)*d,.06*size+rand()*.05,Math.sin(a)*d)
      w.add(g,i%2?0x8a6845:0x6c5038,wood)
    }
    const ring=new T.TorusGeometry(size*.13,.025*size,5,12).rotateX(Math.PI/2).translate(size*.2,.05*size,-size*.12)
    w.add(ring,0xb99c6e,wood)
    for(let i=0;i<3;i++){
      const a=rand()*6.283,d=size*(.2+.5*rand())
      rock(w,rand,size,Math.cos(a)*d,Math.sin(a)*d,size*(.07+.06*rand()),stone[i])
    }
    return w.finishBatch()
  }
  if(rubbleTypes.has(type)){
    // Uneven masonry stubs, fallen blocks and blackened roof timbers.
    const stubs=type==='wall'?2:type==='gate'||type==='tower'?4:3
    for(let i=0;i<stubs;i++){
      const a=i*6.283/stubs+rand()*.65,d=size*(.33+.17*rand()),h=size*(.28+.45*rand())
      block(w,rand,size,Math.cos(a)*d,Math.sin(a)*d,a+.45,Math.min(h,size*.78),size*.18,size*(.36+.32*rand()),stone[i%stone.length])
    }
    const blocks=size<.8?5:type==='house'||type==='town'||type==='capital'||type==='settlement'?8:7
    for(let i=0;i<blocks;i++){
      const a=rand()*6.283,d=size*(.08+.67*rand()),s=size*(.09+.13*rand())
      const g=new T.BoxGeometry(s*(1.1+.8*rand()),s*.55,s*(.72+.55*rand()))
      g.rotateY(rand()*6.283).rotateZ((rand()-.5)*.32).translate(Math.cos(a)*d,s*.26,Math.sin(a)*d)
      w.add(g,stone[(i+2)%stone.length],clay)
    }
    for(let i=0;i<(size<.8?1:3);i++){
      const a=rand()*6.283,d=size*(.16+.5*rand())
      beam(w,rand,size,Math.cos(a)*d,Math.sin(a)*d,rand()*6.283,size*(.55+.6*rand()),charred[i%3])
    }
    for(let i=0;i<6;i++){
      const a=rand()*6.283,d=size*(.15+.68*rand())
      rock(w,rand,size,Math.cos(a)*d,Math.sin(a)*d,size*(.05+.06*rand()),stone[(i+1)%stone.length])
    }
    return w.finishBatch()
  }
  // A conservative fallback for future mapped buildings.
  rock(w,rand,size,0,0,size*.32,stone[0])
  beam(w,rand,size,0,0,.4,size*.75,charred[0])
  return w.finishBatch()
}

export function ruinModel(type,arena,housing){
  if(!hasRuin(type))return null
  const key=type==='colosseum'&&arena===2?'continental-colosseum':housing===1?'continental-'+type:
    housing===2?'continental-'+type:type
  if(!templates.has(key))templates.set(key,build(type,arena,housing))
  return templates.get(key).clone()
}

export function ruins(scene,height,limit=48){
  const active=[]
  function add({id,type,x,z,facing,angle,arena,housing,epoch,aviation}){
    if(!hasRuin(type)||!Number.isFinite(x)||!Number.isFinite(z))return
    const asset=ruinId(type,{arena,housing,epoch,aviation})
    let node
    const parts=asset&&scenery(asset,()=>{
      // The procedural ruin stays until the file is there.
      if(!active.includes(node))return
      node.clear()
      if(Number.isFinite(angle))node.rotation.y=angle
      node.add(sceneryNode(scenery(asset)))
    })
    node=parts?new T.Group().add(sceneryNode(parts)):ruinModel(type,arena,housing)
    node.position.set(x,height(x,z),z)
    // External ruins and large plots keep the angle of the lost building.
    const exact=type==='colosseum'&&arena===2||housing===2||type==='farm'&&housing===1
    node.rotation.y=(exact||parts)&&Number.isFinite(angle)?angle:exact?0:Number.isFinite(facing)?facing:(seedFor(type)+Number(id||0)*1.6180339887)%6.283185307
    scene.add(node)
    active.push(node)
    if(active.length>limit){
      const old=active.shift()
      scene.remove(old)
    }
  }
  function reset(){
    for(const node of active)scene.remove(node)
    active.length=0
  }
  return {add,reset,count:()=>active.length}
}
