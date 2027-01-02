import {wearShader} from './settlement-wear.js'
import {valleyCover} from './valley-cover.js'
import {ambientLife} from './flocks.js'
import {shoreLife} from './shore-life.js'
import {shoreDistance,shoreKind,weedKind} from './globe-sea.js'
import {dressLandmarks,landmarks,MESA,refine,VOLCANO} from './landmarks.js'
import {tint} from './planet-biome.js'
import {foliage} from './crown.js'
import {gridHeight} from './mount-ground.js'
import {terrainHeight,worldSize,isGenerated,terrainSegments} from './terrain-rules.js'
import {kernel} from './kernel.js'
import {skiff} from './skiff.js'
import {seasonUniforms} from './sky-state.js'
import {river,waterVisibility} from './river.js'
import {prepareGround} from './ground.js'
import {riparian} from './riparian.js'
import {barkMaterial,brightened,plant,scenery,sceneryNode} from './scenery.js'
import {importedFoliage} from './crown.js'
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

// These gentle folds stay below a 3% grade on the playable 100 m square.
// Sampling is independent of the number and order of game objects. Heights
// can be reconstructed by picking, pose updates and camera positioning.
export function plainsHeight(x,z,seed){
  const u=x+(seed&65535)*.7081,v=z+(seed>>>16)*.8397
  const waves=.33*sin(.049*u+.011*v)*cos(.043*v)+.19*sin(.047*v-.021*u)
    +.055*cos(.081*u+.068*v)
  const margin=max(abs(x),abs(z))-50
  if(margin<=0)return waves
  return waves+smooth(0,39,margin)*(1.3+noise(u*.039,v*.039)*5.2)
    +smooth(24,128,margin)*noise(u*.017,v*.017)*13
}

function plains(seed){
  const dx=hash(seed,23)*193,dz=hash(seed,53)*179
  const field=(x,z)=>noise(x+dx,z+dz)
  const turn=hash(seed,88)*PI,c=cos(turn),s=sin(turn)
  // Meandering old trails pass through the settlement belt. Deliberately
  // don't depend on seat locations, even when terrain starts revealed.
  function track(x,z){
    const u=x*c-z*s,v=x*s+z*c
    const radius=Math.hypot(u,v)
    const outer=31.5+5*(field(x*.055,z*.055)-.5)+1.2*sin(v*.19)
    const circuit=1.02-abs(radius-outer)
    const branch=.77-abs(v-3.1*sin(u*.125)-4*(field(x*.05,z*.05)-.5))
    const wear=field(x*.19,z*.19)-.5
    return max(circuit,branch)+wear*.73+(field(x*.94,z*.94)-.5)*.8
  }
  return {elevation:(x,z)=>plainsHeight(x,z,seed),road:track,shore:()=>5,noise:field,dry:true}
}

function generatedLandscape(settings){
  const width=worldSize(settings)
  // Continue the terrain behind the playable edge so an oblique camera
  // never looks through a cut in the ground. Picking still stops at width.
  const elevation=(x,z)=>{
    const y=terrainHeight(settings,x,z)
    const margin=max(abs(x),abs(z))-width/2
    if(margin<=0)return y
    const outer=dry?3+12*field(x*.041,z*.041):-4
    return mix(y,outer,smooth(0,24,margin))
  }
  const climate=kernel.terrain_climate()
  const dry=settings.terrainKind===2||settings.terrainKind===3
  const dx=hash(settings.seed,23)*193,dz=hash(settings.seed,53)*179
  const field=(x,z)=>noise(x+dx,z+dz)
  const vivid=settings.terrainVersion>=7
  const region=settings.terrainVersion>=6?new THREE.Vector2(width*.33,dx):null
  return {elevation,width,climate,dry,region,vivid,features:vivid?landmarks(settings):[],noise:field,
    shore:(x,z,y=elevation(x,z))=>dry?5:y,
    road:(x,z)=>region?-1:climate===2?1.1:(field(x*.12,z*.12)-.78)*3}
}

