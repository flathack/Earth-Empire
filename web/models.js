import {isFort} from './forts.js'
import {isWonder} from './wonders.js'
import {wonderModel} from './wonder-models.js'
import {templeModel} from './temple.js'
import {hospitalModel} from './hospital.js'
import {universityModel} from './university.js'
import {houseModel} from './house.js'
import {civicModel} from './civic-models.js'
import {outcrop} from './outcrops.js'
import {farmModel} from './farm.js'
import {finishLodge} from './lodge.js'
import {person} from './people.js'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export const colors = [0x4398cc,0xc54d32,0xd4ac46,0x71b17b,0x9b76db,0xd97a33,0x42c8bb,0xe68ab4]
import {foliage} from './landscape.js'
const [leaves,leafPaint]=foliage()
leafPaint.vertexColors=true
const cache = new Map()
const paint = new T.MeshStandardMaterial({vertexColors:true,roughness:.89,side:T.DoubleSide})
const ball = new T.SphereGeometry(1,10,7)
const rod = new T.CylinderGeometry(.76,1,1,8)
const stone = new T.DodecahedronGeometry(1,1)
function part(group,shape,color,x,y,z,w,h,d,angle=0) {
  const geo=shape.clone()
  geo.scale(w,h,d).rotateZ(angle).translate(x,y,z)
  const c=new T.Color(color)
  const rgb=new Float32Array(geo.attributes.position.count*3)
  for(let i=0;i<rgb.length;i+=3)c.toArray(rgb,i)
  geo.setAttribute('color',new T.BufferAttribute(rgb,3))
  group.push(geo.index?geo.toNonIndexed():geo)
}
function batch(parts){
  const mesh=new T.Mesh(mergeGeometries(parts),paint)
  mesh.castShadow=mesh.receiveShadow=true
  return mesh
}
const cube=new T.BoxGeometry(1,1,1)
export function fortModel(kind,team){
  const key=kind+':'+team
  if(cache.has(key))return cache.get(key).clone()
  const pieces=[],root=new T.Group()
  const stone=[0xbba783,0xa18c6f,0xcbb998,0xb4a185]
  const block=(color,x,y,z,w,h,d)=>part(pieces,cube,color,x,y,z,w,h,d)
  const masonry=(x,width,rows,depth=width)=>{
    const narrow=depth!==width
    for(let i=0;i<rows;i++){
      const size=width*(1-.016*i),deep=depth*(1-.016*i)
      if(!narrow){
        block(stone[i%4],x,.15+i*.3,0,size,.292,deep)
        for(const s of [-1,1])block(0x736047,x+(i%2?.17:-.17)*size,.15+i*.3,s*deep*.5,.014,.29,.012)
      }else{
        // Two staggered stones per course keep the layers continuous along
        // the free wall direction.
        const split=.38+(i%2)*.24,seam=size*(split-.5)
        for(const [side,share,index] of [[-1,split,0],[1,1-split,1]]){
          const w=size*share
          block(stone[(i+index)%4],x+side*(size/2-w/2),.15+i*.3,0,w-.01,.292,deep)
        }
        for(const s of [-1,1])block(0x736047,x+seam,.15+i*.3,s*deep*.5,.014,.29,.012)
        block(0x736047,x+seam,.15+i*.3,0,.014,.29,deep+.006)
      }
    }
    const y=rows*.3
    block(0x766048,x,y,0,width+.1,.12,depth+.1)
    for(const a of [-1,1])for(const b of [-1,1])
      block(0xdac6a0,x+a*width*(narrow?.31:.36),y+.2,b*(narrow?depth*.3:width*.36),
        narrow?width*.27:width*.29,.36,narrow?depth*.27:width*.29)
    return y
  }
  if(kind==='gate'){
    for(const s of [-1,1])masonry(s*.98,.71,8)
    block(0x67452e,0,2.1,0,2.22,.28,.66)
    block(team,0,2.36,0,1.35,.2,.69)
    for(let i=-3;i<=3;i++)block(0x382e28,i*.17,1.88,0,.07,.29,.1)
  }else if(kind==='wall'){
    masonry(0,1.8,4,1.15)
  }else{
    const top=masonry(0,1.85,10)
    for(const s of [-1,1]){
      block(0x372d25,0,2.2,s*.84,.14,.53,.04)
      block(team,s*.86,2.23,0,.05,.97,.56)
    }
    block(0x62412d,0,top+.87,0,.08,1.95,.08)
    block(team,.45,top+1.5,0,.86,.54,.055)
    block(0xe4c483,.45,top+1.31,0,.87,.058,.06)
  }
  root.add(batch(pieces))
  cache.set(key,root)
  return root.clone()
}
export async function models(benchmark=false){
  const house=(await new GLTFLoader().loadAsync('/lodge.glb')).scene
  house.traverse(m=>{if(m.isMesh){m.material=paint;m.castShadow=m.receiveShadow=true}})
  if(!benchmark)finishLodge(house)
  return (e,gear)=>{
    if(!benchmark&&['gold','iron','stone'].includes(e.type))return outcrop(e.type,e.id)
    if(isFort(e.type))return fortModel(e.type,colors[e.owner])
    if(isWonder(e.type))return wonderModel(e.type,colors[e.owner])
    if(e.type==='temple')return templeModel(colors[e.owner])
    if(e.type==='priest'||e.type==='prophet')return person(false,colors[e.owner],e.id,'spear',e.type)
    if(e.type==='hospital')return hospitalModel(colors[e.owner])
    if(e.type==='university')return universityModel(colors[e.owner])
    if(e.type==='house')return houseModel(colors[e.owner],e.id)
    if(e.type==='settlement'||e.type==='capital')return civicModel(e.type,house,colors[e.owner])
    if(e.type==='farm'||e.type==='granary')return farmModel(e.type)
    if(!benchmark && (e.type==='villager'||e.type==='soldier'))
      return person(e.type==='soldier',colors[e.owner],e.id,gear,e.unit)
    const key=e.type+':'+e.owner+':'+(e.owner<0?e.id%4:0)
    if(cache.has(key))return cache.get(key).clone()
    const root=new T.Group(), p=[],team=colors[e.owner],skin=0xb47d59
    const soldier=e.type==='soldier'
    if(soldier||e.type==='villager'){
      for(const s of [-1,1]){
        const limb=[]
        part(limb,rod,0x573f2d,0,-.32,0,.088,.64,.09)
        part(limb,ball,0x392b24,0,-.64,.05,.097,.083,.16)
        const leg=batch(limb); leg.position.set(s*.115,.73,0);root.add(leg)
        part(p,rod,skin,s*.29,1.08,.04,.074,.53,.08,.15*s)
        part(p,ball,team,s*.24,1.31,0,.12,.14,.14)
      }
      part(p,rod,team,0,.99,0,.27,.68,.175)
      part(p,rod,0x563520,0,.96,0,.26,.085,.18)
      part(p,ball,skin,0,1.51,0,.15,.198,.155)
      part(p,ball,soldier?0x926038:0x36241b,0,1.60,-.03,.168,.146,.168)
      if(soldier){
        part(p,rod,0x6a462a,.325,1.29,.19,.026,2.52,.026)
        part(p,rod,0xb88f56,.325,2.59,.19,.056,.21,.057)
        part(p,ball,0x644327,-.3,1,.21,.34,.39,.066)
        part(p,ball,team,-.3,1,.24,.31,.36,.065)
        part(p,ball,0xbd9861,-.3,1,.3,.095,.095,.052)
      }
    }else if(e.type==='archery'){
      const shed=house.clone()
      shed.scale.set(.51,.52,.33)
      shed.position.z=-1.05
      root.add(shed)
      // Straw targets with painted linen faces, timber supports and stakes.
      const face=new T.CylinderGeometry(1,1,1,32).rotateX(Math.PI/2)
      for(const x of [-1.25,0,1.25]){
        for(const side of [-1,1])part(p,rod,0x684828,x+.2*side,.61,.94,.055,1.32,.055,.26*side)
        for(const [i,tint] of [0xa67a3e,0xdec99d,team,0xeee1bc,0x8c321f].entries()){
          const r=.495-i*.096
          part(p,face,tint,x,.99,i?1.12+i*.01:1,r,r,i?.012:.24)
        }
      }
      for(let i=0;i<24;i++)part(p,rod,0x936839,i*.16-1.84,.22,1.65,.066,.46+.08*Math.cos(i),.062)
    }else if(e.type==='town'||e.type==='barracks'){
      const hall=house.clone()
      hall.scale.setScalar(e.type==='town'?.86:.64)
      if(e.type==='barracks')hall.rotation.y=Math.PI/2
      root.add(hall)
      part(p,rod,0x664627,2.4,2.45,2.4,.065,4.9,.065)
      part(p,new T.BoxGeometry(),team,3.04,4.25,2.4,1.3,1,.04)
    }else if(e.type==='tree'||e.type==='berries'){
      const tree=e.type==='tree', clusters=[]
      let seed=127+e.id%4
      function rand(){seed=seed*16807%2147483647;return seed/2147483647}
      if(tree)part(p,rod,0x624a32,0,2,0,.24,4,.24)
      for(let i=0;i<24;i++){
        const a=i*2.4,r=rand()*(tree?1.9:.86),x=Math.sin(a)*r,z=Math.cos(a)*r
        const y=tree?3.5+rand()*1.7-r*.36:.37+rand()*.38
        if(tree){
          const branch=rod.clone(), direction=new T.Vector3(x,y-1.6,z)
          branch.scale(.072,direction.length(),.072)
          branch.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),direction.normalize()))
          part(p,branch,0x58442e,x/2,(y+1.6)/2,z/2,1,1,1)
        }
        const size=(.6+rand()*.57)*(tree?1:.47)
        part(clusters,leaves,new T.Color(tree?0x687d39:0x596933).multiplyScalar(rand()*.72+.47),x,y,z,size,size*.89,size,rand()*.8)
        if(!tree)part(p,ball,0xb12929,x,y+.31,z,.105,.1,.1)
      }
      const canopy=batch(clusters)
      canopy.material=leafPaint
      root.add(canopy)
    }else{
      for(let i=0;i<11;i++){
        const r=.55+(i%4)*.16
        part(p,stone,i%3?0x807d72:({gold:0xd9a442,iron:0x864526,stone:0xbab4a5}[e.type]??0x72695f),Math.sin(i*2.4),.15+i%3*.22,Math.cos(i*2.4),r*.87,r*.68,r*.97,i)
      }
    }
    root.add(batch(p))
    cache.set(key,root)
    return root.clone()
  }
}
