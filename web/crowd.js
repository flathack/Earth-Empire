import * as T from 'three'
import {kernel} from './kernel.js'

const capacity=kernel.palette_capacity()
const jointWorlds=Symbol('jointWorlds')
const jointHierarchy=Symbol('jointHierarchy')

function hierarchy(skin){
  let cached=skin.skeleton[jointHierarchy]
  if(cached!==undefined)return cached
  const root=skin.parent,bones=skin.skeleton.bones
  if(!root)return skin.skeleton[jointHierarchy]=false
  const parents=new Int32Array(bones.length)
  const nodes=new Array(bones.length)
  for(let j=0;j<bones.length;j++){
    const b=bones[j]
    const parent=b.parent===root?-1:bones.indexOf(b.parent)
    // A non-bone pivot can carry its own translation, rotation or scale.
    // Only the actual skin parent may be represented by the root sentinel.
    if((parent===-1&&b.parent!==root)||parent>=j)return skin.skeleton[jointHierarchy]=false
    parents[j]=parent
    nodes[j]=[b.position,b.quaternion,b.scale]
  }
  let signature=''
  for(let j=0;j<parents.length;j++)signature+=(j?',':'')+parents[j]
  return skin.skeleton[jointHierarchy]={parents,signature,nodes}
}

const skipMatrix=()=>{}
function syncUnbatched(skin){
  const root=skin.parent
  if(!root||root.userData?.bonesAuto!==false)return
  for(let i=0;i<3&&i<root.children.length;i++)delete root.children[i].updateMatrixWorld
  root.updateWorldMatrix(true,false)
  root.updateMatrixWorld(true)
  for(let i=0;i<3&&i<root.children.length;i++)root.children[i].updateMatrixWorld=skipMatrix
}

// One bind pose followed by all figure poses. Copy the completed rows
// before another batch can reuse the scratch buffer or grow WASM memory.
function writePoses(skins,matrices,joints){
  let start=0
  while(start<skins.length){
    const first=skins[start]
    const rest=first.skeleton.boneInverses
    const topo=hierarchy(first)
    let end=start+1
    while(end<skins.length&&end<start+capacity&&skins[end].skeleton.boneInverses===rest){
      if(topo){
        const nextTopo=hierarchy(skins[end])
        if(!nextTopo||nextTopo.signature!==topo.signature)break
      }else if(hierarchy(skins[end]))break
      end++
    }
    const count=end-start
    if(topo){
      const pPtr=kernel.palette_parents(joints)
      if(!pPtr)throw Error('Unsupported crowd palette size')
      new Int32Array(kernel.memory.buffer,pPtr,joints).set(topo.parents)
      const ptr=kernel.palette_pose_input(joints,count)
      if(!ptr)throw Error('Unsupported crowd palette size')
      const data=new Float64Array(kernel.memory.buffer,ptr,joints*16+count*(16+joints*10))
      let offset=0
      for(const inverse of rest){
        data.set(inverse.elements,offset)
        offset+=16
      }
      for(let i=start;i<end;i++){
        const skin=skins[i]
        const {nodes}=hierarchy(skin)
        data.set(skin.parent.matrixWorld.elements,offset)
        offset+=16
        for(let j=0;j<joints;j++){
          const [p,q,s]=nodes[j]
          data[offset]=p.x;data[offset+1]=p.y;data[offset+2]=p.z
          data[offset+3]=q._x;data[offset+4]=q._y;data[offset+5]=q._z;data[offset+6]=q._w
          data[offset+7]=s.x;data[offset+8]=s.y;data[offset+9]=s.z
          offset+=10
        }
        skin.visible=false
      }
      const rows=kernel.palette_pose_rows()
      if(!rows)throw Error('Invalid crowd skeleton topology')
      matrices.set(new Float32Array(kernel.memory.buffer,rows,count*joints*12),start*joints*12)
    }else{
      const ptr=kernel.palette_input(joints,count)
      if(!ptr)throw Error('Unsupported crowd palette size')
      const data=new Float64Array(kernel.memory.buffer,ptr,(count+1)*joints*16)
      let offset=0
      for(const inverse of rest){
        data.set(inverse.elements,offset)
        offset+=16
      }
      for(let i=start;i<end;i++){
        const skin=skins[i]
        syncUnbatched(skin)
        // Three updates each matrix in place. Cache references, never poses.
        const worlds=skin.skeleton[jointWorlds]??=skin.skeleton.bones.map(b=>b.matrixWorld.elements)
        for(let j=0;j<joints;j++){
          const w=worlds[j]
          // The shader consumes three affine rows. Rust ignores the fourth.
          for(let k=0;k<16;k+=4){
            data[offset+k]=w[k]
            data[offset+k+1]=w[k+1]
            data[offset+k+2]=w[k+2]
          }
          offset+=16
        }
        skin.visible=false
      }
      const rows=kernel.palette_rows()
      matrices.set(new Float32Array(kernel.memory.buffer,rows,count*joints*12),start*joints*12)
    }
    start=end
  }
}

