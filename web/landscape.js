import * as THREE from 'three'

const { abs, sin, cos, floor, max, min, PI } = Math
const smooth = (a,b,x) => THREE.MathUtils.smoothstep(x,a,b)
const mix = THREE.MathUtils.lerp

// Tileable value noise. Seed and lattice are independent of game randomness.
function hash(x,z) {
  let n = Math.imul(x,1597334677) ^ Math.imul(z,3812015801)
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d)
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

function noise(x,z,period=65536) {
  const i=floor(x), j=floor(z), mask=period-1
  const u=smooth(0,1,x-i), v=smooth(0,1,z-j)
  return mix(
    mix(hash(i&mask,j&mask),hash((i+1)&mask,j&mask),u),
    mix(hash(i&mask,(j+1)&mask),hash((i+1)&mask,(j+1)&mask),u),v)
}

function grainMap() {
  const size=512, pixels=new Uint8Array(size*size*4)
  for(let z=0;z<size;z++) for(let x=0;x<size;x++) {
    const idx=4*(z*size+x)
    const n=p=>noise(x*p/size,z*p/size,p)
    pixels[idx]=255*(.32*n(16)+.28*n(32)+.22*n(64)+.18*n(128))
    pixels[idx+1]=255*(.5*n(128)+.3*n(256)+.2*hash(x,z))
    pixels[idx+2]=255*hash(x+42,z)
    pixels[idx+3]=255
  }
  const map=new THREE.DataTexture(pixels,size,size)
  map.wrapS=map.wrapT=THREE.RepeatWrapping
  map.generateMipmaps=true
  map.minFilter=THREE.LinearMipmapLinearFilter
  map.magFilter=THREE.LinearFilter
  map.needsUpdate=true
  return map
}

// Positive on land. The visual shoreline meanders within the navigation margin.
function shore(x,z) {
  return abs(z)-4 + smooth(4,10,abs(x))*(noise(x*.22,z*.45)-.5
    +.39*sin(x*.31)+.17*sin(x*1.7))
}

function elevation(x,z) {
  const margin=max(abs(x),abs(z))-50
  const hills=smooth(0,26,margin)*(3+noise(x*.04,z*.04)*8+noise(x*.12,z*.12)*2)
    +smooth(24,128,margin)*(noise(x*.022,z*.022)*35)
  return -.91*(1-smooth(-1.35,.55,shore(x,z)))+hills*smooth(0,26,abs(z)-4)
}

function road(x,z) {
  const a=abs(z)
  const center= -Math.sign(z)*(10*smooth(5,16,a)+1.2*sin(a*.43)*smooth(16,26,a))
  return (1-smooth(5,13,a)) * 3.8 + 1.15 - abs(x-center)
    + (noise(x*.85,z*.85)-.5)*1.3 - max(0,a-19)*.13
}

