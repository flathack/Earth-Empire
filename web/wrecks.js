import {hunterWreck} from './hunter-model.js'
import * as T from 'three'
import {kernel} from './kernel.js'
import {raftWreck} from './raft-wreck.js'
import {ferryWreck} from './ferry-wreck.js'
import {frigateWreck} from './frigate-wreck.js'
import {finish} from './house.js'
import {hull} from './skiff.js'
import {boatTier} from './model-key.js'
import {scenery,sceneryNode} from './scenery.js'

const water=-.32
const templates=new Map()
let baseHull
const wreckMaterial=finish('wood').clone()
wreckMaterial.color.setHex(0xa39c91)
wreckMaterial.roughness=.96
const charred=[0x322b26,0x473b31,0x5d4a3a,0x74614d]

function workshop(){
  const parts=[]
  function add(geometry,tint){
    const color=new T.Color(tint),rgb=new Float32Array(geometry.attributes.position.count*3)
    for(let i=0;i<rgb.length;i+=3)color.toArray(rgb,i)
    geometry.setAttribute('color',new T.BufferAttribute(rgb,3))
    parts.push(geometry.index?geometry.toNonIndexed():geometry)
  }
  function beam(a,b,r,tint){
    const from=new T.Vector3(...a),to=new T.Vector3(...b),length=from.distanceTo(to)
    const g=new T.CylinderGeometry(r*.92,r,length,7)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),to.clone().sub(from).normalize()))
    add(g.translate(...from.add(to).multiplyScalar(.5).toArray()),tint)
  }
  function box(w,h,d,x,y,z,ry,rz,tint){
    add(new T.BoxGeometry(w,h,d).rotateZ(rz).rotateY(ry).translate(x,y,z),tint)
  }
  function finishBatch(){
    if(!parts.length)return new T.Group()
    const mesh=new T.Mesh(merge(parts),wreckMaterial)
    mesh.castShadow=mesh.receiveShadow=true
    const group=new T.Group()
    group.add(mesh)
    return group
  }
  return {add,beam,box,finishBatch}
}

function merge(parts){
  // Already-merged batches are uncommon here; combine by vertex attributes.
  if(parts.length===1)return parts[0]
  const positions=[],normals=[],uvs=[],colors=[],indices=[]
  let offset=0
  for(const g of parts){
    const p=g.attributes.position,n=g.attributes.normal,u=g.attributes.uv,c=g.attributes.color
    for(let i=0;i<p.count;i++){
      positions.push(p.getX(i),p.getY(i),p.getZ(i))
      normals.push(n.getX(i),n.getY(i),n.getZ(i))
      uvs.push(u.getX(i),u.getY(i))
      colors.push(c.getX(i),c.getY(i),c.getZ(i))
    }
    const index=g.index
    for(let i=0;i<(index?.count??p.count);i++)indices.push((index?index.getX(i):i)+offset)
    offset+=p.count
  }
  const out=new T.BufferGeometry()
  out.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  out.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  out.setAttribute('uv',new T.Float32BufferAttribute(uvs,2))
  out.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  out.setIndex(indices)
  return out
}

function build(transport,tier){
  baseHull??=hull()
  const root=new T.Group(),tilt=new T.Group(),rig=new T.Group()
  const wood=workshop()
  // Splintered hull ribs and a snapped mast or superstructure remnant.
  for(let i=0;i<4;i++){
    const x=-1.1+i*.68
    wood.box(.07,.34+.08*(i%2),.09,x,.28+(i%2)*.04,(i%2?1:-1)*.31,-.35+i*.12,
      (i%2?1:-1)*.52,charred[i])
  }
  if(transport){
    wood.box(1.15,.07,.62,-.1,.34,0,.2,.12,charred[2])
    wood.beam([-.35,.38,0],[-.12,.95,.22],.045,charred[0])
    wood.box(.31,.08,.74,-.95,.34,0,-.15,-.12,charred[3])
  }else if(tier<3){
    wood.beam([.12,.35,0],[-.18,.94,.18],.035,charred[0])
    wood.beam([-.72,.32,.16],[-1.38,.5,-.15],.032,charred[2])
    if(tier>=1)wood.box(.52,.055,.2,-.5,.34,.14,.5,.32,charred[3])
    if(tier>=2)wood.beam([-.84,.36,-.22],[-1.3,.6,-.34],.03,charred[1])
  }else if(tier===3){
    wood.box(.58,.35,.54,-.55,.52,0,.1,.26,charred[1])
    wood.beam([-1.02,.34,0],[-.82,.88,.16],.07,charred[0])
    wood.box(.22,.06,.3,.45,.28,-.2,.7,.18,charred[2])
  }else{
    wood.box(.75,.28,.58,-.38,.47,0,.1,.18,charred[1])
    wood.box(.1,.62,.1,-.42,.6,.12,.35,.35,charred[0])
    wood.box(.32,.05,.12,-.58,.78,-.08,.75,.3,charred[2])
    wood.beam([.25,.3,.15],[.56,.68,.34],.04,charred[3])
  }
  // A few loose planks and hull splinters in the water around the wreck.
  for(let i=0;i<3;i++){
    const a=1.1+i*2.08
    wood.box(.62+i*.08,.035,.13,Math.cos(a)*.66,.16+Math.sin(a)*.06,
      Math.sin(a)*.66,a,.12,charred[i%4])
  }
  const debris=wood.finishBatch()
  const hullMesh=baseHull.clone()
  hullMesh.material=wreckMaterial
  rig.add(hullMesh,debris)
  rig.scale.setScalar(transport?.83:.68)
  rig.rotation.y=-Math.PI/2
  tilt.position.y=water
  tilt.rotation.set(.1+.025*(tier%2),.0,.28+.035*tier)
  tilt.add(rig)
  root.add(tilt)
  return root
}

