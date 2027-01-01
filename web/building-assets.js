import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {KTX2Loader} from 'three/addons/loaders/KTX2Loader.js'
import {epochStyle} from './epoch-style.js'
import {stageTriangles} from './wonder-models.js'

// Trial import of external buildings (#366). The GLB files are local and never
// committed: tools/assets/pack-buildings.py compresses them, and
// node tools/assets/install-buildings.mjs copies them to web/modelle.
// The optional Docker preview supplies a versioned subset of these IDs.
const halls=['town','capital','settlement','granary','barracks','temple','hospital','university']
// Epochs I to V, VI to VIII, IX to XI and XII to XV.
export const assetStyles=4
export const styleIds=style=>[
  ...[1,2,3].map(n=>`house-s${style}-v${n}-continental`),
  ...[...halls,'farm','colosseum'].map(type=>`${type}-s${style}-continental`)
]
export const assetIds=Array.from({length:assetStyles},(_,style)=>styleIds(style)).flat()
// Additional exports are optional even for a complete manual installation.
const yards=['archery','stable','siege']
const wonders=['alexandria','babel','ishtar','pharos','zeus']
const fixed=['wall','gate','tower','dock',...wonders]
// These exports have no matching entity in the browser simulation yet.
export const conceptIds=['market','garrison','palisade','palisade-ecke','palisade-tor','palisade-zerstoert',
  'tank-works','fixed-flak','radar-flak','missile-base','robot-lab','robot-works','automated-farm',
  'space-dock','orbital-station','orbital-cannon','orbital-flak']
export const previewIds=[...conceptIds,...assetIds,...Array.from({length:assetStyles},(_,s)=>[
  ...yards.map(type=>type+'-s'+s+'-continental'),
  ...fixed.map(type=>type+'-s'+s),
  ...(s>=2?['airfield-s'+s+'-continental','navalYard-s'+s]:[])
]).flat()]
// Distance from the camera in metres, up to which each level is used.
export const ranges=[18,45,90]

export function assetId({type,id=0,housing,arena:revision},epoch=3,aviation){
  const style=epochStyle(epoch)
  if(style>=assetStyles)return null
  if(fixed.includes(type)||type==='navalYard'&&style>=2)return type+'-s'+style
  if(type==='airfield'&&aviation===4&&style>=2)return type+'-s'+style+'-continental'
  if(housing===2&&yards.includes(type))return type+'-s'+style+'-continental'
  if(type==='house'&&housing===1)return `house-s${style}-v${Math.abs(id)%3+1}-continental`
  if(type==='farm'&&housing===1||type==='colosseum'&&revision===2||housing===2&&halls.includes(type))return `${type}-s${style}-continental`
  return null
}

// Move to a coarser level 8 % beyond the limit, and back at the limit.
export function assetLevel(distance,current=0,lite=false){
  let level=lite?1:0
  while(level<3&&distance>ranges[level]*(level<current?1:1.08))level++
  return level
}

// The packed GLB files name shared textures by URL. Transcode each one once and
// hand the same object to every building.
function sharedTextures(renderer,pool){
  const ktx=new KTX2Loader().setTranscoderPath('/vendor/three/examples/jsm/libs/basis/').detectSupport(renderer)
  return {
    load(url,done,progress,fail){
      const key=new URL(url,location.href).href
      if(!pool.has(key))pool.set(key,ktx.loadAsync(key).then(texture=>{
        texture.anisotropy=4
        return texture
      }))
      pool.get(key).then(done,fail)
    },
    dispose:()=>ktx.dispose()
  }
}

export async function localBuildings(renderer){
  const mode=new URLSearchParams(location.search).get('modelle')
  if(mode==='0')return null
  try{
    const response=await fetch('/model-preview/index.json',{cache:'no-store'})
    if(response.ok){
      const {version,ids}=await response.json()
      if(/^[0-9a-f]{64}$/.test(version)&&Array.isArray(ids)){
        return buildingAssets(renderer,'/model-preview/'+version+'/',new Set(ids))
      }
    }
  }catch(error){console.warn('Building preview unavailable',error)}
  return mode==='1'?buildingAssets(renderer):null
}

export function buildingAssets(renderer,base='/modelle/',available=null){
  const pool=new Map(),library=new Map(),loading=new Map()
  let textures,pending=0
  // Keep the procedural building until all four levels are ready.
  async function load(id){
    // Two epochs on one map share the transcoder.
    if(!pending++)textures=sharedTextures(renderer,pool)
    const loader=new GLTFLoader().setKTX2Loader(textures)
    try{
      const levels=await Promise.all([0,1,2,3].map(async n=>{
        const gltf=await loader.loadAsync(`${base}${id}/${n?'lod'+n:id}.glb`)
        gltf.scene.traverse(mesh=>{
          if(!mesh.isMesh)return
          mesh.castShadow=mesh.receiveShadow=true
          mesh.userData.assetLevel=n
          mesh.visible=n===0
        })
        const height=new T.Box3().setFromObject(gltf.scene).max.y
        gltf.scene.userData.height=height
        if(id.startsWith('colosseum')||wonders.includes(id.split('-')[0])){
          gltf.scene.traverse(mesh=>{if(mesh.isMesh)stageTriangles(mesh.geometry,height)})
        }
        return gltf.scene
      }))
      library.set(id,levels)
    }catch(error){console.warn('Building asset '+id+' unavailable',error)}
    if(!--pending)textures.dispose()
  }
  const dyed=new Map(),views=new WeakMap()
  function dye(material,team){
    if(!/team/.test(material.name))return material
    const key=material.uuid+team
    if(!dyed.has(key)){
      const copy=material.clone()
      copy.color.set(team)
      dyed.set(key,copy)
    }
    return dyed.get(key)
  }
  function create(e,team,epoch,aviation){
    const id=assetId(e,epoch,aviation),levels=library.get(id)
    if(!levels){
      if(id&&(available?available.has(id):assetIds.includes(id))&&!loading.has(id))loading.set(id,load(id))
      return null
    }
    const node=new T.Group(),hall=new T.Group()
    hall.name='building-asset'
    node.userData.external=true
    node.userData.assetId=id
    const height=levels[0].userData.height
    node.userData.barHeight=height+.4
    // The roof has to start below the ground, whatever the procedural depth is.
    node.userData.sinkDepth=height+.2
    for(const level of levels)hall.add(level.clone())
    hall.traverse(mesh=>{if(mesh.isMesh)mesh.material=dye(mesh.material,team)})
    node.add(hall)
    return node
  }
  function detail(node,distance,lite){
    let view=views.get(node)
    if(view===undefined){
      const hall=node.getObjectByName('building-asset'),parts=[]
      hall?.traverse(mesh=>{if(mesh.isMesh)parts.push(mesh)})
      // The arena is three times as wide, so its levels last longer.
      view=hall?{parts,level:0,scale:node.userData.type==='colosseum'?2.2:1}:null
      views.set(node,view)
    }
    if(!view)return false
    const level=assetLevel(distance/view.scale,view.level,lite)
    if(level!==view.level){
      view.level=level
      node.userData.assetLevel=level
      for(const mesh of view.parts)mesh.visible=mesh.userData.assetLevel===level
    }
    return true
  }
  // True once the model has arrived for a node built without it.
  const arrived=(node,e,epoch,aviation)=>!node.userData.external&&library.has(assetId(e,epoch,aviation))
  return {create,detail,arrived}
}
