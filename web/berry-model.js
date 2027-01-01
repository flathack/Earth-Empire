import * as T from 'three'
import {crownDetail,importedFoliage} from './crown.js'
import {plant} from './scenery.js'

const variants=new Map(), levels=new WeakMap()
const paint=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.72})
const up=new T.Vector3(0,1,0)
const radial=(a,r,y)=>new T.Vector3(Math.cos(a)*r,y,Math.sin(a)*r)
const fruitShapes=[new T.OctahedronGeometry(),new T.SphereGeometry(1,7,5)]

// Keep the same stems and fruit positions at both distances. Each shrub
// contributes one draw call, including the small sepals at the fruit tips.
function shrub(variant,near){
  let seed=(variant+17)*8371
  const rand=()=> (seed=seed*16807%2147483647)/2147483647
  const xyz=[],rgb=[],indices=[]
  function vertex(p,color,light=1){
    xyz.push(p.x,p.y,p.z)
    rgb.push(color.r*light,color.g*light,color.b*light)
  }
  function twig(a,b,r,color){
    const sides=near?5:3,start=xyz.length/3
    const direction=b.clone().sub(a).normalize()
    const turn=new T.Quaternion().setFromUnitVectors(up,direction)
    for(let i=0;i<sides;i++){
      const delta=radial(i*2*Math.PI/sides,r,0).applyQuaternion(turn)
      vertex(a.clone().add(delta),color,.74)
      vertex(b.clone().addScaledVector(delta,.62),color)
      const j=start+i*2,k=start+(i+1)%sides*2
      indices.push(j,j+1,k,k,j+1,k+1)
    }
  }
  function leaf(base,angle,length,slope,color){
    const start=xyz.length/3
    const p=(u,v,h)=>base.clone().add(radial(angle,u*length,(slope*u+h)*length))
      .add(radial(angle+Math.PI/2,v*length,0))
    vertex(base,color,.53)
    if(near){
      // A lighter central vein, curled margins and a hanging point.
      for(const [u,w,h] of [[.28,.22,.11],[.57,.25,.13],[.82,.15,.07]]){
        vertex(p(u,-w,h+.044),color,.84)
        vertex(p(u,0,h),color,1.18)
        vertex(p(u,w,h+.07),color,.93)
      }
      vertex(p(1,0,-.045),color,.92)
      for(const i of [1,2]){
        indices.push(start,start+i+1,start+i,start+10,start+i+6,start+i+7)
        for(const j of [start+i,start+i+3])indices.push(j,j+1,j+3,j+3,j+1,j+4)
      }
    }else{
      vertex(p(.47,-.28,.14),color)
      vertex(p(.47,.28,.14),color)
      vertex(p(1,0,-.045),color,.86)
      indices.push(start,start+2,start+1,start+1,start+2,start+3)
    }
  }
  function fruit(center,r,color){
    const shape=fruitShapes[Number(near)],sphere=shape.attributes.position
    const start=xyz.length/3
    if(shape.index)for(const i of shape.index.array)indices.push(start+i)
    for(let i=0;i<sphere.count;i++){
      const v=new T.Vector3().fromBufferAttribute(sphere,i)
      if(!shape.index)indices.push(start+i)
      vertex(center.clone().addScaledVector(v,r),color,.9+.14*v.y)
    }
    if(near)twig(center.clone().addScaledVector(up,-r*.95),
      center.clone().addScaledVector(up,-r*1.11),r*.3,new T.Color(0x482519))
  }
  const wood=new T.Color(0x624126),shoot=new T.Color(0x796733)
  for(let i=0;i<13;i++){
    const angle=i*2.4+rand()*.36
    const r=.22+.47*Math.sqrt(i/13)
    const foot=radial(angle,.12,-.09),bend=radial(angle,r*.42,.4+rand()*.12)
    const tip=radial(angle,r,1.12-.72*r+rand()*.23)
    twig(foot,bend,.029,wood)
    twig(bend,tip,.019,wood)
    for(let j=0;j<5;j++){
      const start=bend.clone().lerp(tip,j*.25)
      const a=angle+(j%2?1:-1)*(.35+rand()*1.23)
      const end=start.clone().add(radial(a,.19+rand()*.12,.07+rand()*.19))
      twig(start,end,.01,shoot)
      const tint=new T.Color([0x596e2f,0x405e25,0x788436,0x54732d][Math.floor(rand()*4)])
      tint.multiplyScalar(.45+.67*end.y)
      for(let k=0;k<8;k++){
        const base=start.clone().lerp(end,(k+1)/8)
        leaf(base,a+(k%2?1:-1)*(.27+rand()*1.6),.14+rand()*.105,rand()*.92-.58,tint)
      }
      if((j+i)%3!==0)continue
      const bottom=end.clone().add(radial(a,.074,-.15))
      twig(end,bottom,.005,shoot)
      for(let k=0;k<5;k++){
        const center=end.clone().lerp(bottom,.18+k*.205).add(radial(a+k*2.4,.024,0))
        fruit(center,.031+rand()*.013,new T.Color(rand()<.4?0xcd3921:0x9b1920))
      }
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

export function berryModel(id){
  const variant=id%4,imported=plant('berries-'+Math.abs(variant))
  if(imported){
    const root=new T.Group()
    root.add(importedFoliage(imported.pflanze??imported.krone,'shrub'))
    return root
  }
  if(!variants.has(variant)){
    const pair={near:shrub(variant,true),far:shrub(variant,false)}
    variants.set(variant,pair)
    levels.set(pair.near,pair)
    levels.set(pair.far,pair)
  }
  const root=new T.Group(),mesh=new T.Mesh(variants.get(variant).far,paint)
  mesh.castShadow=mesh.receiveShadow=true
  root.add(mesh)
  return root
}

export function berryDetail(node,distance,lite){
  if(node.getObjectByName('shrub'))return crownDetail(node,distance,lite,'shrub')
  node.traverse(mesh=>{
    const pair=levels.get(mesh.geometry)
    if(pair)mesh.geometry=!lite&&distance<(mesh.geometry===pair.near?23:20)?pair.near:pair.far
  })
}