function surface(scene,ground,terrain,lite,volcanic) {
  const {elevation,shore,road,noise,dry}=terrain
  const {width,climate}=terrain
  const n=width?terrainSegments(width)+32:288
  const geo=new THREE.PlaneGeometry(1,1,n,n).rotateX(-PI/2)
  const position=geo.attributes.position, colors=[],zones=[]
  const axis=i=>{
    if(!width)return Math.sign(i)*(abs(i)*.45+max(0,abs(i)-122)**2*.36)
    const outside=abs(i)-(n-32)/2
    return outside<=0?i*width/(n-32):Math.sign(i)*(width/2+outside**2*max(1,width/128))
  }
  const grass=new THREE.Color(dry?0x918949:0x788047), straw=new THREE.Color(dry?0xc2a75a:0xb09d65)
  const shade=new THREE.Color(0x445431), path=new THREE.Color(0xb7976c)
  const bank=new THREE.Color(0x7c745a), wet=new THREE.Color(0x433e31)
  if(terrain.planet){
    grass.setHex(0x687736);straw.setHex(0xba9e55);shade.setHex(0x344526)
  }
  if(climate===1){
    grass.setHex(0xb7c7c9);straw.setHex(0xe4e6df);shade.setHex(0x899799)
  }else if(climate===2){
    grass.setHex(0xb59664);straw.setHex(0xe4bc78);shade.setHex(0x967446)
  }else if(climate===3){
    grass.setHex(0x5f7f34);straw.setHex(0x84993f);shade.setHex(0x2f4a22)
  }
  const edge=width?width/2-2:48
  const c=new THREE.Color()
  function paint(x,z,y,colors,zones){
    const s=shore(x,z,y), pathMask=road(x,z)
    const moisture=noise(x*.085,z*.085)*.6+noise(x*.26,z*.26)*.4
    c.copy(grass).lerp(straw,smooth(.43,.88,moisture))
      .lerp(shade,1-smooth(.16,.54,moisture))
      .lerp(path,.85*smooth(-.8,.85,pathMask))
      .lerp(bank,1-smooth(.28,1.9,s+noise(x,z)*.52))
      .lerp(wet,1-smooth(-.26,.42,s))
      .multiplyScalar((.76+.45*noise(x*1.32,z*1.32))*(1-.46*smooth(edge,width?width/2:64,max(abs(x),abs(z)))))
    if(terrain.planet&&Math.max(abs(x),abs(z))>18){
      const blend=smooth(18,30,max(abs(x),abs(z)))
      const [r,g,b]=tint(x,z,s,terrain.seed)
      colors.push(mix(c.r,r,blend),mix(c.g,g,blend),mix(c.b,b,blend))
    }else colors.push(c.r,c.g,c.b)
    zones.push(pathMask,s)
  }
  for(let i=0;i<position.count;i++) {
    const x=axis(i%(n+1)-n/2), z=axis(floor(i/(n+1))-n/2),y=elevation(x,z)
    position.setXYZ(i,x,y,z)
    paint(x,z,y,colors,zones)
  }
  geo.setAttribute('terrainZone',new THREE.Float32BufferAttribute(zones,2))
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  geo.computeVertexNormals()

  const bed=new THREE.BufferGeometry()
  const coarse=gridHeight(position,n)
  let groundAt=coarse
  if(terrain.features?.length){
    // The water keeps the complete coarse grid.
    bed.setIndex(geo.index)
    for(const name of ['position','normal','color','terrainZone'])bed.setAttribute(name,geo.attributes[name])
    bed.parameters=geo.parameters
    const fine=refine(bed,n,width/(n-32),terrain.features,lite,elevation,paint)
    for(const {geometry,feature} of fine.patches){
      const mesh=new THREE.Mesh(geometry,feature.shape===VOLCANO?volcanic(feature):ground)
      mesh.name='landmark'
      mesh.receiveShadow=true
      mesh.castShadow=feature.shape===MESA
      scene.add(mesh)
    }
    if(fine.groundAt)groundAt=(x,z)=>fine.groundAt(x,z)??coarse(x,z)
  }
  const land=new THREE.Mesh(terrain.features?.length?bed:geo,ground)
  land.receiveShadow=true
  scene.add(land)
  return {groundAt,bed:geo,mesh:land,
    waterVisible:width&&!dry&&!lite?waterVisibility(position,n,width):null}
}

// Fetch the shared scans before joining the match. Build geometry only
// after the server has supplied the authoritative map type and seed.
export async function prepareLandscape(lite=false){
  const grain=grainMap()
  const material=await prepareGround(grain,lite)
  const floodplain={elevation,shore,road,noise,dry:false}
  return (scene,settings={})=>{
    const terrain=isGenerated(settings)?generatedLandscape(settings):settings.mapType==='plains'?plains(settings.seed):floodplain
    const clock={value:0}
    const ground=material(terrain.dry,terrain.climate,terrain.region,terrain.vivid?{clock}:null)
    // A volcano needs its own uniforms. Settlement wear stays clear of it.
    const volcanic=f=>material(terrain.dry,terrain.climate,terrain.region,{clock,wear:ground.userData.wear,volcano:new THREE.Vector3(f.x,f.z,f.radius)})
    const update=buildLandscape(scene,lite,grain,ground,terrain,terrain.dry||terrain.width?settings.seed:18027,clock,volcanic)
    update.wear=ground.userData.wear
    return update
  }
}

