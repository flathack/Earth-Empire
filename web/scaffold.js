import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// Battered timber poles, pegged cross-braces and stacked planks. The low
// boundary stays visible while workers travel to the foundation.
const cache=new Map()
const mat=new T.MeshStandardMaterial({roughness:.91,vertexColors:true})
const up=new T.Vector3(0,1,0)
function frame(radius,high){
  const parts=[]
  function beam(a,b,size,color,flat=false){
    const from=new T.Vector3(...a),to=new T.Vector3(...b)
    const dir=to.clone().sub(from),middle=from.lerp(to,.5)
    const geometry=flat?new T.BoxGeometry(size,dir.length(),.082):
      new T.CylinderGeometry(size*.82,size,dir.length(),7)
    geometry.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,dir.normalize()))
    geometry.translate(middle.x,middle.y,middle.z)
    const colors=[],c=new T.Color(color)
    for(let i=0;i<geometry.attributes.position.count;i++)colors.push(c.r,c.g,c.b)
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    parts.push(geometry)
  }
  const r=radius*.79
  for(const s of [-1,1]){
    for(const x of [-r,0,r]){
      const h=high?2.16+x*.055:.62+.05*s*x
      beam([x,0,s*r],[x+.03,h,s*r],.064,0x765034)
      beam([x-.005,h-.19,s*r],[x,h-.1,s*r],.078,0xc0a37b)
    }
    beam([-r-.1,high?1.87:.25,s*r],[r+.1,high?1.88:.26,s*r],.059,0x946335)
    if(high){
      beam([-r,.15,s*(r+.05)],[r,1.90,s*(r+.05)],.046,0x81532c)
      beam([s*r,1.9,-r],[s*r,1.9,r],.068,0x91663f)
    }else{
      beam([s*r,.2,-r],[s*r,.21,r],.055,0x94683a)
      for(let j=0;j<4;j++)beam([s*r*.78,.08+j*.097,-.55],[s*r*.78,.08+j*.097,.76+.064*j],.21,j%2?0xa58055:0xb69267,true)
    }
  }
  const mesh=new T.Mesh(mergeGeometries(parts),mat)
  mesh.castShadow=mesh.receiveShadow=true
  return mesh
}
import {isWonder} from './wonders.js'
export function scaffold(type){
  const r=type==='wall'?.7:type==='tower'||type==='gate'?1.25:isWonder(type)?4:type==='settlement'?2.9:type==='farm'||type==='granary'||type==='house'?1.65:2
  if(!cache.has(r)){
    const group=new T.Group()
    group.add(frame(r,false),frame(r,true))
    cache.set(r,group)
  }
  return cache.get(r).clone()
}
