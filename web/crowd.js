import * as T from 'three'

// One texture row per soldier. Skeleton.update already computes the world
// transform times the rest-pose inverse for each joint. Instance transforms
// stay identity, including in the directional light's depth pass.
function batch(skin,capacity){
  const joints=skin.skeleton.bones.length
  const matrices=new Float32Array(joints*16*capacity)
  const texture=new T.DataTexture(matrices,joints*4,capacity,T.RGBAFormat,T.FloatType)
  const material=skin.material.clone()
  material.onBeforeCompile=skin.material.onBeforeCompile
  const mesh=new T.InstancedMesh(skin.geometry,material,capacity)
  mesh.frustumCulled=false
  mesh.castShadow=mesh.receiveShadow=true
  mesh.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
  for(const mat of [material,mesh.customDepthMaterial]){
    const compile=mat.onBeforeCompile
    mat.defines={...mat.defines,USE_SKINNING:1}
    mat.customProgramCacheKey=()=> 'army-instance-1'
    mat.onBeforeCompile=(shader,renderer)=>{
      compile.call(mat,shader,renderer)
      shader.uniforms.jointRows={value:texture}
      shader.vertexShader=shader.vertexShader.replace('#include <skinning_pars_vertex>',`
        uniform highp sampler2D jointRows;
        const mat4 bindMatrix=mat4(1.);
        const mat4 bindMatrixInverse=mat4(1.);
        mat4 getBoneMatrix(const in float i){
          ivec2 uv=ivec2(int(i)*4,gl_InstanceID);
          return mat4(texelFetch(jointRows,uv,0),
            texelFetch(jointRows,uv+ivec2(1,0),0),
            texelFetch(jointRows,uv+ivec2(2,0),0),
            texelFetch(jointRows,uv+ivec2(3,0),0));
        }`)
    }
  }
  return {mesh,capacity,draw(skins){
    mesh.count=skins.length
    for(const [index,figure] of skins.entries()){
      figure.skeleton.update()
      matrices.set(figure.skeleton.boneMatrices.subarray(0,joints*16),index*joints*16)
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
