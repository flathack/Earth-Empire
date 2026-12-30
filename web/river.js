import * as T from 'three'

const up=new T.Vector3(0,1,0)

// A second camera sees the scene from below the river. Its near plane is
// the water surface, so neither the bed nor buried geometry blocks the view.
export function reflectCamera(camera,mirror,project,level=-.32){
  camera.updateMatrixWorld()
  mirror.position.copy(camera.position)
  mirror.position.y=2*level-camera.position.y
  const forward=camera.getWorldDirection(new T.Vector3()).reflect(up)
  mirror.up.set(0,1,0).applyQuaternion(camera.quaternion).reflect(up)
  mirror.lookAt(forward.add(mirror.position))
  mirror.updateMatrixWorld()
  const p=mirror.projectionMatrix.copy(camera.projectionMatrix)
  project.multiplyMatrices(p,mirror.matrixWorldInverse)
  const clip=new T.Plane(up.clone(),-level).applyMatrix4(mirror.matrixWorldInverse)
  const row=new T.Vector4(...clip.normal.toArray(),clip.constant)
  const corner=new T.Vector4(Math.sign(row.x),Math.sign(row.y),1,1).applyMatrix4(camera.projectionMatrixInverse)
  row.multiplyScalar(2/row.dot(corner))
  for(let i=0;i<4;i++)p.elements[4*i+2]=row.getComponent(i)-p.elements[4*i+3]
  mirror.projectionMatrixInverse.copy(p).invert()
}

// Ground is piecewise linear. A patch whose vertices all clear sea level
// cannot expose the plane through a triangle interior. Neighbouring patches
// share their boundary samples. Include the stretched outer apron regardless
// of its height, and leave a small tolerance for depth-buffer precision.
export function waterVisibility(position,n,width){
  const patches=[],stride=n+1,half=width/2
  for(let z=0;z<n;z+=8)for(let x=0;x<n;x+=8){
    const endX=Math.min(x+8,n),endZ=Math.min(z+8,n)
    const left=position.getX(x),right=position.getX(endX)
    const top=position.getZ(z*stride),bottom=position.getZ(endZ*stride)
    let wet=left<=-half||right>=half||top<=-half||bottom>=half
    for(let j=z;j<=endZ&&!wet;j++)for(let i=x;i<=endX;i++){
      if(position.getY(j*stride+i)<=.05){wet=true;break}
    }
    if(wet)patches.push(new T.Box3(
      new T.Vector3(left,0,top),new T.Vector3(right,0,bottom)
    ).expandByScalar(.05))
  }
  return frustum=>{
    for(const patch of patches)if(frustum.intersectsBox(patch))return true
    return false
  }
}

