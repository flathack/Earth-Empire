import * as T from 'three'

// Both views consume the same server mask. No local reconstruction of hidden units.
export function fog(){
  const data=new Uint8Array(10000).fill(255)
  const texture=new T.DataTexture(data,100,100,T.RedFormat)
  texture.magFilter=texture.minFilter=T.LinearFilter
  texture.needsUpdate=true
  const chart=document.createElement('canvas')
  chart.width=chart.height=100
  const ctx=chart.getContext('2d'), pixels=ctx.createImageData(100,100)
  let previous
  const materials=new WeakSet()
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
        shader.vertexShader='varying vec2 visionUV;\n'+shader.vertexShader.replace('#include <project_vertex>',`
          #include <project_vertex>
          vec3 worldOffset = mvPosition.xyz * mat3(viewMatrix);
          visionUV = (worldOffset.xz+cameraPosition.xz)*.01+.5;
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
        shader.fragmentShader='varying vec2 visionUV; uniform sampler2D visibilityGrid;\n'+shader.fragmentShader.replace('#include <fog_fragment>',`
          #include <fog_fragment>
          float visibility = texture2D(visibilityGrid,visionUV).r;
          vec3 mist = vec3(.085,.116,.13);
          gl_FragColor.rgb = mix(mist,gl_FragColor.rgb,visibility);
        `)
      }
    })
  }
  function update(mask){
    if(!mask||mask===previous)return
    previous=mask
    for(let i=0;i<data.length;i++){
      const level=mask.charCodeAt(i)-48
      data[i]=[0,105,255][level]
      pixels.data[4*i+3]=255-data[i]
    }
    ctx.putImageData(pixels,0,0)
    texture.needsUpdate=true
  }
  return {apply,update,chart}
}
