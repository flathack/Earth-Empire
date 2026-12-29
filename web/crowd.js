import * as T from 'three'

// A joint maps the rest pose to world space. These affine transforms
// always end in [0,0,0,1]. Pack the other three rows into three RGBA
// texels directly, avoiding a second per-figure palette and copy.
function writePose(skeleton,data,start){
  const {bones,boneInverses}=skeleton
  for(let i=0;i<bones.length;i++){
    const world=bones[i].matrixWorld.elements,rest=boneInverses[i].elements
    for(let row=0;row<3;row++){
      const x=world[row],y=world[row+4],z=world[row+8],w=world[row+12]
      for(let col=0;col<16;col+=4){
        data[start++]=x*rest[col]+y*rest[col+1]+z*rest[col+2]+w*rest[col+3]
      }
    }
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
  mesh.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
  for(const mat of [material,mesh.customDepthMaterial]){
    const compile=mat.onBeforeCompile
    mat.defines={...mat.defines,USE_SKINNING:1}
    mat.customProgramCacheKey=()=> 'army-affine-1'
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
    for(let index=0;index<skins.length;index++){
      const figure=skins[index]
      writePose(figure.skeleton,matrices,index*joints*12)
      figure.visible=false
    }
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
      if(figures.length<4)continue
      if(!batches.has(geometry)){
        const group=batch(figures[0],T.MathUtils.ceilPowerOfTwo(figures.length))
        batches.set(geometry,group)
        scene.add(group.mesh)
      }
      batches.get(geometry).draw(figures)
    }
  }
}