export function river(scene,grain,clock,lite,terrain,waterVisible){
  const level=terrain?0:-.32
  const width=terrain?.width
  const mirror=new T.PerspectiveCamera()
  mirror.layers.set(1)
  const matrix=new T.Matrix4(),strength={value:0}
  const target=lite?null:new T.WebGLRenderTarget(640,360)
  const material=new T.MeshStandardMaterial({roughness:.36})
  material.customProgramCacheKey=()=>(lite?'river-sky':'river-planar')+(width?'-coast':'')
  material.onBeforeCompile=shader=>{
    shader.uniforms.grain={value:grain}
    shader.uniforms.elapsed=clock
    shader.uniforms.mirrorStrength=strength
    shader.uniforms.mirrorVP={value:matrix}
    shader.uniforms.reflection={value:target?.texture??null}
    const varying=width?'varying float waterDepth;':''
    const attribute=width?'attribute float bedDepth;':''
    shader.vertexShader=varying+attribute+'varying vec3 riverPoint;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nriverPoint=(modelMatrix*vec4(position,1.)).xyz;'+(width?'waterDepth=bedDepth;':''))
    shader.fragmentShader=varying+`
      varying vec3 riverPoint;
      uniform sampler2D grain,reflection;
      uniform float elapsed,mirrorStrength;
      uniform mat4 mirrorVP;
    `+shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      vec2 p=riverPoint.xz;
      vec2 flow=p*vec2(.052,.15);
      vec3 a=texture2D(grain,flow-vec2(elapsed*.022,elapsed*.003)).rgb;
      vec3 b=texture2D(grain,flow.yx*1.67-vec2(.005,.042)*elapsed).rgb;
      vec2 slopes=(a.rg+b.gr-1.)*vec2(.105,.18);
      slopes.y+=.035*sin(p.y*14.+a.r*8.+p.x*1.4-elapsed*1.9);
      normal=normalize(mat3(viewMatrix)*vec3(slopes.x,1.,slopes.y));
      ${width?`
      float shore=1.-smoothstep(.0,1.8,waterDepth+.28*(a.r-.5));
      float shade=1.;
      vec3 riverBed=mix(vec3(.006,.045,.072),vec3(.11,.18,.124),shore);
      `:`
      float shore=smoothstep(2.2,4.2,abs(p.y)+.65*(a.r-.5));
      float shade=.48+.52*smoothstep(4.5,5.45,abs(p.x));
      vec3 riverBed=mix(vec3(.006,.039,.043),vec3(.105,.112,.062),shore);
      `}
      diffuseColor.rgb=riverBed*shade*(.80+.20*(a.r+b.r));
      float grazing=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
      float reflectance=.075+.69*pow(grazing,3.);
      vec3 reflected=vec3(.34,.51,.63);
      ${lite?'':`
        vec4 projected=mirrorVP*vec4(riverPoint,1.);
        vec2 uv=projected.xy/projected.w*.5+.5+slopes*.16;
        reflected=mix(reflected,texture2D(reflection,clamp(uv,.001,.999)).rgb,mirrorStrength);
      `}
    `).replace('#include <opaque_fragment>',`
      outgoingLight=mix(totalDiffuse,reflected*vec3(.72,.86,.92),reflectance)+min(totalSpecular,vec3(.35));
      #include <opaque_fragment>
    `)
  }
  const cells=width?Math.ceil(width)+32:1
  const geometry=new T.PlaneGeometry(width??470,width??12,cells,cells).rotateX(-Math.PI/2)
  if(width){
    const p=geometry.attributes.position,depth=new T.BufferAttribute(new Float32Array(p.count),1)
    const axis=i=>{
      const outside=Math.abs(i)-width/2
      return outside<=0?i:Math.sign(i)*(width/2+outside**2*Math.max(1,width/128))
    }
    for(let i=0;i<p.count;i++){
      const x=axis(i%(cells+1)-cells/2),z=axis(Math.floor(i/(cells+1))-cells/2)
      p.setXYZ(i,x,0,z)
      depth.setX(i,-terrain.elevation(x,z))
    }
    geometry.setAttribute('bedDepth',depth)
  }
  const water=new T.Mesh(geometry,material)
  water.name='river-surface'
  water.position.y=level
  water.receiveShadow=true
  scene.add(water)
  const frustum=new T.Frustum(),vp=new T.Matrix4()
  const a=width?width/2:65,b=width?width/2:5
  const bounds=new T.Box3(new T.Vector3(-a,level,-b),new T.Vector3(a,level,b))
  const canReflect=waterVisible??(view=>view.intersectsBox(bounds))
  return (renderer,camera)=>{
    if(!target)return
    strength.value=1-T.MathUtils.smoothstep(camera.position.y,28,44)
    if(!strength.value)return
    camera.updateMatrixWorld()
    vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(vp)
    if(!canReflect(frustum))return
    reflectCamera(camera,mirror,matrix,level)
    const previous=renderer.getRenderTarget(),update=renderer.shadowMap.autoUpdate
    try{
      renderer.shadowMap.autoUpdate=false
      renderer.setRenderTarget(target)
      renderer.render(scene,mirror)
    }finally{
      renderer.setRenderTarget(previous)
      renderer.shadowMap.autoUpdate=update
    }
  }
}