// Use the normal scanned materials and wind animation for a local
// spherical chart, independent of the currently loaded rectangular map.
export async function prepareDistrictLand(){
  const grain=grainMap(),material=await prepareGround(grain,false)
  return (scene,width,seed,elevation)=>{
    const road=(x,z)=>{
      const edge=Math.abs(Math.abs(x)-6.5)
      const entrances=Math.max(edge-1.6,Math.abs(z+4)-3)
      const lane=Math.max(Math.abs(z+6.6)-1.2,Math.abs(x)-13)
      const turn=Math.max(Math.abs(Math.hypot(x-6.5,z)-6.9)-.77,6.2-x)
      return -Math.min(entrances,lane,turn)+.48*(noise(x*.42,z*.42)-.5)
    }
    return buildLandscape(scene,false,grain,material(false,0),{
      elevation,width,climate:0,dry:true,noise,shore:elevation.shore,road,grassRadius:32,planet:true,seed
    },seed)
  }
}

export async function landscape(scene,lite=false) {
  return (await prepareLandscape(lite))(scene)
}

function pebbles(grain){
  // Pebbles use one weathered base mesh with per-instance transforms.
  const pebble=scenery('pebble')?.values().next().value.levels[1]
  let rockGeo=new THREE.IcosahedronGeometry(1,1)
  const p=rockGeo.attributes.position
  for(let i=0;i<p.count;i++) {
    const v=new THREE.Vector3().fromBufferAttribute(p,i)
    v.multiplyScalar(.77+.39*noise(v.x*2+v.y,v.z*3))
    p.setXYZ(i,v.x,v.y,v.z)
  }
  rockGeo.computeVertexNormals()
  let rockMat=new THREE.MeshStandardMaterial({roughness:.89})
  rockMat.onBeforeCompile=shader=>{
    shader.uniforms.grain={value:grain}
    shader.vertexShader='varying vec3 stone;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n stone = position;')
    shader.fragmentShader='varying vec3 stone; uniform sampler2D grain;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 speckle=texture2D(grain,stone.xz*.54+stone.y*.32).rgb;
      diffuseColor.rgb*=max(.22,1.+dot(speckle-.5,vec3(.72,.63,.54)))*smoothstep(-.8,.65,stone.y);
    `)
  }
  if(pebble){
    // Round the facets. The instance tints expect a stone of mean grey 1.
    const shape=pebble.geometry.clone()
    for(const name of Object.keys(shape.attributes))if(name!=='position'&&name!=='uv')shape.deleteAttribute(name)
    rockGeo=rounded(shape)
    rockMat=pebble.material.clone()
    rockMat.normalMap=null
    rockMat.color.setRGB(2.4,2.6,3.1)
  }
  return {rockGeo,rockMat}
}
function tufts(range){
  // Tufts with shaded roots, tapered tips and irregular lean.
  const blades=[],tints=[]
  for(let j=0;j<12;j++) {
    const a=range(0,PI*2), x=range(-.16,.16),z=range(-.16,.16),h=range(.43,1)
    const dx=cos(a)*.024,dz=sin(a)*.024
    blades.push(x-dx,0,z-dz,x+dx,0,z+dz,x+dz*9,h,z-dx*9)
    tints.push(.34,.34,.24,.46,.5,.31,1.45,1.35,.97)
  }
  let tuft=new THREE.BufferGeometry()
  tuft.setAttribute('position',new THREE.Float32BufferAttribute(blades,3))
  tuft.setAttribute('color',new THREE.Float32BufferAttribute(tints,3))
  tuft.computeVertexNormals()
  tuft=brightened('grass',2,[1.6,1.6,1.6])??tuft
  return tuft
}
// On a globe the roots stand in metres around the planet's centre.
function stalkPaint(clock,wear,globe=false){
  const stalks=new THREE.MeshLambertMaterial({side:THREE.DoubleSide,vertexColors:true})
  stalks.name='wind-grass'
  stalks.onBeforeCompile=shader=>{
    shader.uniforms.elapsed=clock
    shader.uniforms.groundSeason=seasonUniforms.groundSeason
    if(wear){
      Object.assign(shader.uniforms,wear.uniforms)
      shader.vertexShader=wearShader+shader.vertexShader
    }
    shader.vertexShader='uniform float elapsed; uniform vec4 groundSeason;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      vec3 transformed = vec3(position)*(1.-.8*groundSeason.x);
      ${globe?'vec3 foot=instanceMatrix[3].xyz; vec2 root=foot.xy+foot.z*.7;':'vec2 root=instanceMatrix[3].xz;'}
      ${wear?`
        vec3 pressed=settlementMask(${globe?'foot':'vec3(root.x,0.,root.y)'});
        transformed*=1.-smoothstep(.2,.72,max(pressed.r,pressed.g));
      `:''}
      float wind=sin(elapsed*1.7+root.x*.7+root.y*.3)+.36*cos(root.x*3.+elapsed*3.1);
      transformed.x+=.105*wind*position.y*position.y;
    `)
  }
  if(globe)stalks.customProgramCacheKey=()=>'globe-grass'
  return stalks
}
// Plants and stones for the ground cover of a globe.
export function globeKit(clock,wear){
  const grain=grainMap()
  let seed=18027
  const range=(a,b)=>mix(a,b,(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  return {grain,...pebbles(grain),tuft:tufts(range),stalks:stalkPaint(clock,wear,true),flowers:meadowFlowers()}
}

function buildLandscape(scene,lite,grain,ground,terrain,seed,clock={value:0},volcanic){
  const {elevation,shore,road,noise,dry}=terrain
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const range=(a,b)=>mix(a,b,random())
  const {groundAt,waterVisible,bed,mesh}=surface(scene,ground,terrain,lite,volcanic)
  const {width,climate}=terrain
  const reeds=dry||width?null:riparian(scene,{shore,elevation,noise,lite})
  const sway=dry||width?null:skiff(scene)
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
  const planks=!dry&&!width&&scenery('river-bridge')
  if(planks){
    const deck=sceneryNode(planks)
    deck.name='river-bridge'
    scene.add(deck)
  }else if(!dry&&!width)bridge(grain,batch,range)
  const {rockGeo,rockMat}=pebbles(grain)
  const rock=batch(rockGeo,rockMat)
  if(width){
    const half=width/2
    for(let i=0;i<(lite?3500:10500);i++){
      const x=range(-half,half),z=range(-half,half),y=elevation(x,z)
      if((terrain.planet&&max(abs(x),abs(z))>23)||y<-.45||((dry||y>1.3)&&noise(x*.22,z*.22)<.67))continue
      const r=.035+random()**3*(dry||y>1.3?.14:.43)
      rock(x,y-r*.26,z,r,r*range(.44,.9),r*range(.62,1.3),
        new THREE.Color(0x898273).multiplyScalar(range(.52,1.19)),range(-.28,.28),random()*PI)
    }
  }else if(dry){
    // Concentrate the grit in washes and at the edges of the packed tracks.
    for(let i=0;i<(lite?1100:3500);i++){
      const x=range(-52,52),z=range(-52,52)
      if(abs(road(x,z))>.43&&noise(x*.22,z*.22)<.78)continue
      const radius=.035+random()**3*.14
      rock(x,elevation(x,z)-.018,z,radius,range(.4,.8)*radius,radius*range(.55,1.3),
        new THREE.Color(0x968673).multiplyScalar(range(.57,1.15)),range(-.16,.16),random()*PI)
    }
  }else for(let i=0;i<1150;i++) {
    const x=range(-68,68), z=(random()<.5?1:-1)*range(3.2,5.55)
    if(abs(x)<5.2) continue
    const radius=.035+random()**3*.47
    rock(x,elevation(x,z)-.02,z,radius,range(.45,.88)*radius,radius*range(.6,1.4),
      new THREE.Color(0x887f6e).multiplyScalar(range(.52,1.25)),range(-.28,.28),random()*PI)
  }

  const tuft=tufts(range),stalks=stalkPaint(clock,ground.userData.wear)
  // Backlit grass transmits some light through the blade.
  if(terrain.planet){
    stalks.emissive.setHex(0x444721)
    stalks.onBeforeCompile=windWithTranslucence(stalks.onBeforeCompile)
    stalks.customProgramCacheKey=()=>'planet-grass'
  }
  const grass=batch(tuft,stalks,false)
  const fieldGrass=dry?batch(brightened('seed-heads',2,[1.6,1.6,1.6])??seedHeads(),stalks,false):null
  const flowers=terrain.planet?batch(meadowFlowers(),stalks,false):null
  const count=lite?4800:terrain.planet?32000:18000
  for(let i=0;i<count;i++) {
    const radius=terrain.grassRadius??(width?width/2:54)
    const x=range(-radius,radius),z=range(-radius,radius)
    if(terrain.planet&&random()<smooth(20,32,max(abs(x),abs(z))))continue
    if(climate===2||shore(x,z)<1.12||road(x,z)>-.2||noise(x*.42,z*.42)<.37)continue
    const h=terrain.planet?range(.055,.21):range(.07,.24)
    const color=new THREE.Color(climate===1?0x9ea398:terrain.planet?0x819048:dry?0x9a904d:0x788047).multiplyScalar(range(.62,1.14))
    if(dry&&h>.16&&noise(x*.15,z*.15)>.56){
      fieldGrass(x,elevation(x,z)-.014,z,1,h*1.95,1,
        new THREE.Color(0xc8ad6b).multiplyScalar(range(.7,1.1)),0,PI*random())
    }
    if(flowers&&h>.12&&noise(x*.51,z*.51)>.71&&road(x,z)<-.6){
      const tone=noise(x*.21,z*.21)>.52?0xffba39:0xfff1d2
      flowers(x,groundAt(x,z)-.02,z,1,h*2,1,tone,0,x*47)
    }
    grass(x,elevation(x,z)-.028,z,range(.64,1.23),h,1,color,0,PI*random())
  }

  if(width){
    for(const flush of batches)flush()
    const reflect=dry?null:river(scene,grain,clock,lite,bed,waterVisible,terrain.vivid?climate:0,terrain.vivid?(x,z)=>weedKind([x,0,z],1,seed):null)
    if(terrain.features?.length)dressLandmarks(scene,terrain.features,{climate,height:elevation,grain,clock,lite})
    const cover=terrain.region?valleyCover(scene,terrain,groundAt,seed,{tuft,stalks,rockGeo,rockMat,flowers:terrain.vivid?meadowFlowers():null}):null
    const life=terrain.vivid?ambientLife(scene,{climate,seed,height:elevation,width,clock,dry,lite}):null
    const coast=terrain.vivid&&!dry&&!lite?flatCoast(scene,{elevation,width,climate,seed,clock,kit:{tuft,stalks,rockGeo,rockMat}}):null
    return Object.assign((seconds,renderer,camera,center)=>{
      if(center)cover?.(center)
      clock.value=seconds
      if(center)life?.(center)
      if(center)coast?.update(center.x,center.z)
      if(renderer)reflect?.(renderer,camera)
    },{climate:terrain.vivid?climate:undefined,replant:()=>cover?.replant(),woods(list){cover?.woods(list)},groundAt,terrain:mesh,tuft,stalks,rockGeo,rockMat,grain})
  }
  // Wooded foothills beyond the playable area.
  const woods=plant('distant-tree')
  const trunk=woods?batch(woods.holz[2],barkMaterial()):batch(new THREE.CylinderGeometry(.33,1,1,7))
  const crown=woods?batch(woods.krone[2],importedFoliage(woods.krone,'crown').material):batch(...foliage())
  for(let i=0;i<2150;i++) {
    const x=range(-89,89),z=range(-89,89)
    if(max(abs(x),abs(z))<54||(!dry&&abs(z)<6)||noise(x*.071,z*.071)<.27) continue
    const y=elevation(x,z)-.45,h=range(4.5,12),r=h*range(.14,.28)
    if(woods){
      // The model is 6.5 m tall and 5 m wide.
      const wide=r*.52,turn=range(0,2*PI),shade=range(.5,.85)
      trunk(x,y,z,wide,h/6.5,wide,0xffffff,0,turn)
      crown(x,y,z,wide,h/6.5,wide,new THREE.Color(shade*range(.9,1.05),shade,shade*.9),0,turn)
      continue
    }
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
  if(dry)return Object.assign(seconds=>{clock.value=seconds},{groundAt})
  const reflect=river(scene,grain,clock,lite)
  return (seconds,renderer,camera)=>{
    clock.value=seconds
    reeds(seconds)
    sway(seconds)
    if(renderer)reflect(renderer,camera)
  }
}

// The same plants and animals of the shore as on a globe.
function flatCoast(scene,{elevation,width,climate,seed,clock,kit}){
  const frame=new THREE.Matrix4(),half=width/2-1
  return shoreLife(scene,{climate:()=>climate,seed,clock,kit,spots:false,
    place:(x,z)=>frame.makeTranslation(x,max(0,elevation(x,z)),z),
    read(x,z){
      if(max(abs(x),abs(z))>half)return null
      const height=elevation(x,z)
      if(height>3)return null
      const slope=Math.hypot(elevation(x+1,z)-elevation(x-1,z),elevation(x,z+1)-elevation(x,z-1))/2
      return [height,shoreDistance(height,slope),shoreKind([x,0,z],1,seed),weedKind([x,0,z],1,seed)]
    }})
}

function bridge(grain,batch,range){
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
}

function windWithTranslucence(wind){
  return shader=>{
    wind(shader)
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n totalEmissiveRadiance *= vColor.rgb;')
  }
}

// Three small flower clusters in a tuft. Wind bends the heads with their stems.
function meadowFlowers(){
  const xyz=[],rgb=[]
  for(let i=0;i<3;i++){
    const x=.09*cos(i*2.4),z=.09*sin(i*2.4),y=.74+.13*i
    xyz.push(x-.006,0,z,x+.006,0,z,x+.026,y,z)
    rgb.push(.09,.26,.04,.09,.26,.04,.26,.48,.12)
    for(let j=0;j<7;j++){
      const a=j*2*PI/7,b=(j+1)*2*PI/7
      xyz.push(x+.026,y,z,x+.026+.029*cos(a),y-.044,z+.029*sin(a),
        x+.026+.029*cos(b),y-.044,z+.029*sin(b))
      rgb.push(1.6,1.3,.77,1.14,1.12,1,1.14,1.12,1)
    }
  }
  const g=new THREE.BufferGeometry()
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3))
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3))
  g.computeVertexNormals()
  return g
}

