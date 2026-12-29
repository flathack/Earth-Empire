import * as T from '/three/three.module.js'
import init,{Asset} from '/earth_assets.js'

const check=(ok,message)=>{if(!ok)throw Error(message)}
const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)

function geometry(asset,id){
  const mesh=new T.BufferGeometry()
  const data=new T.InterleavedBuffer(asset.vertices(id),11)
  for(const [name,size,offset] of [['position',3,0],['normal',3,3],['color',3,6],['uv',2,9]])
    mesh.setAttribute(name,new T.InterleavedBufferAttribute(data,size,offset))
  mesh.setIndex(new T.BufferAttribute(asset.indices(id),1))
  return mesh
}

function material(asset,id){
  const [map,normalMap,orm]=[0,1,2].map(channel=>{
    const bytes=asset.map(id,channel)
    const tex=new T.DataTexture(bytes,256,256)
    if(!channel)tex.colorSpace=T.SRGBColorSpace
    tex.wrapS=tex.wrapT=T.RepeatWrapping
    tex.generateMipmaps=true
    tex.minFilter=T.LinearMipmapLinearFilter
    tex.magFilter=T.LinearFilter
    tex.needsUpdate=true
    return tex
  })
  check(normalMap.image.data.some((n,i)=>i%4===0&&n<115),'Flat normal map')
  const pixels=orm.image.data
  for(let i=0;i<pixels.length;i+=4)
    check(pixels[i]===255&&pixels[i+1]>100&&pixels[i+1]<255&&pixels[i+2]===0,'ORM ordering')
  return new T.MeshStandardMaterial({map,normalMap,aoMap:orm,roughnessMap:orm,metalnessMap:orm,
    metalness:1,roughness:1,vertexColors:true,side:T.DoubleSide})
}

function areas(geo){
  const {position,uv}=geo.attributes
  const indices=geo.index.array
  const a=v(),b=v(),c=v()
  let surface=0,mapped=0
  for(let i=0;i<indices.length;i+=3){
    const j=indices[i],k=indices[i+1],l=indices[i+2]
    a.fromBufferAttribute(position,j)
    b.fromBufferAttribute(position,k).sub(a)
    c.fromBufferAttribute(position,l).sub(a)
    surface+=b.cross(c).length()
    mapped+=Math.abs((uv.getX(k)-uv.getX(j))*(uv.getY(l)-uv.getY(j))-
      (uv.getX(l)-uv.getX(j))*(uv.getY(k)-uv.getY(j)))
  }
  return {surface,mapped}
}

async function load(key,source){
  const bytes=new Uint8Array(await (await fetch('/'+key+'.glb')).arrayBuffer())
  if(key==='house0'){
    // Remove one required channel while keeping the GLB chunk lengths intact.
    const tampered=bytes.slice(),n=new DataView(bytes.buffer).getUint32(12,true)
    const json=new TextDecoder().decode(bytes.subarray(20,20+n))
    tampered.set(new TextEncoder().encode(json.replaceAll('"normalTexture"','"absentTexture"')),20)
    let refused=false
    try{new Asset(tampered)}catch(e){refused=String(e).includes('Missing normal')}
    check(refused,'Missing PBR channel accepted')
  }
  const asset=new Asset(bytes)
  const root=new T.Group(),unique=new Map(),parts=[]
  const stats={key,bytes:bytes.length,budget:asset.budget(),triangles:0,instances:asset.count()}
  const materials=new Map()
  let surface=0,mapped=0
  for(let i=0;i<asset.count();i++){
    const id=asset.geometry(i)
    if(!unique.has(id)){
      const geo=geometry(asset,id),channels=asset.maps(id).join(',')
      if(!materials.has(channels))materials.set(channels,material(asset,id))
      unique.set(id,[geo,materials.get(channels)])
      stats.triangles+=geo.index.count/3
      const area=areas(geo)
      surface+=area.surface
      mapped+=area.mapped
    }
    const mesh=new T.Mesh(...unique.get(id))
    mesh.name=asset.name(i)
    mesh.matrixAutoUpdate=false
    mesh.castShadow=mesh.receiveShadow=true
    root.add(mesh)
    parts.push(mesh)
  }
  stats.meshes=unique.size
  stats.texels=Math.round(256*Math.sqrt(mapped/surface))
  check(stats.texels>=190&&stats.texels<=257,'UV density '+key+' '+stats.texels)
  function pose(seconds,moving=false){
    const values=moving?asset.stride_pose(seconds):asset.pose(seconds)
    parts.forEach((mesh,i)=>{
      mesh.matrix.fromArray(values,16*i)
      mesh.matrixWorldNeedsUpdate=true
    })
    root.updateMatrixWorld(true)
  }
  pose(0)
  const box=new T.Box3()
  for(const mesh of parts)if(!mesh.name.startsWith('second-'))box.expandByObject(mesh,true)
  stats.min=box.min.toArray().map(n=>+n.toFixed(3))
  stats.max=box.max.toArray().map(n=>+n.toFixed(3))
  if(source.length){
    check(asset.animated() && parts.length===source.length,'Missing animation')
    Object.assign(stats,contacts(key,root,pose,source))
  }else{
    check(!asset.animated()&&parts.length===2*unique.size,'Missing instances')
    for(const mesh of parts.filter(p=>p.name.startsWith('second-'))){
      const other=root.getObjectByName(mesh.name.slice(7))
      check(other.geometry===mesh.geometry&&mesh.matrix.elements[12]===6,'Mesh not reused')
    }
  }
  return {asset,root,pose,stats}
}

