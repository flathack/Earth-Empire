import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {textureLoader} from './asset-textures.js'

// Trial import of external people (#366), only with ?modelle=1. The files stay
// local: tools/assets/pack-figures.py writes them and install-figures.mjs copies
// them to web/modelle/figuren. Each figure loads when the first one is needed,
// and the procedural model stays on screen until then.
const women=new Set([3,4])

// The best available model for a figure, or null. `has` tests an id.
export function figureId(spec,has){
  const {soldier,unit,era=0,face=0,heritage,textile,citizen}=spec
  const tiers=name=>{
    if(has(name))return name
    // An old unit can outlive its epoch. Use the nearest style that exists.
    for(const style of [era,era-1,era-2,era-3,era+1,era+2,era+3])if(has(`${name}-s${style}`))return `${name}-s${style}`
    return null
  }
  if(citizen){
    const woman=women.has(face%6)
    if(textile){
      const id=`costume-${heritage}-${woman?'f':'m'}`
      if(has(id))return id
    }
    const id=`villager-s${era}-${woman?'f':'m'}${Math.floor(face/6)%2+1}`
    return has(id)?id:null
  }
  if(!soldier)return unit?tiers(unit):null
  return has('hero-'+unit)?'hero-'+unit:tiers(unit)
}

export function figureAssets(renderer,base='/modelle/figuren/'){
  const library=new Map(),loading=new Set(),materials=new Map()
  let index=null,version=0,textures,pending=0
  const ready=fetch(base+'figuren.json').then(r=>{
    if(!r.ok)throw Error(r.status)
    return r.json()
  }).then(list=>{index=new Set(Object.keys(list));version++})
    .catch(error=>console.warn('Figure assets unavailable',error.message))
  async function load(id){
    if(!pending++)textures=textureLoader(renderer)
    try{
      const gltf=await new GLTFLoader().setKTX2Loader(textures.loader).loadAsync(`${base}${id}.glb`)
      const levels=[]
      let material
      gltf.scene.traverse(mesh=>{
        if(!mesh.isMesh)return
        levels[+mesh.name.slice(3)]=mesh.geometry
        material=mesh.material
      })
      material.vertexColors=true
      for(const name of ['map','normalMap','roughnessMap'])material[name].anisotropy=4
      library.set(id,{id,levels,material,joints:gltf.parser.json.extras.gelenke,views:new Map()})
      version++
    }catch(error){console.warn('Figure asset '+id+' unavailable',error)}
    if(!--pending)textures.release()
  }
  function find(spec){
    const id=index&&figureId(spec,name=>index.has(name))
    if(!id)return null
    if(!loading.has(id)){
      loading.add(id)
      load(id)
    }
    return library.get(id)??null
  }
  return {find,ready,get version(){return version},get pending(){return pending}}
}
