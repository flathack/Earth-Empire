import {townDetail} from './modern-town.js'
import {keepDetail} from './keep.js'
import * as T from 'three'
import {dressReed,reedSurface} from './reed.js'

// All cloned halls share the same two immutable geometries. Only switch
// the mesh reference, including for picking and the reflection pass.
const variants=new WeakMap()
const roofs=new WeakMap(),keeps=new WeakMap(),halls=new WeakMap()
export function roofDetail(node,distance,lite=false){
  if(!roofs.has(node)){
    roofs.set(node,node.getObjectByName('Reed')??null)
    const tower=node.getObjectByName('keep-stone')
    if(tower)keeps.set(node,tower)
    const hall=node.getObjectByName('town-shell')
    if(hall)halls.set(node,hall)
  }
  const hall=halls.get(node)
  if(hall)townDetail(hall,distance,lite)
  const tower=keeps.get(node)
  if(tower)keepDetail(tower,distance,lite)
  const roof=roofs.get(node)
  if(!roof)return
  const pair=variants.get(roof.geometry)
  if(!pair)return
  const threshold=roof.geometry===pair.near?25:22
  roof.geometry=!lite&&distance<threshold?pair.near:pair.far
}

// One metre per UV tile. Sample the fibres in local units along the roof
// slope. Use the same height field for colour, roughness and normal variation.
export function finishLodge(house){
  const n=512
  let seed=2027
  function random(){seed=Math.imul(seed,1664525)+1013904223>>>0;return seed/4294967296}
  const phases=Array.from({length:8},()=>random()*6.28)
  function material(reed){
    const {heights,pigment}=reed?reedSurface(n,random):{heights:new Float32Array(n*n)}
    if(!reed)for(let i=0;i<heights.length;i++){
      const u=(i%n)/n,v=Math.floor(i/n)/n
      let h=0
      for(let k=0;k<8;k++){
        const f=2**k,a=6.28318530718
        const wave=Math.sin(a*(u*f+v*(f+1))+phases[k])*Math.sin(a*(v*f-u*2)+phases[7-k])
        h+=wave*(.12-k*.008)
      }
      heights[i]=h+(random()-.5)*.4
    }
    const shade=new Uint8Array(n*n*4),normal=new Uint8Array(n*n*4)
    const clamp=v=>Math.min(255,Math.max(0,Math.round(v)))
    for(let i=0;i<heights.length;i++){
      const h=heights[i],j=i*4
      const x=(heights[i%n?i-1:i+n-1]-h)*(reed?1.4:.61)
      const y=(heights[(i+n)%(n*n)]-h)*(reed?.48:.61)
      const scale=127/Math.hypot(x,y,1)
      const tone=clamp(reed?22+pigment[i]*184:176+h*198)
      shade.set([tone,tone,clamp(tone+(reed?12:6)),255],j)
      normal.set([clamp(128+x*scale),clamp(128+y*scale),clamp(128+scale),255],j)
    }
    function texture(data){
      const tex=new T.DataTexture(data,n,n)
      tex.wrapS=tex.wrapT=T.RepeatWrapping
      tex.generateMipmaps=true
      tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter
      tex.anisotropy=4;tex.needsUpdate=true
      return tex
    }
    const map=texture(shade)
    const mat=new T.MeshStandardMaterial({vertexColors:true,map,normalMap:texture(normal),roughnessMap:map,side:T.DoubleSide})
    mat.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = .63 + .34 * roughnessFactor;')
    }
    return mat
  }
  const walls=material(false),thatch=material(true)
  house.traverse(mesh=>{
    if(!mesh.isMesh)return
    const reed=mesh.name==='Reed'
    mesh.material=reed?thatch:walls
    if(!reed)return
    const far=mesh.geometry
    const near=dressReed(far.attributes,random)
    const pair={near,far}
    variants.set(near,pair)
    variants.set(far,pair)
    const {position,uv,color}=far.attributes
    for(let i=0;i<position.count;i+=4){
      const offset=Math.floor(position.getY(i)*2)*.319
      for(let j=i;j<i+4;j++){
        uv.setXY(j,position.getZ(j),uv.getY(j)+offset)
        const shade=(.26*color.getX(j)+.74*.43)*(j<i+2?1.12:.45)
        color.setXYZ(j,shade,shade*.68,shade*.38)
      }
    }
  })
}
