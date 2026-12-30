import * as T from 'three'
import {kernel} from './kernel.js'

const levels=new WeakMap()
let leaves
function leafMaterial(){
  if(leaves)return leaves
  const ptr=kernel.leaf_surface()
  const map=new T.DataTexture(new Uint8Array(kernel.memory.buffer,ptr,256*256*4).slice(),256,256)
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  leaves=new T.MeshLambertMaterial({map,alphaTest:.32,side:T.DoubleSide,vertexColors:true})
  // Normals describe the volume of a spray. Light both sides of each
  // thin leaf from that same volume, also when the camera is underneath.
  leaves.onBeforeCompile=shader=>{
    // Keep distant woods legible against sunlit terrain. Fade gradually
    // across the mesh transition instead of changing colour at the LOD.
    shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nvColor.rgb *= mix(1.0,0.38,smoothstep(42.0,125.0,-mvPosition.z));')
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nnormal *= faceDirection;')
  }
  return leaves
}

// Curve each leaf spray around its shoot. Adjacent sprays overlap at
// different elevations without a common axis or a flat intersection.
export function foliage(shoots=[{tip:new T.Vector3(),size:1,angle:0,color:new T.Color(0xffffff)}],far=false){
  const xyz=[],uv=[],normals=[],colors=[],indices=[]
  for(const {tip,size,angle,color} of shoots){
    for(const i of far?[4]:[0,1,2,4]){
      const a=angle+i*2.4
      const lift=.12+i*.21
      const outward=new T.Vector3(Math.cos(a),lift,Math.sin(a)).normalize()
      if(i===4)outward.set(.29*Math.cos(a),1,.29*Math.sin(a)).normalize()
      const across=new T.Vector3(-Math.sin(a),0,Math.cos(a))
      const up=outward.clone().cross(across).normalize()
      const origin=xyz.length/3
      function add(x,y,z){
        const p=outward.clone().multiplyScalar(z).addScaledVector(across,x).addScaledVector(up,y)
        const n=p.clone().addScaledVector(outward,.35)
        n.y+=.46
        n.normalize().toArray(normals,normals.length)
        p.multiplyScalar(far?size*1.35:size).add(tip).toArray(xyz,xyz.length)
        const light=.76+.21*n.y+.09*Math.sin(a*7)
        colors.push(color.r*light,color.g*light,color.b*light)
      }
      add(0,0,far ? .52 : .7)
      uv.push(.5,.5)
      for(let j=0;j<8;j++){
        const theta=Math.PI*j/4
        const x=Math.cos(theta),y=Math.sin(theta)
        add(x*1.26,y*1.11,(far?-.32:.07)+.18*Math.sin(a+j*3))
        uv.push(.5+x*.57,.5+y*.57)
        indices.push(origin,origin+1+j,origin+1+(j+1)%8)
      }
    }
  }
  const geo=new T.BufferGeometry()
  for(const [name,data] of Object.entries({position:xyz,normal:normals,uv,color:colors}))
    geo.setAttribute(name,new T.Float32BufferAttribute(data,name==='uv'?2:3))
  return [geo.setIndex(indices),leafMaterial()]
}

export function treeCrown(id){
  const variant=id%7
  let seed=(variant+1)*731
  const rand=()=> (seed=seed*16807%2147483647)/2147483647
  const tips=[],shoots=[]
  const width=.88+rand()*.28,height=4.8+rand()*.73
  const base=new T.Color([0x728442,0x697f39,0x879746,0x607a41,0x75823c,0x758c40,0x798748][variant])
  for(let i=0;i<24;i++){
    const a=variant+i*2.4+rand()*.53
    const radius=width*(.28+rand()*.42+1.24*Math.sqrt(1-i/24))
    const y=height-1.73*(1-i/24)+rand()*.62-.42
    const tip=new T.Vector3(Math.sin(a)*radius,y,Math.cos(a)*radius)
    tips.push(tip)
    const color=base.clone().multiplyScalar(.54+.45*rand()+.39*i/24)
    shoots.push({tip,size:.69+rand()*.52,angle:a,color})
  }
  const [near,paint]=foliage(shoots)
  const [far]=foliage(shoots,true)
  const pair={near,far}
  levels.set(near,pair)
  levels.set(far,pair)
  const canopy=new T.Mesh(far,paint)
  canopy.name='crown'
  canopy.castShadow=canopy.receiveShadow=true
  return {canopy,tips}
}

export function crownDetail(node,distance,lite){
  const mesh=node.getObjectByName('crown')
  if(!mesh)return
  const pair=levels.get(mesh.geometry)
  const limit=lite?28:58
  mesh.geometry=distance<limit+(mesh.geometry===pair.near?5:0)?pair.near:pair.far
}