// Compare the exported joint coordinates against the project rig, including
// the two points which can support each boot during a stride.
function contacts(key,root,pose,source){
  const joint=i=>root.getObjectByName('joint'+i).matrix
  let drift=0,slide=0,sole=0,grip=0,previous
  for(let frame=0;frame<=24;frame++){
    pose(frame/25)
    for(const [id,frames] of source.entries()){
      const expected=frames[frame]
      joint(id).elements.forEach((n,j)=>{drift=Math.max(drift,Math.abs(n-expected[j]))})
    }
    const feet=[2,5].flatMap(i=>[-.085,.185].map(z=>v(0,-.075,z).applyMatrix4(joint(i))))
    sole=Math.max(sole,Math.abs(Math.min(...feet.map(p=>p.y))))
    if(previous)feet.forEach((p,i)=>{
      if(Math.abs(p.y)<1e-5&&Math.abs(previous[i].y)<1e-5)
        slide=Math.max(slide,p.distanceTo(previous[i]))
    })
    previous=feet
    if(/^(march|attack)/.test(key)){
      const palm=v(0,-.329,0).applyMatrix4(joint(11))
      grip=Math.max(grip,palm.distanceTo(v().applyMatrix4(joint(12))))
    }
  }
  if(/^(work|mine)/.test(key)){
    // The axe or pick shaft is part of the forearm. Verify its surface
    // passes through the fist and extends out past the knuckles.
    const attr=root.getObjectByName('joint10').geometry.attributes.position
    let gap=Infinity,extent=0
    for(let i=0;i<attr.count;i++){
      const p=v().fromBufferAttribute(attr,i)
      if(Math.hypot(p.x,p.y+.329)<.026){
        gap=Math.min(gap,Math.abs(p.z))
        extent=Math.max(extent,p.z)
      }
    }
    check(gap<.1&&extent>.44,'Shaft missing at grip')
  }
  check(drift<1e-5&&slide<1e-5&&sole<1e-5&&grip<1e-5,'Joint drift '+JSON.stringify({key,drift,slide,sole,grip}))
  let midpoint=0
  for(let i=0;i<24;i++){
    pose((i+.5)/25)
    const heights=[2,5].flatMap(id=>[-.085,.185].map(z=>v(0,-.075,z).applyMatrix4(joint(id)).y))
    midpoint=Math.max(midpoint,Math.abs(Math.min(...heights)))
  }
  check(midpoint<.005,'Boot above or below ground between keys')
  return {drift,slide,sole,grip,midpoint}
}

export async function inspect(sources){
  await init()
  for(const [bytes,pattern] of [[new Uint8Array(8),/./],[new Uint8Array(3*1024*1024+1),/budget/]]){
    let rejected=false
    try{new Asset(bytes)}catch(e){rejected=pattern.test(String(e))}
    check(rejected,'Invalid asset accepted')
  }
  const models={}
  for(const [key,source] of Object.entries(sources)){
    models[key]=await load(key,source)
    console.log(JSON.stringify(models[key].stats))
  }
  const renderer=new T.WebGLRenderer({antialias:true})
  renderer.setSize(1280,800)
  renderer.shadowMap.enabled=true
  document.body.append(renderer.domElement)
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(38,1.6,.1,120)
  scene.background=new T.Color(0xc8d4dc)
  const sun=new T.DirectionalLight(0xffefd3,2.4)
  sun.position.set(-4,7,5)
  sun.castShadow=true
  sun.shadow.mapSize.set(2048,2048)
  scene.add(sun,new T.HemisphereLight(0xfff9ef,0xa3a694,1.7))
  const floor=new T.Mesh(new T.PlaneGeometry(200,200),new T.MeshStandardMaterial({color:0x938870}))
  floor.rotation.x=-Math.PI/2
  floor.receiveShadow=true
  scene.add(floor)
  for(const [key,{root}] of Object.entries(models)){
    if(key.startsWith('house'))root.position.set(-2.2,0,-3.3)
    if(key.startsWith('skiff'))root.position.set(2.85,.27,-1)
    scene.add(root)
  }
  let level=0
  window.draw=(distance,action,seconds)=>{
    if(distance>21)level=1
    else if(distance<18)level=0
    for(const [key,model] of Object.entries(models)){
      const visible=[action,'house','skiff'].some(name=>key===name+level)
      model.root.visible=visible
      if(visible){
        const moving=key===action+level&&(action==='walk'||action==='march')
        if(moving)model.root.position.z=-1.36
        model.pose(moving?seconds:seconds%.96,moving)
      }
    }
    camera.position.set(-.34*distance,1+.32*distance,.88*distance)
    camera.lookAt(0,1,0)
    renderer.render(scene,camera)
    const root=models[action+level].root
    const torso=root.getObjectByName('joint6')
    return {level,z:torso?.matrixWorld.elements[14]}
  }
  const gl=renderer.getContext()
  return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
}