// Seed-bearing stalks in small bunches, with dangling awns and curved
// blades. Coordinates share the grass shader's 0..1 wind weighting.
function seedHeads(){
  const xyz=[],rgb=[],indices=[]
  function stem(x,z,a,h,r,rows){
    const c=cos(a),s=sin(a)
    for(const [t,w,bend,shade] of rows){
      const offset=xyz.length/3
      for(const side of [-1,1]){
        xyz.push(x+c*r*bend-s*w*side,h*t,z+s*r*bend+c*w*side)
        rgb.push(shade,shade,shade*.82)
      }
      if(t>0&&offset>=2)indices.push(offset-2,offset-1,offset,offset-1,offset+1,offset)
    }
  }
  for(let j=0;j<4;j++){
    const a=2.4*j,x=sin(a)*.075,z=cos(a)*.075,h=.72+.27*hash(j,8)
    stem(x,z,a,h,.09,[[0,.006,0,.37],[.52,.005,.32,.82],[.8,.004,.71,1],
      [.86,.013,.78,1.19],[.94,.009,.87,1.37],[1,.001,1,1.56]])
    stem(x,z,a+PI*.91,h,.16,[[0,.007,0,.28],[.28,.013,.23,.58],[.45,.009,.65,.82],[.41,.001,1,1]])
  }
  const geo=new THREE.BufferGeometry()
  geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3))
  geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

// Synchronous studio source for the asset catalogue. Reuse the production
// batches, including their random stream, without loading the ground scans.
export function landscapeProps(dry=false){
  const scene=new THREE.Group(),seed=18027
  const terrain=dry?plains(seed):{elevation,shore,road,noise,dry}
  buildLandscape(scene,false,grainMap(),new THREE.MeshBasicMaterial(),terrain,seed)
  return scene.children.filter(mesh=>mesh.isInstancedMesh)
}

// Shared normals across texture seams, by position.
function rounded(geometry){
  geometry.computeVertexNormals()
  const {position:p,normal:n}=geometry.attributes,sums=new Map()
  const key=i=>[p.getX(i),p.getY(i),p.getZ(i)].map(v=>v.toFixed(3)).join()
  for(let i=0;i<p.count;i++){
    const k=key(i)
    if(!sums.has(k))sums.set(k,new THREE.Vector3())
    sums.get(k).add(new THREE.Vector3().fromBufferAttribute(n,i))
  }
  for(let i=0;i<p.count;i++)n.setXYZ(i,...sums.get(key(i)).clone().normalize().toArray())
  return geometry
}
