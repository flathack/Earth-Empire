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
  if(radius===4&&!home){
    // Stakes and cord mark four beds, with the paths left open.
    for(let i=0;i<4;i++){
      const point=(j,y)=>[3.85*Math.cos(i*Math.PI/2+.18+j*.30),y,3.85*Math.sin(i*Math.PI/2+.18+j*.30)]
      for(let j=0;j<=4;j++){
        beam(point(j,0),point(j,.55),.042,0x765034)
        if(j)beam(point(j-1,.37),point(j,.37),.014,0xd1b47e)
      }
    }
  }else if(radius===6){
    // Build the two long faces in bays with two tiers of bracing.
    // The front centre bay stays open even in the survey phase.
    function bay(a,b){
      const point=(p,y)=>[p[0],y,p[1]]
      for(const y of high?[1.98,3.54]:[.25])
        beam(point(a,y),point(b,y),.067,0x95623c)
      if(!high)return
      beam(point(a,.25),point(b,1.98),.047,0x81532c)
      beam(point(b,1.98),point(a,3.54),.047,0x81532c)
      for(const p of [a,b])beam(point(p,1.87),point(p,2.01),.078,0xc0a37b)
    }
    const x=4.26,z=3.48
    for(const s of [-1,1]){
      const face=[-x,-2.8,-1.4,1.4,2.8,x].map(u=>[u,s*z])
      const end=[-z,-z/2,0,z/2,z].map(v=>[s*x,v])
      for(const [u,v] of [...face,...end.slice(1,-1)])
        beam([u,0,v],[u,high?3.77:.62,v],.068,0x765034)
      for(let i=1;i<face.length;i++)if(i!==3||s<0)bay(face[i-1],face[i])
      for(let i=1;i<end.length;i++)bay(end[i-1],end[i])
    }
  }else if(radius===12){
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
import {scenery,sceneryNode} from './scenery.js'
const names=new Map([[.7,'wall'],[1.25,'tower'],[1.65,'house'],[2,'barracks'],[2.9,'settlement'],[4,'babel'],[6,'hall'],[12,'arena']])
export function scaffold(type,arena,housing){
  const home=type==='house'&&housing===1
  const continental=type==='colosseum'&&arena===2
  const r=housing===2?6:housing===1?4:continental?12:type==='wall'?.7:type==='tower'||type==='gate'?1.25:isWonder(type)?4:type==='settlement'?2.9:type==='farm'||type==='granary'||type==='house'?1.65:2
  const field=housing===1&&!home
  const key=home?'house':field?'field':r
  if(!cache.has(key)){
    const name=home?'home':field?'field':names.get(r)
    const [low,high]=['low','high'].map(stage=>scenery(`scaffold-${name}-${stage}`))
    const group=new T.Group()
    if(low&&high)group.add(sceneryNode(low),sceneryNode(high))
    else group.add(frame(r,false,home),frame(r,true,home))
    cache.set(key,group)
  }
  return cache.get(key).clone()
}
