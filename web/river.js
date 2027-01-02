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

// Use exactly the triangles of the rendered terrain, including the stretched
// apron. Interpolated depth then vanishes at the visible waterline on every
// map size. No second elevation grid or extra WASM calls are needed.
export function coastalPlane(bed){
  const source=bed.attributes.position
  const cells=bed.parameters.widthSegments
  const plane=new T.PlaneGeometry(1,1,cells,cells).rotateX(-Math.PI/2)
  const depth=new T.BufferAttribute(new Float32Array(source.count),1)
  for(let i=0;i<source.count;i++){
    plane.attributes.position.setXYZ(i,source.getX(i),0,source.getZ(i))
    depth.setX(i,-source.getY(i))
  }
  plane.setAttribute('bedDepth',depth)
  return plane
}

export function river(scene,grain,clock,lite,bed,waterVisible,climate=0,weed){
  const level=bed?0:-.32
  const mirror=new T.PerspectiveCamera()
  mirror.layers.set(1)
  const matrix=new T.Matrix4(),strength={value:0}
  const target=lite?null:new T.WebGLRenderTarget(640,360)
  // Seaweed meadows, sampled once per vertex: `weed(x,z)` from 0 to 1.
  weed=bed&&!lite&&climate!==1?weed:null
  const material=new T.MeshStandardMaterial({roughness:.36,transparent:!!bed})
  material.customProgramCacheKey=()=>(lite?'river-sky':'river-planar')+(bed?'-coast':'')+(climate||'')+(weed?'-weed':'')
  material.onBeforeCompile=shader=>{
    shader.uniforms.grain={value:grain}
    shader.uniforms.elapsed=clock
    shader.uniforms.mirrorStrength=strength
    shader.uniforms.mirrorVP={value:matrix}
    shader.uniforms.reflection={value:target?.texture??null}
    const varying=(bed?'varying float waterDepth;':'')+(weed?'varying float waterWeed;':'')
    const attribute=(bed?'attribute float bedDepth;':'')+(weed?'attribute float bedWeed;':'')
    shader.vertexShader=varying+attribute+'varying vec3 riverPoint;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nriverPoint=(modelMatrix*vec4(position,1.)).xyz;'+(bed?'waterDepth=bedDepth;':'')+(weed?'waterWeed=bedWeed;':''))
    shader.fragmentShader=varying+`
      varying vec3 riverPoint;
      uniform sampler2D grain,reflection;
      uniform float elapsed,mirrorStrength;
      uniform mat4 mirrorVP;
      ${climate===1?`
      // Broken plates: distance to the two nearest of the scattered centres.
      vec2 plates(vec2 p){
        vec2 cell=floor(p),near=vec2(9.);
        for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
          vec2 q=cell+vec2(i,j);
          vec2 h=fract(sin(vec2(dot(q,vec2(127.1,311.7)),dot(q,vec2(269.5,183.3))))*43758.5453);
          float d=length(q+.5+.42*sin(h*6.283+elapsed*.09)-p);
          near=d<near.x?vec2(d,near.x):vec2(near.x,min(near.y,d));
        }
        return near;
      }`:''}
    `+shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      vec2 p=riverPoint.xz;
      vec2 flow=p*vec2(.052,.15);
      vec3 a=texture2D(grain,flow-vec2(elapsed*.022,elapsed*.003)).rgb;
      vec3 b=texture2D(grain,flow.yx*1.67-vec2(.005,.042)*elapsed).rgb;
      vec2 slopes=(a.rg+b.gr-1.)*vec2(.105,.18);
      slopes.y+=.035*sin(p.y*14.+a.r*8.+p.x*1.4-elapsed*1.9);
      normal=normalize(mat3(viewMatrix)*vec3(slopes.x,1.,slopes.y));
      ${bed?`
      float shore=1.-smoothstep(.0,1.8,waterDepth+.28*(a.r-.5));
      // Crests move from greater depth towards zero. Fade out at distance
      // before the narrow ribbons of foam become subpixel highlights.
      float shallow=(1.-smoothstep(.06,.48,waterDepth))*(1.-smoothstep(42.,105.,length(vViewPosition)));
      float runup=waterDepth+.045*(a.r+b.r-1.)+.017*(a.g-.5);
      float phase=runup*33.+elapsed*1.86+1.6*(b.r-.5);
      float crest=smoothstep(.57,.99,cos(phase));
      float wash=1.-smoothstep(.002,.047,runup+.013*sin(phase));
      float bubbles=smoothstep(.24,.74,.56*a.g+.44*b.g);
      float foam=shallow*(.53*wash+.39*crest)*bubbles;
      float shade=1.;
      vec3 riverBed=mix(${climate===3?'vec3(.008,.085,.085),vec3(.1,.3,.2)':climate===2?'vec3(.008,.07,.11),vec3(.12,.27,.22)':'vec3(.006,.045,.072),vec3(.11,.18,.124)'},shore);
      `:`
      float shore=smoothstep(2.2,4.2,abs(p.y)+.65*(a.r-.5));
      float shade=.48+.52*smoothstep(4.5,5.45,abs(p.x));
      vec3 riverBed=mix(vec3(.006,.039,.043),vec3(.105,.112,.062),shore);
      `}
      ${weed?`
      // Blades show through the shallow water and sway with the swell.
      vec2 sway=p+.35*sin(elapsed*.7+p.yx*.6);
      float blades=texture2D(grain,sway*vec2(.11,.19)).g,tufts=texture2D(grain,p*.031+.4).r;
      float meadow=smoothstep(.50,.66,waterWeed+.3*(tufts-.5)+.12*(blades-.5))*smoothstep(.5,1.3,waterDepth)*(1.-smoothstep(4.,9.,waterDepth));
      riverBed=mix(riverBed,mix(vec3(.018,.062,.022),vec3(.075,.115,.03),blades),.72*meadow);
      `:''}
      diffuseColor.rgb=riverBed*shade*(.80+.20*(a.r+b.r));
      ${bed?`
      vec3 silt=vec3(.139,.121,.082)*(.68+.62*b.g);
      diffuseColor.rgb=mix(diffuseColor.rgb,silt,1.-smoothstep(.0,.155,runup));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.75,.82,.77),foam);
      roughnessFactor=mix(roughnessFactor,.77,foam);
      // Reveal the actual wet gravel between breaking crests.
      diffuseColor.a=mix(smoothstep(0.,.115,max(0.,runup)),1.,min(1.,foam*2.));
      ${climate===1?`
      vec2 wander=.22*sin(p.yx*.31+1.7*sin(p*.083))+.12*sin(p.yx*.83);
      vec2 cells=plates(p*.17+wander);
      float crack=cells.y-cells.x,open=mix(.015,.62,smoothstep(.2,3.2,waterDepth+2.*wander.x));
      float floe=smoothstep(open,open+.05,crack)*(1.-smoothstep(2.7,3.3,waterDepth+2.*wander.y))*step(0.,waterDepth);
      float rim=smoothstep(open+.16,open+.02,crack);
      vec3 iceTone=mix(vec3(.62,.74,.81),vec3(.3,.56,.68),rim*.55)*(.84+.3*texture2D(grain,p*.09).g);
      diffuseColor.rgb=mix(diffuseColor.rgb,iceTone,floe);
      diffuseColor.a=mix(diffuseColor.a,1.,floe);
      roughnessFactor=mix(roughnessFactor,.6,floe);
      normal=normalize(mix(normal,mat3(viewMatrix)*vec3(0.,1.,0.),floe));
      `:''}
      `:''}
      float grazing=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
      float reflectance=.075+.69*pow(grazing,3.);
      ${climate===1&&bed?'reflectance*=1.-.85*floe;':''}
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
  const geometry=bed?coastalPlane(bed):new T.PlaneGeometry(470,12).rotateX(-Math.PI/2)
  if(weed){
    const at=geometry.attributes.position,amount=new Float32Array(at.count)
    for(let i=0;i<at.count;i++)amount[i]=weed(at.getX(i),at.getZ(i))
    geometry.setAttribute('bedWeed',new T.BufferAttribute(amount,1))
  }
  const water=new T.Mesh(geometry,material)
  water.name='river-surface'
  if(bed)water.renderOrder=-1 // after opaque ground, before translucent overlays
  water.position.y=level
  water.receiveShadow=true
  scene.add(water)
  const frustum=new T.Frustum(),vp=new T.Matrix4()
  const a=bed?bed.attributes.position.getX(bed.parameters.widthSegments):65,b=bed?a:5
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
