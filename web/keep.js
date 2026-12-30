import * as T from 'three'
import {kernel} from './kernel.js'
import {surfaceLayers} from './surface.js'

export const keeps={
  town:{x:-2.25,z:-2.2,width:1.45,height:5.5,pillar:1.65,front:3.35},
  barracks:{x:-1.9,z:-1.9,width:1.15,height:5.1,pillar:1.35,front:2.85}
}
const geometryCache=new Map(),variants=new WeakMap()
let sandstone

// A course is 25 cm high. Project each face in local metres before rotating
// it around the tower, keeping courses level through the window reveals.
function masonry(type,near){
  const {width,height,x:cx,z:cz,pillar,front}=keeps[type]
  const vertices=[],colors=[],uv=[],indices=[]
  const body=0xaaa799,trim=0xc6bfb1,base=0x8e8d81
  const half=width/2
  let side=0
  function face(color,points,plane){
    const first=vertices.length/3
    const tint=new T.Color(color)
    for(const [x,y,z] of points){
      const shade=.64+.36*T.MathUtils.smoothstep(y,0,1.15)
      colors.push(tint.r*shade,tint.g*shade,tint.b*shade)
      if(plane===0)uv.push(z+.17,y)
      else if(plane===1)uv.push(x+.17,z+.13)
      else uv.push(x+.17,y)
      if(side===0)vertices.push(x,y,z)
      else if(side===1)vertices.push(z,y,-x)
      else if(side===2)vertices.push(-x,y,-z)
      else vertices.push(-z,y,x)
    }
    indices.push(first,first+1,first+2,first,first+2,first+3)
  }
  function block(color,x,y,z,w,h,d){
    const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2,f=z+d/2,k=z-d/2
    face(color,[[l,b,f],[r,b,f],[r,t,f],[l,t,f]],2)
    face(color,[[r,b,k],[l,b,k],[l,t,k],[r,t,k]],2)
    face(color,[[l,b,k],[l,b,f],[l,t,f],[l,t,k]],0)
    face(color,[[r,b,f],[r,b,k],[r,t,k],[r,t,f]],0)
    face(color,[[l,t,f],[r,t,f],[r,t,k],[l,t,k]],1)
    face(color,[[l,b,k],[r,b,k],[r,b,f],[l,b,f]],1)
  }
  function course(color,b,t,overhang){
    block(color,0,(b+t)/2,0,width+overhang*2,t-b,width+overhang*2)
  }
  course(base,-.09,.43,.115)
  course(trim,.43,.57,.065)
  course(body,.57,1.9,0)
  course(body,1.9,height-.32,-.115)
  course(base,height-.32,height-.21,.045)
  course(trim,height-.21,height-.08,.095)
  course(body,height-.08,height+.05,.14)
  const parapet=half+.012
  for(side=0;side<4;side++){
    function panel(left,right,b,t){
      if(t<=b)return
      face(body,[[left,b,half],[right,b,half],[right,t,half],[left,t,half]],2)
    }
    let bottom=1.9
    for(const y of [height-2.37,height-1.11]){
      const b=y-.265,t=y+.265
      panel(-half,half,bottom,b)
      panel(-half,-.071,b,t)
      panel(.071,half,b,t)
      block(0x191914,0,y,half-.093,.155,.55,.018)
      if(near){
        for(const sign of [-1,1])block(trim,sign*.109,y,half-.025,.078,.53,.112)
        block(trim,0,b-.057,half+.003,.39,.114,.118)
        block(trim,0,t+.061,half-.014,.4,.122,.132)
      }
      bottom=t
    }
    panel(-half,half,bottom,height-.32)
    if(near){
      // Alternating corner stones and corbels under the projecting walk.
      for(let i=0;i<Math.floor((height-.94)/.25);i++){
        const w=i%2?.13:.208
        block(i%3?trim:body,half-w/2+.011,.697+i*.25,half,w,.238,.036)
      }
      for(const x of [-.35,0,.35]){
        block(base,x,height-.425,half+.03,.115,.21,.115)
        block(trim,x,height-.35,half+.052,.16,.085,.144)
      }
    }
    block(body,0,height+.15,parapet,width-.23,.2,.24)
    for(const x of [0,parapet]){
      const size=x===0?.285:.32
      block(body,x,height+(x===0?.406:.306),parapet,size,x===0?.32:.52,.246)
      if(near)block(trim,x,height+.6,parapet,size+.036,.074,.29)
    }
  }
  // The entrance and keep share one draw. Keep the entrance coordinates
  // relative to the keep so the existing team cloth lines up with the gate.
  side=0
  const town=type==='town'
  const post=town?.62:.55,h=town?1.7:1.6
  for(const sign of [-1,1]){
    const x=sign*pillar-cx,z=front-cz
    block(body,x,h/2,z,post,h,post)
    block(base,x,.14,z,post+.11,.28,post+.11)
    block(trim,x,h+.078,z,post+.14,.156,post+.14)
    if(near){
      block(trim,x,.31,z,post+.055,.06,post+.055)
      block(base,x,h-.095,z,post+.06,.09,post+.06)
      block(body,x,h+.193,z,post-.04,.074,post-.04)
    }
  }
  if(!town){
    block(body,-cx,.62,2.88-cz,2.15,1.24,.42)
    block(base,-cx,.115,2.88-cz,2.15,.23,.55)
    for(const x of [-.8,-.4,0,.4,.8])block(trim,x-cx,1.31,2.88-cz,.39,.14,.49)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

export function keep(type){
  const {x,z}=keeps[type]
  if(!geometryCache.has(type)){
    const pair={near:masonry(type,true),far:masonry(type,false)}
    variants.set(pair.near,pair)
    variants.set(pair.far,pair)
    geometryCache.set(type,pair)
  }
  sandstone??=new T.MeshStandardMaterial({...surfaceLayers(kernel.keep_surface()),roughness:1})
  const mesh=new T.Mesh(geometryCache.get(type).near,sandstone)
  mesh.name='keep-stone'
  mesh.position.set(x,0,z)
  mesh.castShadow=mesh.receiveShadow=true
  return mesh
}

export function keepDetail(mesh,distance,lite){
  const pair=variants.get(mesh.geometry)
  if(pair)mesh.geometry=!lite&&distance<(mesh.geometry===pair.near?28:25)?pair.near:pair.far
}
