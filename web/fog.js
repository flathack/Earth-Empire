import {paintFog,side} from './round-fog.js'
import * as T from 'three'

// Both views consume the same server mask. No local reconstruction of hidden units.
export function fog(){
  const data=new Uint8Array(side*side).fill(255)
  const texture=new T.DataTexture(data,side,side,T.RedFormat)
  texture.magFilter=texture.minFilter=T.LinearFilter
  texture.needsUpdate=true
  const chart=document.createElement('canvas')
  chart.width=chart.height=side
  const ctx=chart.getContext('2d'), pixels=ctx.createImageData(side,side)
  let previous,last=[]
  const materials=new WeakSet(),scale={value:.01},edge={value:0}
  function apply(root){
    root.traverse(node=>{
      const mat=node.material
      if(!mat||materials.has(mat)||mat.isShaderMaterial)return
      materials.add(mat)
      const compile=mat.onBeforeCompile,key=mat.customProgramCacheKey()
      mat.customProgramCacheKey=()=>key+'-vision'
      mat.onBeforeCompile=(shader,renderer)=>{
        compile.call(mat,shader,renderer)
        shader.uniforms.visibilityGrid={value:texture}
        shader.uniforms.visionScale=scale
        shader.uniforms.visionEdge=edge
        shader.vertexShader='uniform float visionScale; varying vec2 visionUV;\n'+shader.vertexShader.replace('#include <project_vertex>',`
          #include <project_vertex>
          vec3 worldOffset = mvPosition.xyz * mat3(viewMatrix);
          visionUV = (worldOffset.xz+cameraPosition.xz)*visionScale+.5;
        `)
        // Hidden opaque land needs depth and the fog colour only. Skip the
        // nine terrain maps, normal reconstruction and lighting in that case.
        if(mat.userData.opaqueGround)shader.fragmentShader=shader.fragmentShader.replace('void main() {',`
          void main() {
            if(texture2D(visibilityGrid,visionUV).r==0.){
              gl_FragColor=vec4(.085,.116,.13,1.);
              return;
            }
        `)
        shader.fragmentShader='uniform float visionEdge; varying vec2 visionUV; uniform sampler2D visibilityGrid;\n'+shader.fragmentShader.replace('#include <fog_fragment>',`
          #include <fog_fragment>
          float visibility = texture2D(visibilityGrid,visionUV).r;
          if(visionEdge>0.){
            vec2 outside=abs(visionUV-.5)-.5;
            visibility*=1.-smoothstep(0.,visionEdge,max(outside.x,outside.y));
          }
          vec3 mist = vec3(.085,.116,.13);
          gl_FragColor.rgb = mix(mist,gl_FragColor.rgb,visibility);
        `)
      }
    })
  }
  function update(mask,circles=[],width=100){
    if(!mask||mask===previous&&circles.length===last.length&&circles.every((v,i)=>v===last[i]))return
    previous=mask
    last=circles
    paintFog(data,mask,circles,width)
    for(let i=0;i<data.length;i++)pixels.data[4*i+3]=255-data[i]
    ctx.putImageData(pixels,0,0)
    texture.needsUpdate=true
  }
  return {apply,update,chart,setWidth(width){scale.value=1/width;edge.value=9/width}}
}