function navalWreck(transport,level){
  const w=workshop()
  if(transport)ferryWreck(w,level)
  else if(level<2)raftWreck(w,level===1)
  else frigateWreck(w,level)
  const root=new T.Group(),tilt=w.finishBatch()
  // wreck_pose chooses draft by frigate class. Match transport hulls
  // to the corresponding oared, sail or steel displacement.
  if(transport)root.userData.draftClass=level<=2?2:level===3?5:8
  else{
    root.name=level?'frigate-wreck-'+level:'war-raft-wreck'
    root.userData.frigateLevel=level
    root.userData.draftClass=level
  }
  tilt.position.y=water
  root.add(tilt)
  return root
}

export function wreckModel(transport=false,level=0,warRaft=false,hunter=false,ocean=false){
  if(hunter&&!warRaft&&!transport)return hunterWreck(level,ocean)
  const armed=warRaft&&!transport
  const count=transport?kernel.ferry_count():armed?kernel.frigate_count():0
  const tier=!count?boatTier(level):Number.isInteger(level)&&level>=0&&level<count?level:0
  const key=armed?'armed-'+tier:transport?'transport-'+tier:String(tier)
  if(!templates.has(key)){
    const root=armed||transport&&tier>0?navalWreck(transport,tier):build(transport,tier)
    if(transport){
      root.name='transport-wreck-'+tier
      root.userData.ferryLevel=tier
    }
    templates.set(key,root)
  }
  return templates.get(key).clone()
}

export function wreckId(transport,level=0,warRaft=false,hunter=false){
  const tier=n=>Number.isInteger(level)&&level>=0&&level<n?level:0
  if(transport)return 'wreck-ferry-'+tier(6)
  if(warRaft)return 'wreck-naval-'+tier(11)
  return hunter?'wreck-hunter-'+tier(3):'wreck-fishing-'+boatTier(level)
}

export function wrecks(scene,limit=32,mask){
  const active=[]
  function add({id,x,z,y=0,facing=0,transport=false,level=0,warRaft=false,hunter=false,ocean=false}){
    if(!Number.isFinite(x)||!Number.isFinite(z)||!Number.isFinite(y)||!Number.isFinite(facing))return
    const node=wreckModel(transport,level,warRaft,hunter,ocean)
    const asset=wreckId(transport,level,warRaft,hunter)
    const replace=()=>{
      // Keep the heaving joint. Its origin lies on the waterline.
      const tilt=node.children[0]
      tilt.clear()
      tilt.add(sceneryNode(scenery(asset)))
      mask?.apply(node)
    }
    if(scenery(asset,()=>{if(active.includes(node))replace()}))replace()
    else mask?.apply(node)
    node.userData.wreck=id
    node.position.set(x,y,z)
    node.rotation.y=facing
    node.userData.baseY=node.children[0].position.y
    scene.add(node)
    active.push(node)
    if(active.length>limit){
      const old=active.shift()
      scene.remove(old)
    }
  }
  function update(ms){
    const seconds=ms*.001
    for(const node of active){
      const tilt=node.children[0],seed=(Number(node.userData.wreck)||0)*.37
      if(node.userData.draftClass!==undefined){
        node.userData.start??=ms
        const ptr=kernel.wreck_pose(node.userData.draftClass,node.userData.wreck,ms-node.userData.start)
        const pose=new Float64Array(kernel.memory.buffer,ptr,3)
        tilt.position.y=node.userData.baseY+pose[0]
        tilt.rotation.set(pose[1],0,pose[2])
        continue
      }
      tilt.position.y=node.userData.baseY+.015*Math.sin(seconds*1.15+seed)
      tilt.rotation.x=.1+.035*Math.sin(seconds*.77+seed)
      tilt.rotation.z=.3+.025*Math.cos(seconds*.91+seed)
    }
  }
  function reset(){
    for(const node of active)scene.remove(node)
    active.length=0
  }
  return {add,update,reset,count:()=>active.length}
}
