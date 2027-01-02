import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {textureLoader} from './asset-textures.js'
import {epochStyle} from './epoch-style.js'

// Trial import of external trees, resources, animals, ruins, wrecks and shots
// (#366), only with ?modelle=1. tools/assets/pack-units.py and pack-plants.py
// write the files, install-scenery.mjs copies them to web/modelle/landschaft.
// Every caller keeps its procedural model as the fallback for a missing file.
const numbered=(name,n,from=0)=>Array.from({length:n},(_,i)=>`${name}-${i+from}`)
export const plantIds=[...[0,1,2].flatMap(climate=>numbered('tree-'+climate,7)),...numbered('berries',4),
  'river-reed','river-cattail','river-sedge','river-flowers','river-roots','grass','seed-heads','distant-tree','shrub']
const frames=['wall','tower','house','settlement','babel','barracks','home','hall','field','arena']
// The first scene needs these at once.
export const coreIds=['gold','iron','stone'].flatMap(type=>numbered(type,4))
  .concat('deer','fish','mallard-drake','mallard-hen','red-kite','pebble','support-town','support-house','support-dock','river-bridge','moored-skiff',
    frames.flatMap(name=>[`scaffold-${name}-low`,`scaffold-${name}-high`]))
const shots=['arrow','spear','stone','ball','shell','pulse','missile']
// These load next, in the background.
const soonIds=[...shots.map(name=>'projectile-'+name),'volcano','wreck-ram','wreck-heavy-ram']
const styled=['wall','gate','tower','dock','house','settlement','capital','barracks','archery','stable','siege','town','farm','granary',
  'temple','hospital','university','babel','ishtar','zeus','alexandria','pharos','colosseum']
const sized=['farm','colosseum','temple','hospital','university','granary','settlement','town','capital','barracks','house','archery','stable','siege']
const suffix=style=>style?'-s'+style:''
export const ruinIds=[...styled.flatMap(type=>[0,1,2,3].map(s=>`ruin-${type}${suffix(s)}`)),
  ...sized.flatMap(type=>[0,1,2,3].map(s=>`ruin-${type}${suffix(s)}-continental`)),
  ...[2,3].flatMap(s=>['ruin-navalYard-s'+s,...['','-legacy','-continental'].map(size=>`ruin-airfield-s${s}${size}`)])]
export const wreckIds=[...numbered('wreck-fishing',5),...numbered('wreck-ferry',6),...numbered('wreck-naval',11),...numbered('wreck-hunter',3)]
export const sceneryIds=[...coreIds,...soonIds,...ruinIds,...wreckIds]
const ruinSet=new Set(ruinIds)

export function ruinId(type,{arena,housing,epoch=3,aviation=3}={}){
  let style=Math.min(3,epochStyle(epoch)),size=housing===1||housing===2||arena===2?'-continental':''
  if(type==='navalYard'||type==='airfield')style=Math.max(2,style)
  if(type==='airfield')size=aviation===4?'-continental':aviation>=2?'':'-legacy'
  const id=`ruin-${type}${suffix(style)}${size}`
  return ruinSet.has(id)?id:null
}

const library=new Map(),waiting=new Map(),plants=new Map(),tiers=new WeakMap()
let index=null,fetchAsset=null,leaf=null,bark=null

// Parts of a loaded model, or undefined. Anything known but still missing
// starts to load, and `arrived` runs once it is there.
export function scenery(id,arrived){
  if(library.has(id))return library.get(id)
  if(!index?.has(id))return undefined
  let entry=waiting.get(id)
  if(!entry){
    waiting.set(id,entry=[])
    fetchAsset(id)
  }
  if(arrived)entry.push(arrived)
}
// One geometry per level for each of `krone`, `holz` or `pflanze`.
export const plant=id=>plants.get(id)
// Instance colours can expect surfaces brighter than one. Files store 0 to 1.
export function brightened(id,level,[r,g,b]){
  const source=plants.get(id)?.pflanze[level]
  if(!source)return null
  const geometry=source.clone(),from=source.attributes.color,rgb=[]
  for(let i=0;i<from.count;i++)rgb.push(from.getX(i)*r,from.getY(i)*g,from.getZ(i)*b)
  geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  return geometry
}
export const leafMap=()=>leaf
export const barkMaterial=()=>bark

function settle(id){
  const calls=waiting.get(id)??[]
  waiting.delete(id)
  if(library.has(id))for(const call of calls)call()
}

