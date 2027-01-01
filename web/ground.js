import {settlementWear,wearShader} from './settlement-wear.js'
import * as T from 'three'
import {kernel} from './kernel.js'

function soilMap(){
  const ptr=kernel.soil_surface()
  const pixels=new Uint8Array(kernel.memory.buffer,ptr,256*256).slice()
  const map=new T.DataTexture(pixels,256,256,T.RedFormat)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}

const scans=['grass_ground','grass_path_3','river_small_rocks']
export async function groundMaterial(grain,lite){
  return (await prepareGround(grain,lite))(false)
}

export async function prepareGround(grain,lite){
  const loader=new T.TextureLoader()
  const uniforms={grain:{value:grain},soil:{value:soilMap()}}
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
  // Share the scan textures while keeping material state scene-local.
  return (dry,climate,region)=>materialFor(uniforms,lite,dry,climate??0,!dry&&climate!==undefined,region)
}

function materialFor(uniforms,lite,dry,climate,coast,region){
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.94})
  const wear=settlementWear()
  material.userData.wear=wear
  material.userData.opaqueGround=true
  material.customProgramCacheKey=()=>(dry?'meadow':'bank')+(lite?'-lite':'-pbr')+climate+(coast?'-coast':'')+(region?'-valley':'')
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms,wear.uniforms)
    if(region)shader.uniforms.valley={value:region}
    // The dry map has no gravel shore. Reuse that third sample budget
    // for a rotated, larger turf layer and rotate its tangent slopes back.
    const third=dry?'turf':'gravel'
    const inputs=(region?'uniform vec2 valley;':'')+'varying vec2 worldXZ; varying vec2 blendZone;\n'
    shader.vertexShader=inputs+'attribute vec2 terrainZone;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nworldXZ=position.xz;blendZone=terrainZone;')
    shader.fragmentShader=wearShader+inputs+Object.keys(uniforms).map(name=>'uniform sampler2D '+name+';\n').join('')+
      shader.fragmentShader.replace('#include <normal_fragment_maps>',`
        vec2 st=worldXZ*vec2(1.,-1.);
        vec3 breakup=texture2D(grain,st*.071).rgb-.5;
        float scatter=dot(breakup,vec3(.95,.48,.35));
        float track=smoothstep(-.70,.52,blendZone.x+scatter);
        ${region?`
        // Winding trails link the eight possible town sites. Evaluate in
        // metres per fragment, independent of the large map mesh spacing.
        vec2 local=st-clamp(floor(st/valley.x+.5),-1.,1.)*valley.x;
        vec2 bend=sin(local.yx*.039)*7.+sin(local.yx*.107+valley.y)*1.8;
        bend*=smoothstep(vec2(7.),vec2(34.),abs(local.yx))*
          (1.-smoothstep(vec2(.38),vec2(.5),abs(local.yx)/valley.x));
        vec2 lane=abs(local-bend);
        float verge=min(lane.x,lane.y)+.65*scatter;
        float grade=1.-abs((normal*mat3(viewMatrix)).y);
        float cliff=smoothstep(.04,.25,grade+.045*scatter);
        track=(1.-smoothstep(1.05,2.1,verge))*(1.-cliff)*smoothstep(.15,1.3,blendZone.y);
        `:''}
        ${dry?`
        float patchiness=smoothstep(-.15,.17,breakup.r+.42*breakup.g);
        float wet=0.;
        vec3 weights=vec3((1.-track)*(1.-patchiness),track,(1.-track)*patchiness);
        `:`
        float river=1.-smoothstep(.25,1.52,blendZone.y+scatter);
        float wet=1.-smoothstep(-.27,.52,blendZone.y+scatter*.27);
        vec3 weights=vec3((1.-track)*(1.-river),track*(1.-river),river);
        `}
        ${coast?`
        // Keep the damp band attached to terrain height. The irregular
        // upper edge affects only surface colour and roughness.
        float tide=blendZone.y+.125*scatter+.05*breakup.g;
        wet=max(wet,1.-smoothstep(.045,.29,tide));
        `:''}
        vec2 fieldUV=st/3.5+breakup.r*.04;
        vec2 roadUV=st/2.1;
        ${climate===2?`
        // Bend the shared coordinates of all three sand maps with two
        // smooth fields. Fine grains retain the same material alignment.
        vec2 driftUV=mat2(.8,.6,-.6,.8)*st/31.;
        vec2 drift=vec2(textureLod(soil,driftUV,4.).r,textureLod(soil,driftUV+.37,4.).r)-.5;
        roadUV+=drift*1.85;
        `:''}
        vec2 bankUV=${dry?'vec2(-st.y,st.x)/5.23+breakup.xy*.073':'st/2.9'};
        vec3 grass=texture2D(turf_diff,fieldUV).rgb;
        vec3 sand=texture2D(dirt_diff,roadUV).rgb;
        // The dirt scan has a bright centre that survives mip filtering.
        // Fade by projected texel footprint, including at grazing angles.
        vec2 dx=dFdx(roadUV), dy=dFdy(roadUV);
        float footprint=sqrt(abs(dx.x*dy.y-dx.y*dy.x));
        float distant=smoothstep(.012,.036,footprint);
        vec2 soilUV=mat2(.8,.6,-.6,.8)*st/47.;
        float shade=texture2D(soil,soilUV).r-.5;
        vec3 meanSoil=textureLod(dirt_diff,roadUV,10.).rgb;
        ${climate===2?`
        // Remove the baked light patch, retaining the scan's local contrast.
        vec3 localMean=textureLod(dirt_diff,roadUV,7.).rgb;
        sand*=clamp(meanSoil/max(localMean,vec3(.02)),vec3(.42),vec3(2.2));
        sand*=1.+.65*shade;
        `:''}
        sand=mix(sand,meanSoil*(1.+.95*shade),distant);
        // Keep the larger grass scan detailed longer than the road.
        float meadow=smoothstep(.022,.056,footprint);
        vec3 meanGrass=textureLod(turf_diff,fieldUV,11.).rgb;
        grass=mix(grass,meanGrass*(1.+.58*shade),meadow);
        vec3 detail=texture2D(${third}_diff,bankUV).rgb;
        vec3 colour=grass*weights.x*vec3(.79,1.27,.74)+sand*weights.y*vec3(1.16,.96,.78)+detail*weights.z*${dry?'vec3(.88,1.18,.73)':'.91'};
        // Low frequency colour varies across the entire map, independent of tile UVs.
        vec3 tint=clamp(diffuseColor.rgb/vec3(.22,.225,.083),vec3(.35),vec3(1.85));
        diffuseColor.rgb=colour*mix(vec3(1.),tint,.56*${dry?'(1.-track)':'weights.x'})*(1.-.49*wet);
        ${climate===1?'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.69,.78,.85)*(.9+.42*scatter),smoothstep(.15,1.1,blendZone.y)*(.74+.19*breakup.r));':''}
        ${region?`
        vec3 stone=detail*vec3(.83,.79,.72)+vec3(.084,.072,.062);
        diffuseColor.rgb=mix(diffuseColor.rgb,stone,cliff);
        diffuseColor.rgb*=1.+.23*shade+.14*breakup.g;
        ${climate===1?'diffuseColor.rgb*=1.-.52*track;':''}
        `:''}
        vec3 worn=settlementMask(vec3(worldXZ.x,0.,worldXZ.y))*(1.-wet);
        ${region?'worn*=1.-cliff;':''}
        vec2 gritUV=st/3.3+breakup.rg*.035;
        vec3 chips=texture2D(gravel_diff,gritUV).rgb;
        diffuseColor.rgb=trodden(diffuseColor.rgb,worn,chips,sand,scatter);
        ${lite?'':`
        vec3 surface=texture2D(turf_arm,fieldUV).rgb*weights.x+
          texture2D(dirt_arm,roadUV).rgb*weights.y+texture2D(${third}_arm,bankUV).rgb*weights.z;
        roughnessFactor=mix(clamp(surface.g,.48,.97),.25,wet);
        diffuseColor.rgb*=mix(.32,1.,surface.r);
        vec3 fine=texture2D(${third}_nor_gl,bankUV).xyz;
        ${dry?'fine.xy=vec2(fine.y,1.-fine.x);':''}
        vec3 bumps=texture2D(turf_nor_gl,fieldUV).xyz*weights.x+
          texture2D(dirt_nor_gl,roadUV).xyz*weights.y+fine*weights.z;
        float abrasion=smoothstep(.12,.75,max(worn.r,worn.g));
        bumps=mix(bumps,mix(texture2D(dirt_nor_gl,roadUV).xyz,texture2D(gravel_nor_gl,gritUV).xyz,worn.b*.75),abrasion);
        roughnessFactor=mix(roughnessFactor,.91,abrasion);
        vec2 slope=(bumps.xy*2.-1.)*.86;
        normal=normalize(normal+mat3(viewMatrix)*vec3(slope.x,0.,-slope.y));
        `}
      `)
  }
  return material
}
