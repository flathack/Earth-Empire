import * as T from 'three'

// One metre per UV tile. Sample the fibres in local units along the roof
// slope. Use the same height field for colour, roughness and normal variation.
export function finishLodge(house){
  const n=512
  let seed=2027
  function random(){seed=Math.imul(seed,1664525)+1013904223>>>0;return seed/4294967296}
  const phases=Array.from({length:8},()=>random()*6.28)
  function material(reed){
    const heights=new Float32Array(n*n)
    for(let i=0;i<heights.length;i++){
      const u=(i%n)/n,v=Math.floor(i/n)/n
      let h=0
      for(let k=0;k<8;k++){
        const f=2**k,a=6.28318530718
        const wave=reed?Math.sin(a*(u*f+Math.sin(v*a*2)*f*.0016)+phases[k]):
          Math.sin(a*(u*f+v*(f+1))+phases[k])*Math.sin(a*(v*f-u*2)+phases[7-k])
        h+=wave*(reed?.037+k*.011:.12-k*.008)
      }
      heights[i]=h+(random()-.5)*(reed?.18:.4)
    }
    const shade=new Uint8Array(n*n*4),normal=new Uint8Array(n*n*4)
    const clamp=v=>Math.min(255,Math.max(0,Math.round(v)))
    for(let i=0;i<heights.length;i++){
      const h=heights[i],j=i*4
      const x=(heights[i%n?i-1:i+n-1]-h)*(reed?1.4:.61)
      const y=(heights[(i+n)%(n*n)]-h)*(reed?.48:.61)
      const scale=127/Math.hypot(x,y,1)
      const tone=clamp((reed?148:176)+h*(reed?192:198))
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
    if(reed){
      const {uv,position}=mesh.geometry.attributes
      for(let i=0;i<uv.count;i++){
        const v=uv.getY(i)
        uv.setXY(i,position.getZ(i),v+Math.floor(position.getY(i-i%4)*2)*.319)
      }
      uv.needsUpdate=true
    }
  })
}
