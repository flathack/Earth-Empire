import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {KTX2Loader} from 'three/addons/loaders/KTX2Loader.js'
import {epochStyle} from './epoch-style.js'
import {stageTriangles} from './wonder-models.js'

// Trial import of external buildings (#366). The GLB files are local and never
// committed: tools/assets/pack-buildings.py compresses them, and
// node tools/assets/install-buildings.mjs copies them to web/modelle.
// Without ?modelle=1, or for a missing file, the procedural model stays in use.
const halls=['town','capital','settlement','granary','barracks','temple','hospital','university']
const houses=[1,2,3].map(n=>`house-s0-v${n}-continental`)
const field='farm-s0-continental',arena='colosseum-s0-continental'
export const assetIds=[...houses,...halls.map(type=>type+'-s0-continental'),field,arena]
// Distance from the camera in metres, up to which each level is used.
export const ranges=[18,45,90]

export function assetId({type,id=0,housing,arena:revision},epoch=3){
  if(epochStyle(epoch)!==0)return null
  if(type==='house'&&housing===1)return houses[Math.abs(id)%3]
  if(type==='farm'&&housing===1)return field
  if(type==='colosseum'&&revision===2)return arena
  return housing===2&&halls.includes(type)?type+'-s0-continental':null
}

// Move to a coarser level 8 % beyond the limit, and back at the limit.
export function assetLevel(distance,current=0,lite=false){
  let level=lite?1:0
  while(level<3&&distance>ranges[level]*(level<current?1:1.08))level++
  return level
}

// The packed GLB files name shared textures by URL. Transcode each one once and
// hand the same object to every building.
function sharedTextures(renderer){
  const ktx=new KTX2Loader().setTranscoderPath('/vendor/three/examples/jsm/libs/basis/').detectSupport(renderer)
  const pool=new Map()
  return {
    pool,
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

export async function buildingAssets(renderer,base='/modelle/'){
  const textures=sharedTextures(renderer),loader=new GLTFLoader().setKTX2Loader(textures),library=new Map()
  await Promise.all(assetIds.map(async id=>{
    try{
      const levels=await Promise.all([0,1,2,3].map(async n=>{
        const gltf=await loader.loadAsync(`${base}${id}/${n?'lod'+n:id}.glb`)
        gltf.scene.traverse(mesh=>{
          if(!mesh.isMesh)return
          mesh.castShadow=mesh.receiveShadow=true
          mesh.userData.assetLevel=n
          mesh.visible=n===0
        })
        if(id===arena){
          const height=new T.Box3().setFromObject(gltf.scene).max.y
          gltf.scene.userData.height=height
          gltf.scene.traverse(mesh=>{if(mesh.isMesh)stageTriangles(mesh.geometry,height)})
        }
        return gltf.scene
      }))
      library.set(id,levels)
    }catch(error){console.warn('Building asset '+id+' unavailable',error)}
  }))
  textures.dispose()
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
  function create(e,team,epoch){
    const levels=library.get(assetId(e,epoch))
    if(!levels)return null
    const node=new T.Group(),hall=new T.Group()
    hall.name='building-asset'
    node.userData.external=true
    if(levels[0].userData.height)node.userData.barHeight=levels[0].userData.height+.4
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
  return {create,detail,loaded:[...library.keys()],textures:textures.pool}
}