function readParts(gltf){
  const parts=new Map()
  for(const node of gltf.scene.children){
    const [,level,name]=/^lod(\d)_(.+)$/.exec(node.name)
    if(!parts.has(name))parts.set(name,{name,position:node.position.clone(),levels:[]})
    // A model without team colour has one material, so one mesh per part.
    node.traverse(mesh=>{
      if(!mesh.isMesh)return
      for(const map of ['map','normalMap','roughnessMap'])mesh.material[map].anisotropy=4
      parts.get(name).levels[+level]={geometry:mesh.geometry,material:mesh.material}
    })
  }
  for(const part of parts.values()){
    // Small details can drop out at a distance.
    for(let i=1;i<3;i++)part.levels[i]??=part.levels[i-1]
    for(const level of part.levels)tiers.set(level.geometry,part)
  }
  return parts
}

export async function prepareScenery(renderer,base='/modelle/landschaft/'){
  const textures=textureLoader(renderer)
  try{
    const [list,forest]=await Promise.all(['teile.json','pflanzen.json'].map(async name=>{
      const r=await fetch(base+name)
      if(!r.ok)throw Error(r.status)
      return r.json()
    }))
    const loader=new GLTFLoader().setKTX2Loader(textures.loader)
    const load=async id=>{
      try{library.set(id,readParts(await loader.loadAsync(`${base}${id}.glb`)))}
      catch(error){console.warn('Scenery asset '+id+' unavailable',error)}
      settle(id)
    }
    async function loadPlants(){
      const [gltf,...maps]=await Promise.all([loader.loadAsync(base+'pflanzen.glb'),
        ...['laub','rinde-farbe','rinde-normal'].map(name=>textures.loader.loadAsync(`${base}${name}.ktx2`))])
      for(const map of maps)map.anisotropy=4
      leaf=maps[0]
      for(const map of maps.slice(1))map.wrapS=map.wrapT=T.RepeatWrapping
      bark=new T.MeshStandardMaterial({map:maps[1],normalMap:maps[2],roughness:.92,vertexColors:true})
      for(const mesh of gltf.scene.children){
        const [,id,level,part]=/^(.+)\/?lod(\d)_(.+)$/.exec(mesh.name)
        if(!(id in forest))throw Error('Unknown plant '+mesh.name)
        if(!plants.has(id))plants.set(id,{})
        const levels=plants.get(id)[part]??=[]
        levels[+level]=mesh.geometry
      }
    }
    index=new Set(Object.keys(list))
    fetchAsset=id=>{
      const open=textureLoader(renderer)
      const own=new GLTFLoader().setKTX2Loader(open.loader)
      own.loadAsync(`${base}${id}.glb`).then(gltf=>library.set(id,readParts(gltf)),
        error=>console.warn('Scenery asset '+id+' unavailable',error)).then(()=>{open.release();settle(id)})
    }
    await Promise.all([loadPlants(),...coreIds.filter(id=>index.has(id)).map(load)])
    for(const id of soonIds)scenery(id)
  }catch(error){
    plants.clear()
    console.warn('Scenery assets unavailable',error.message)
  }finally{textures.release()}
}

export function sceneryMesh(part,level=0){
  const mesh=new T.Mesh(part.levels[level].geometry,part.levels[level].material)
  mesh.castShadow=mesh.receiveShadow=true
  return mesh
}

// Distance limits in metres for a model of the given radius.
export const reach=radius=>{
  const near=T.MathUtils.clamp(radius*9,20,60)
  return [near,near*2.8]
}
// Fixed scenery picks its level in the renderer.
export function sceneryNode(parts){
  const group=new T.Group()
  for(const part of parts.values()){
    const lod=new T.LOD(),sphere=(part.levels[0].geometry.computeBoundingSphere(),part.levels[0].geometry.boundingSphere)
    const limits=[0,...reach(sphere.radius)]
    part.levels.forEach((_,i)=>lod.addLevel(sceneryMesh(part,i),limits[i],.06))
    lod.position.copy(part.position)
    group.add(lod)
  }
  return group
}
// Jointed models keep their nodes and only exchange the surfaces.
export function sceneryDetail(node,distance,lite=false){
  node.traverse(mesh=>{
    const part=mesh.isMesh&&tiers.get(mesh.geometry)
    if(!part)return
    const now=part.levels.findIndex(level=>level.geometry===mesh.geometry)
    const level=part.levels[pickLevel(distance,now,lite?[0,20]:[16,48])]
    if(mesh.geometry===level.geometry)return
    mesh.geometry=level.geometry
    mesh.material=mesh.userData.coat?.(level.material)??level.material
  })
}
// Move to a finer level at the limit and to a coarser one 8 % beyond it.
export function pickLevel(distance,now,limits){
  let level=0
  while(level<limits.length&&distance>=limits[level]*(level<now?1:1.08))level++
  return level
}
