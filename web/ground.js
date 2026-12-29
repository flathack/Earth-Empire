import * as T from 'three'

const scans=['grass_ground','grass_path_3','river_small_rocks']
export async function groundMaterial(grain,lite){
  const loader=new T.TextureLoader()
  const uniforms={grain:{value:grain}}
  const layers=['turf','dirt','gravel']
  const maps=lite?['diff']:['diff','nor_gl','arm']
  await Promise.all(scans.flatMap((name,i)=>maps.map(async k=>{
    const size=!lite&&i===0&&k==='diff'?'2k':'1k'
    const texture=await loader.loadAsync(new URL('./terrain/'+name+'_'+k+'_'+size+'.jpg',import.meta.url).href)
    texture.wrapS=texture.wrapT=T.RepeatWrapping
    texture.anisotropy=lite?1:4
    if(k==='diff')texture.colorSpace=T.SRGBColorSpace
    uniforms[layers[i]+'_'+k]={value:texture}
  })))
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.94})
  material.userData.opaqueGround=true
  material.customProgramCacheKey=()=>lite?'bank-lite':'bank-pbr'
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms)
    const inputs='varying vec2 worldXZ; varying vec2 blendZone;\n'
    shader.vertexShader=inputs+'attribute vec2 terrainZone;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nworldXZ=position.xz;blendZone=terrainZone;')
    shader.fragmentShader=inputs+Object.keys(uniforms).map(name=>'uniform sampler2D '+name+';\n').join('')+
      shader.fragmentShader.replace('#include <normal_fragment_maps>',`
        vec2 st=worldXZ*vec2(1.,-1.);
        vec3 breakup=texture2D(grain,st*.071).rgb-.5;
        float scatter=dot(breakup,vec3(.95,.48,.35));
        float track=smoothstep(-.70,.52,blendZone.x+scatter);
        float river=1.-smoothstep(.25,1.52,blendZone.y+scatter);
        float wet=1.-smoothstep(-.27,.52,blendZone.y+scatter*.27);
        vec3 weights=vec3((1.-track)*(1.-river),track*(1.-river),river);
        vec2 fieldUV=st/3.5+breakup.r*.04;
        vec2 roadUV=st/2.1;
        vec2 bankUV=st/2.9;
        vec3 grass=texture2D(turf_diff,fieldUV).rgb;
        vec3 sand=texture2D(dirt_diff,roadUV).rgb;
        vec3 rock=texture2D(gravel_diff,bankUV).rgb;
        vec3 colour=grass*weights.x*vec3(.79,1.27,.74)+sand*weights.y*vec3(1.16,.96,.78)+rock*weights.z*.91;
        // Low frequency colour varies across the entire map, independent of tile UVs.
        vec3 tint=clamp(diffuseColor.rgb/vec3(.22,.225,.083),vec3(.35),vec3(1.85));
        diffuseColor.rgb=colour*mix(vec3(1.),tint,.56*weights.x)*(1.-.49*wet);
        ${lite?'':`
        vec3 surface=texture2D(turf_arm,fieldUV).rgb*weights.x+
          texture2D(dirt_arm,roadUV).rgb*weights.y+texture2D(gravel_arm,bankUV).rgb*weights.z;
        roughnessFactor=mix(clamp(surface.g,.48,.97),.25,wet);
        diffuseColor.rgb*=mix(.32,1.,surface.r);
        vec3 bumps=texture2D(turf_nor_gl,fieldUV).xyz*weights.x+
          texture2D(dirt_nor_gl,roadUV).xyz*weights.y+texture2D(gravel_nor_gl,bankUV).xyz*weights.z;
        vec2 slope=(bumps.xy*2.-1.)*.86;
        normal=normalize(normal+mat3(viewMatrix)*vec3(slope.x,0.,-slope.y));
        `}
      `)
  }
  return material
}