function surface(scene,grain,clock) {
  const n=288
  const geo=new THREE.PlaneGeometry(1,1,n,n).rotateX(-PI/2)
  const position=geo.attributes.position, colors=[]
  const axis=i=>Math.sign(i)*(abs(i)*.45 + max(0,abs(i)-122)**2*.36)
  const grass=new THREE.Color(0x788047), straw=new THREE.Color(0xb09d65)
  const shade=new THREE.Color(0x445431), path=new THREE.Color(0xb7976c)
  const bank=new THREE.Color(0x7c745a), wet=new THREE.Color(0x433e31)
  const c=new THREE.Color()
  for(let i=0;i<position.count;i++) {
    const x=axis(i%(n+1)-n/2), z=axis(floor(i/(n+1))-n/2)
    const y=elevation(x,z), s=shore(x,z)
    position.setXYZ(i,x,y,z)
    const moisture=noise(x*.085,z*.085)*.6+noise(x*.26,z*.26)*.4
    c.copy(grass).lerp(straw,smooth(.43,.88,moisture))
      .lerp(shade,1-smooth(.16,.54,moisture))
      .lerp(path,.85*smooth(-.8,.85,road(x,z)))
      .lerp(bank,1-smooth(.28,1.9,s+noise(x,z)*.52))
      .lerp(wet,1-smooth(-.26,.42,s))
      .multiplyScalar((.76+.45*noise(x*1.32,z*1.32))*(1-.46*smooth(48,64,max(abs(x),abs(z)))))
    colors.push(c.r,c.g,c.b)
  }
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  geo.computeVertexNormals()

  function material(water) {
    const mat=new THREE.MeshStandardMaterial({vertexColors:!water,roughness:water ? .23 : .96})
    mat.customProgramCacheKey=()=>water?'river':'meadow'
    mat.onBeforeCompile=shader=>{
      shader.uniforms.grain={value:grain}
      shader.uniforms.elapsed=clock
      shader.vertexShader='varying vec2 worldXZ;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\n worldXZ = position.xz;')
      shader.fragmentShader='varying vec2 worldXZ; uniform sampler2D grain; uniform float elapsed;\n'+shader.fragmentShader
        .replace('#include <normal_fragment_maps>',water?`
          vec2 uv=worldXZ*vec2(.044,.12);
          vec3 a=texture2D(grain,uv-vec2(elapsed*.025,elapsed*.006)).rgb;
          vec3 b=texture2D(grain,uv.yx*1.9-vec2(-elapsed*.01,elapsed*.051)).rgb;
          vec2 slope=(a.rg+b.gr-1.)*vec2(.21,.41);
          normal=normalize(mat3(viewMatrix)*vec3(slope.x,1.,slope.y));
          float edge=smoothstep(2.1,4.35,abs(worldXZ.y)+a.r*.65);
          vec3 water=mix(vec3(.016,.076,.084),vec3(.132,.161,.097),edge);
          float fresnel=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
          diffuseColor.rgb=mix(water,vec3(.44,.62,.75),.064+fresnel*.87);
          diffuseColor.rgb+=.029*(a.r+b.r-1.)+.14*edge*smoothstep(1.39,1.72,a.r+b.r);
          diffuseColor.rgb*=.64+.36*smoothstep(4.4,5.6,abs(worldXZ.x));
        `:`
          vec3 a=texture2D(grain,worldXZ*.13).rgb;
          vec3 b=texture2D(grain,worldXZ.yx*.37).rgb;
          diffuseColor.rgb*=max(.25,1.+dot(a-.5,vec3(.66,.65,.52))+dot(b-.5,vec3(.45,.54,.39)));
          normal=normalize(normal+mat3(viewMatrix)*vec3(a.g-.5,0.,b.g-.5)*.54);
        `)
    }
    return mat
  }
  const land=new THREE.Mesh(geo,material(false))
  const water=new THREE.Mesh(new THREE.PlaneGeometry(470,12).rotateX(-PI/2),material(true))
  water.position.y=-.32
  water.receiveShadow=land.receiveShadow=true
  scene.add(land,water)
}

// A cutout of several hundred tiny sprays, layered on intersecting planes.
// Keeping alpha in the source texture lets the shadow pass use the same silhouette.
export function foliage() {
  const size=256,data=new Uint8Array(size*size*4)
  for(let i=0;i<220;i++) {
    const a=hash(i,8)*PI*2,r=Math.sqrt(hash(i,17))*.365
    const x=.5+cos(a)*r, y=.5+sin(a)*r
    for(let j=0;j<16;j++) {
      const t=hash(i,j+22)*PI*2
      const u=floor(size*(x+cos(t)*hash(i,j+124)*.109))
      const v=floor(size*(y+sin(t)*hash(i,j+246)*.108))
      const value=70+floor(83*hash(i,j+321)+62*y+37*hash(i,128))
      for(let k=-4;k<=4;k++) for(let l=-4;l<=4;l++) {
        const d=cos(t)*k+sin(t)*l, w=sin(t)*k-cos(t)*l
        if(d*d*.0625+w*w*.32>1) continue
        const n=((v+l)*size+u+k)*4
        data[n]=data[n+1]=data[n+2]=value
        data[n+3]=255
      }
    }
  }
  const map=new THREE.DataTexture(data,size,size)
  map.generateMipmaps=true
  map.minFilter=THREE.LinearMipmapLinearFilter
  map.magFilter=THREE.LinearFilter
  map.needsUpdate=true
  const material=new THREE.MeshLambertMaterial({map,alphaTest:.43,side:THREE.DoubleSide})
  const xyz=[],uv=[]
  for(let j=0;j<4;j++) {
    const plane=new THREE.PlaneGeometry(2.5,2.5).toNonIndexed()
    plane.rotateX(j===3?-PI/2:.23).rotateY(PI*j/3)
    xyz.push(...plane.attributes.position.array)
    uv.push(...plane.attributes.uv.array)
  }
  const geo=new THREE.BufferGeometry()
  geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3))
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  geo.computeVertexNormals()
  return [geo,material]
}

