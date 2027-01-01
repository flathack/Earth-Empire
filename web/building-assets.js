import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {epochStyle} from './epoch-style.js'

// Trial import of external buildings (#366). The GLB files are local and never
// committed: node tools/assets/install-buildings.mjs copies them to web/modelle.
// Without ?modelle=1, or for a missing file, the procedural model stays in use.
const halls=['settlement','granary','barracks','temple','hospital','university']
const houses=[1,2,3].map(n=>`house-s0-v${n}-continental`)
export const assetIds=[...houses,...halls.map(type=>type+'-s0-continental')]
// Distance from the camera in metres, up to which each level is used.
export const ranges=[18,45,90]

export function assetId({type,id=0,housing},epoch=3){
  if(epochStyle(epoch)!==0)return null
  if(type==='house'&&housing===1)return houses[Math.abs(id)%3]
  return housing===2&&halls.includes(type)?type+'-s0-continental':null
}

// Move to a coarser level 8 % beyond the limit, and back at the limit.
export function assetLevel(distance,current=0,lite=false){
  let level=lite?1:0
  while(level<3&&distance>ranges[level]*(level<current?1:1.08))level++
  return level
}

async function digest(bytes){
  let h=2166136261
  for(let i=0;i<bytes.length;i++)h=Math.imul(h^bytes[i],16777619)
  return bytes.length+':'+(h>>>0)
}

// Buildings share tiling materials. Upload identical embedded images once.
// LOD0 packs one occlusion map per building (red, second UV set) with the
// roughness and metalness of a shared material (green and blue). Blender
// therefore writes an image per pair, although either half alone repeats.
async function shareTextures(gltf,pool,id,level){
  const {parser}=gltf,{json}=parser
  const keys=new Map()
  async function shared(texture,slot,name){
    if(level===0&&texture.channel!==(slot==='aoMap'?0:1)&&slot!=='map'&&slot!=='normalMap'){
      const key=slot==='aoMap'?id+':ao':name+':surface'
      if(!pool.has(key))pool.set(key,texture)
      return pool.get(key)
    }
    const at=parser.associations.get(texture)?.textures
    if(at===undefined)return texture
    const source=json.textures[at].source
    if(!keys.has(source))keys.set(source,digest(new Uint8Array(await parser.getDependency('bufferView',json.images[source].bufferView))))
    const key=await keys.get(source)+':'+texture.colorSpace+':'+texture.channel
    if(!pool.has(key))pool.set(key,texture)
    else if(pool.get(key)!==texture)texture.source.data?.close?.()
    return pool.get(key)
  }
  const materials=new Set()
  gltf.scene.traverse(mesh=>{if(mesh.isMesh)materials.add(mesh.material)})
  for(const material of materials){
    for(const slot of ['map','normalMap','roughnessMap','metalnessMap','aoMap']){
      if(!material[slot])continue
      material[slot]=await shared(material[slot],slot,material.name)
      material[slot].anisotropy=4
    }
  }
}

export async function buildingAssets(base='/modelle/'){
  const loader=new GLTFLoader(),pool=new Map(),library=new Map()
  await Promise.all(assetIds.map(async id=>{
    try{
      const levels=await Promise.all([0,1,2,3].map(async n=>{
        const gltf=await loader.loadAsync(`${base}${id}/${n?'lod'+n:id}.glb`)
        await shareTextures(gltf,pool,id,n)
        gltf.scene.traverse(mesh=>{
          if(!mesh.isMesh)return
          mesh.castShadow=mesh.receiveShadow=true
          mesh.userData.assetLevel=n
          mesh.visible=n===0
        })
        return gltf.scene
      }))
      library.set(id,levels)
    }catch(error){console.warn('Building asset '+id+' unavailable',error)}
  }))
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
      view=hall?{parts,level:0}:null
      views.set(node,view)
    }
    if(!view)return false
    const level=assetLevel(distance,view.level,lite)
    if(level!==view.level){
      view.level=level
      node.userData.assetLevel=level
      for(const mesh of view.parts)mesh.visible=mesh.userData.assetLevel===level
    }
    return true
  }
  return {create,detail,loaded:[...library.keys()],textures:pool}
}