function batch(skin,capacity){
  const joints=skin.skeleton.bones.length
  const matrices=new Float32Array(joints*12*capacity)
  const texture=new T.DataTexture(matrices,joints*3,capacity,T.RGBAFormat,T.FloatType)
  const material=skin.material.clone()
  material.onBeforeCompile=skin.material.onBeforeCompile
  const mesh=new T.InstancedMesh(skin.geometry,material,capacity)
  mesh.frustumCulled=false
  mesh.castShadow=mesh.receiveShadow=true
  mesh.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,
    // Hair cards of external figures are cut out by the colour map.
    ...(skin.material.alphaTest&&{side:skin.material.side,map:skin.material.map,alphaTest:skin.material.alphaTest})})
  for(const mat of [material,mesh.customDepthMaterial]){
    const compile=mat.onBeforeCompile
    mat.defines={...mat.defines,USE_SKINNING:1}
    const variant=mat===material?skin.material.customProgramCacheKey():'depth'
    mat.customProgramCacheKey=()=> 'army-affine-1-'+variant
    mat.onBeforeCompile=(shader,renderer)=>{
      compile.call(mat,shader,renderer)
      shader.uniforms.jointRows={value:texture}
      shader.vertexShader=shader.vertexShader.replace('#include <skinning_pars_vertex>',`
        uniform highp sampler2D jointRows;
        const mat4 bindMatrix=mat4(1.);
        const mat4 bindMatrixInverse=mat4(1.);
        mat4 getBoneMatrix(const in float i){
          ivec2 uv=ivec2(int(i)*3,gl_InstanceID);
          return transpose(mat4(texelFetch(jointRows,uv,0),
            texelFetch(jointRows,uv+ivec2(1,0),0),
            texelFetch(jointRows,uv+ivec2(2,0),0),
            vec4(0.,0.,0.,1.)));
        }`)
    }
  }
  return {mesh,capacity,draw(skins){
    mesh.count=skins.length
    writePoses(skins,matrices,joints)
    texture.needsUpdate=true
  },dispose(){
    mesh.removeFromParent()
    texture.dispose()
    material.dispose()
    mesh.customDepthMaterial.dispose()
    mesh.dispose()
  }}
}

// Run after scene matrix propagation. Geometry includes clothing, weapons,
// team colours and LOD. Retain the individual meshes for exact ray picking.
export function crowd(scene){
  const batches=new Map()
  return function draw(skins){
    const groups=new Map()
    for(const skin of skins){
      skin.visible=true
      if(!groups.has(skin.geometry))groups.set(skin.geometry,[])
      groups.get(skin.geometry).push(skin)
    }
    for(const [geometry,group] of batches){
      const size=groups.get(geometry)?.length??0
      if(size<4||size>group.capacity){
        group.dispose()
        batches.delete(geometry)
      }
    }
    for(const [geometry,figures] of groups){
      if(figures.length<4){
        for(const skin of figures)syncUnbatched(skin)
        continue
      }
      if(!batches.has(geometry)){
        const group=batch(figures[0],T.MathUtils.ceilPowerOfTwo(figures.length))
        batches.set(geometry,group)
        scene.add(group.mesh)
      }
      batches.get(geometry).draw(figures)
    }
  }
}