export function landscape(scene) {
  let seed=18027
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const range=(a,b)=>mix(a,b,random())
  const grain=grainMap(),clock={value:0}
  surface(scene,grain,clock)
  const batches=[]
  function batch(geometry,material=new THREE.MeshStandardMaterial({roughness:.92}),cast=true) {
    const matrices=[],colors=[]
    const obj=new THREE.Object3D()
    batches.push(()=>{
      const mesh=new THREE.InstancedMesh(geometry,material,matrices.length)
      matrices.forEach((m,i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,colors[i])})
      mesh.castShadow=cast
      mesh.receiveShadow=true
      scene.add(mesh)
    })
    return (x,y,z,sx,sy,sz,color,rx=0,ry=0,rz=0)=>{
      obj.position.set(x,y,z)
      obj.scale.set(sx,sy,sz)
      obj.rotation.set(rx,ry,rz)
      obj.updateMatrix()
      matrices.push(obj.matrix.clone())
      colors.push(new THREE.Color(color))
    }
  }
  // UVs run along each timber. Offset the annual rings between planks.
  const wood=grain.clone()
  wood.repeat.set(1,1)
  wood.needsUpdate=true
  const timber=new THREE.MeshStandardMaterial({map:wood,roughness:.93})
  timber.onBeforeCompile=shader=>{
    shader.vertexShader='varying float timberOffset;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n timberOffset = dot(instanceMatrix[3].xz, vec2(.37,.61));')
    shader.fragmentShader='varying float timberOffset;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      vec2 uv=vMapUv+timberOffset;
      vec3 warp=texture2D(map,uv*vec2(.55,.18)).rgb;
      vec2 grainUV=vec2(uv.x*.19,uv.y*.81+warp.r*.09);
      vec3 lines=texture2D(map,grainUV).rgb;
      float ring=.5+.5*sin(78.*grainUV.y+lines.r*5.);
      float join=smoothstep(.0,.09,min(vMapUv.y,1.-vMapUv.y));
      float wear=.48+.48*(warp.r-.5)+.46*(lines.r-.5)+.12*ring+.15*(warp.b-.5);
      diffuseColor.rgb*=max(.15,wear)*mix(.53,1.,join);
    `)
  }
  const plank=batch(new THREE.BoxGeometry(),timber)
  const pole=batch(new THREE.CylinderGeometry(.8,1,1,9),timber)
  const peg=batch(new THREE.CylinderGeometry(1,1,1,7))
  for(let i=0;i<40;i++) {
    const z=(i-19.5)*.25
    plank(range(-.06,.06),-.09,z,range(9.94,10.15),range(.15,.19),.242,
      new THREE.Color(0xbb966f).multiplyScalar(range(.69,1.1)),range(-.035,.035))
    for(const x of [-4.3,-1.5,1.5,4.3]) peg(x,.004,z,.029,.017,.029,0x483a2d)
  }
  for(const x of [-4.3,-1.5,1.5,4.3]) {
    plank(x,-.29,0,.32,.29,10.3,0x806347)
    for(let i=-1;i<=1;i++) pole(x,-.8,3*i,.22,1.14,.22,0x624a32)
  }
  for(const x of [-4.93,4.93]) {
    for(let i=-2;i<=2;i++) {
      pole(x,-.36,2.4*i,.16,2.7,.16,0x97795c,range(-.02,.02))
      for(let j=0;j<3;j++) peg(x,.65+j*.046,2.4*i,.151,.041,.151,0x9b8054)
    }
    pole(x,.81,0,.083,10,.083,0xc0a37b,PI/2)
  }
  // Scattered river stones use one weathered base mesh with per-instance transforms.
  const rockGeo=new THREE.IcosahedronGeometry(1,1)
  const p=rockGeo.attributes.position
  for(let i=0;i<p.count;i++) {
    const v=new THREE.Vector3().fromBufferAttribute(p,i)
    v.multiplyScalar(.77+.39*noise(v.x*2+v.y,v.z*3))
    p.setXYZ(i,v.x,v.y,v.z)
  }
  rockGeo.computeVertexNormals()
  const rockMat=new THREE.MeshStandardMaterial({roughness:.89})
  rockMat.onBeforeCompile=shader=>{
    shader.uniforms.grain={value:grain}
    shader.vertexShader='varying vec3 stone;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n stone = position;')
    shader.fragmentShader='varying vec3 stone; uniform sampler2D grain;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 speckle=texture2D(grain,stone.xz*.54+stone.y*.32).rgb;
      diffuseColor.rgb*=max(.22,1.+dot(speckle-.5,vec3(.72,.63,.54)))*smoothstep(-.8,.65,stone.y);
    `)
  }
  const rock=batch(rockGeo,rockMat)
  for(let i=0;i<1150;i++) {
    const x=range(-68,68), z=(random()<.5?1:-1)*range(3.2,5.55)
    if(abs(x)<5.2) continue
    const radius=.035+random()**3*.47
    rock(x,elevation(x,z)-.02,z,radius,range(.45,.88)*radius,radius*range(.6,1.4),
      new THREE.Color(0x887f6e).multiplyScalar(range(.52,1.25)),range(-.28,.28),random()*PI)
  }

  // Tufts with shaded roots, tapered tips and irregular lean.
  const blades=[],tints=[]
  for(let j=0;j<12;j++) {
    const a=range(0,PI*2), x=range(-.16,.16),z=range(-.16,.16),h=range(.43,1)
    const dx=cos(a)*.024,dz=sin(a)*.024
    blades.push(x-dx,0,z-dz,x+dx,0,z+dz,x+dz*9,h,z-dx*9)
    tints.push(.34,.34,.24,.46,.5,.31,1.45,1.35,.97)
  }
  const tuft=new THREE.BufferGeometry()
  tuft.setAttribute('position',new THREE.Float32BufferAttribute(blades,3))
  tuft.setAttribute('color',new THREE.Float32BufferAttribute(tints,3))
  tuft.computeVertexNormals()
  const stalks=new THREE.MeshLambertMaterial({side:THREE.DoubleSide,vertexColors:true})
  stalks.onBeforeCompile=shader=>{
    shader.uniforms.elapsed=clock
    shader.vertexShader='uniform float elapsed;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      vec3 transformed = vec3(position);
      vec2 root=instanceMatrix[3].xz;
      float wind=sin(elapsed*1.7+root.x*.7+root.y*.3)+.36*cos(root.x*3.+elapsed*3.1);
      transformed.x+=.105*wind*position.y*position.y;
    `)
  }
  const grass=batch(tuft,stalks,false)
  for(let i=0;i<7600;i++) {
    const x=range(-54,54),z=i<2600?(random()<.5?1:-1)*range(3.85,6.8):range(-54,54)
    const s=shore(x,z), reed=s<1.46
    if(s<-.43||road(x,z)>-.2||(!reed&&noise(x*.42,z*.42)<.44)) continue
    const h=reed?range(.27,.93):range(.085,.29)
    const color=new THREE.Color(reed?0x85843e:0x9d9a51).multiplyScalar(range(.62,1.14))
    grass(x,elevation(x,z)-.028,z,range(.64,1.23),h,1,color,0,PI*random())
  }

  // Wooded foothills beyond the playable area.
  const trunk=batch(new THREE.CylinderGeometry(.33,1,1,7))
  const crown=batch(...foliage())
  for(let i=0;i<2150;i++) {
    const x=range(-89,89),z=range(-89,89)
    if(max(abs(x),abs(z))<54||abs(z)<6||noise(x*.071,z*.071)<.27) continue
    const y=elevation(x,z)-.45,h=range(4.5,12),r=h*range(.14,.28)
    trunk(x,y+h*.35,z,h*.026,h*.75,h*.026,0x523e2f)
    for(let j=0;j<3;j++) {
      const spin=j*2*PI/3
      trunk(x+cos(spin)*r*.39,y+h*.46,z-sin(spin)*r*.39,
        h*.012,h*.29,h*.012,0x4e3e32,0,spin,-.64)
    }
    const hue=range(.19,.27)
    for(let j=0;j<8;j++) {
      const a=PI*.77*j, d=r*(1-j/8)
      crown(x+sin(a)*d,y+h*(.52+.045*j),z+cos(a)*d,
        r*range(.5,.91),h*range(.1,.22),r*range(.52,.96),
        new THREE.Color().setHSL(hue,.41,.068+j*.015),random(),a,random())
    }
  }

  for(const flush of batches) flush()
  return seconds=>{clock.value=seconds}
}
