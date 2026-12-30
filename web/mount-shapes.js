import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// Periodic creases and finer pores share a single relief map across all hides.
let hide
export function elephantSkin(color){
  if(!hide){
    const n=256,bytes=new Uint8Array(n*n*4)
    for(let i=0;i<n*n;i++){
      const u=i%n*2*Math.PI/n,v=Math.floor(i/n)*2*Math.PI/n
      const fold=11*v+Math.sin(4*u+Math.sin(3*v))+Math.sin(7*u+v)*.6
      const grain=Math.sin(i*12.9898)*43758.5453
      const wrinkles=Math.pow(.5+.5*Math.cos(fold),8)
      const crease=Math.pow(.5+.5*Math.cos(8*u+Math.sin(7*v)+Math.cos(fold)),10)
      const intensity=211+34*(grain-Math.floor(grain))-48*wrinkles-23*crease
      bytes.fill(intensity,4*i,4*i+3)
      bytes[4*i+3]=255
    }
    hide=new T.DataTexture(bytes,n,n,T.RGBAFormat)
    hide.wrapS=hide.wrapT=T.RepeatWrapping
    hide.magFilter=T.LinearFilter
    hide.minFilter=T.LinearMipmapLinearFilter
    hide.generateMipmaps=true
    hide.repeat.set(3,3)
    hide.needsUpdate=true
  }
  return new T.MeshStandardMaterial({color,map:hide,bumpMap:hide,bumpScale:.075,roughness:.94})
}

// Cross sections run upwards. Normals wrap across the UV seam.
export function sections(rows,n=20){
  const pos=[],uv=[],idx=[]
  for(const [j,[y,rx,rz,z,x=0]] of rows.entries()){
    for(let i=0;i<=n;i++){
      const a=i*2*Math.PI/n,k=pos.length/3
      pos.push(x+rx*Math.sin(a),y,z+rz*Math.cos(a))
      uv.push(i/n,j/(rows.length-1))
      if(i&&j)idx.push(k-n-2,k-n-1,k,k-n-2,k,k-1)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  const normals=geo.attributes.normal
  for(let i=0;i<normals.count;i+=n+1){
    const a=new T.Vector3().fromBufferAttribute(normals,i)
    a.add(new T.Vector3().fromBufferAttribute(normals,i+n)).normalize()
    normals.setXYZ(i,a.x,a.y,a.z)
    normals.setXYZ(i+n,a.x,a.y,a.z)
  }
  return geo
}

// Keep alternatives off userData. Object3D.clone copies that as JSON, but
// shares BufferGeometry references between instances and teams.
const alternatives=new WeakMap()
export function variants(near,mid,far){
  alternatives.set(near,[near,mid,far])
  return near
}
export function levelsFor(geometry){
  return alternatives.get(geometry)
}

function combine(parts,level){
  return mergeGeometries(parts.map(p=>{
    const geometry=levelsFor(p.geometry)?.[level]??p.geometry
    const g=geometry.clone().applyMatrix4(p.matrix)
    if(!g.index)g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i))
    return g
  }))
}

// Each joint retains its own transform. Group stationary fittings by finish.
export function batch(root){
  for(const part of [...root.children])if(part.isGroup)batch(part)
  const groups=new Map()
  for(const part of [...root.children]){
    if(!part.isMesh||part.children.length)continue
    part.updateMatrix()
    const key=part.material.uuid+Boolean(part.userData.fine)
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(part)
  }
  for(const parts of groups.values()){
    if(parts.length<2)continue
    const geometry=combine(parts,0)
    if(!parts[0].userData.fine&&parts.some(p=>levelsFor(p.geometry)))
      variants(geometry,combine(parts,1),combine(parts,2))
    const joined=new T.Mesh(geometry,parts[0].material)
    joined.castShadow=joined.receiveShadow=true
    joined.userData.fine=parts[0].userData.fine
    root.remove(...parts)
    root.add(joined)
  }
}
