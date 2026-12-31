import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// Battered timber poles, pegged cross-braces and stacked planks. The low
// boundary stays visible while workers travel to the foundation.
const cache=new Map()
const mat=new T.MeshStandardMaterial({roughness:.91,vertexColors:true})
const up=new T.Vector3(0,1,0)
function frame(radius,high,home=false){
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
  const r=home?2.62:radius*.79
  if(radius===12){
    const point=(i,y)=>[11.78*Math.sin(i*Math.PI/16),y,11.78*arenaAspect*Math.cos(i*Math.PI/16)]
    for(let i=0;i<32;i++){
      if(i%8===0||i%8===7)continue
      const top=high?3.9:.67
      for(const j of [i,i+1])beam(point(j,0),point(j,top),.085,0x765034)
      for(const y of high?[1.85,3.8]:[.4])beam(point(i,y),point(i+1,y),.072,0xa58055)
      if(high)beam(point(i,.2),point(i+1,3.75),.057,0x81532c)
    }
  }else for(const s of [-1,1]){
    // Leave both mirrored front entrances free throughout construction.
    const porch=home&&s>0
    for(const x of porch?[-r,-1.65,1.65,r]:[-r,0,r]){
      const h=high?2.16+x*.055:.62+.05*s*x
      beam([x,0,s*r],[x+.03,h,s*r],.064,0x765034)
      beam([x-.005,h-.19,s*r],[x,h-.1,s*r],.078,0xc0a37b)
    }
    const spans=porch?[[-r-.1,-1.65],[1.65,r+.1]]:[[-r-.1,r+.1]]
    for(const [left,right] of spans){
      beam([left,high?1.87:.25,s*r],[right,high?1.88:.26,s*r],.059,0x946335)
      if(high)beam([left+.1,.15,s*(r+.05)],[right-.1,1.90,s*(r+.05)],.046,0x81532c)
    }
    if(high){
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
import {isWonder,arenaAspect} from './wonders.js'
export function scaffold(type,arena,housing){
  const home=type==='house'&&housing===1
  const continental=type==='colosseum'&&arena===2
  const r=home?4:continental?12:type==='wall'?.7:type==='tower'||type==='gate'?1.25:isWonder(type)?4:type==='settlement'?2.9:type==='farm'||type==='granary'||type==='house'?1.65:2
  const key=home?'house':r
  if(!cache.has(key)){
    const group=new T.Group()
    group.add(frame(r,false,home),frame(r,true,home))
    cache.set(key,group)
  }
  return cache.get(key).clone()
}
