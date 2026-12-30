import * as T from 'three'

// Load each set only when a corresponding unit first appears. Templates,
// team clones and instanced draws retain the same material references.
const families=new Map(),loads=new Map()
// Approximate the coarsest mip when individual hairs and folds are subpixel.
const distant=new WeakMap()
const averages={hide:[.82,.88],coat:[.83,.58],leather:[.82,.61],wood:[.79,.72]}
export function distantFinish(material){
  return distant.get(material)
}
const repeats={hide:2,coat:2,wood:1,leather:1}
function apply(material,maps){
  Object.assign(material,maps)
  material.roughness=1
  material.needsUpdate=true
}
export function finish(name,color){
  if(!families.has(name))families.set(name,{colors:new Map()})
  const family=families.get(name)
  if(!family.colors.has(color)){
    const material=new T.MeshStandardMaterial({name,color,roughness:.82})
    if(family.maps)apply(material,family.maps)
    const [tone,roughness]=averages[name]
    distant.set(material,new T.MeshStandardMaterial({color:material.color.clone().multiplyScalar(tone),roughness}))
    family.colors.set(color,material)
  }
  return family.colors.get(color)
}

async function textures(name){
  const loader=new T.TextureLoader()
  const [map,roughnessMap,normalMap]=await Promise.all(['tone','rough','normal'].map(async suffix=>{
    const texture=await loader.loadAsync(new URL('./mounts/'+name+'-'+suffix+'.png',import.meta.url).href)
    texture.wrapS=texture.wrapT=T.RepeatWrapping
    texture.repeat.setScalar(repeats[name])
    return texture
  }))
  const family=families.get(name)
  family.maps={map,roughnessMap,normalMap}
  for(const material of family.colors.values())apply(material,family.maps)
  return true
}

export function loadFinish(name){
  if(!loads.has(name))loads.set(name,textures(name).catch(error=>{
    console.warn('Mount texture unavailable',name,error)
    return false
  }))
  return loads.get(name)
}

export async function finishesReady(){
  const results=await Promise.all(loads.values())
  return results.every(Boolean)&&results.length
}
