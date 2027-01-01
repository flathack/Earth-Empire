import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {textureLoader} from './asset-textures.js'
import {epochStyle} from './epoch-style.js'
import {stageTriangles} from './wonder-models.js'
import {stallHorse} from './continental-yard.js'
import {kernel} from './kernel.js'

// Trial import of external buildings (#366). The GLB files are local and never
// committed: tools/assets/pack-buildings.py compresses them, and
// node tools/assets/install-buildings.mjs copies them to web/modelle.
// Local previews load published IDs on demand. Missing files retain the procedural model.
const halls=['town','capital','settlement','granary','barracks','temple','hospital','university','archery','stable','siege']
const forts=['wall','gate','tower'],wonders=['babel','ishtar','zeus','alexandria','pharos']
// Epochs I to V, VI to VIII, IX to XI and XII to XV.
export const assetStyles=4
export const styleIds=style=>[
  ...[1,2,3].map(n=>`house-s${style}-v${n}-continental`),
  ...[...halls,'farm','colosseum'].map(type=>`${type}-s${style}-continental`)
]
// Rare or coastal buildings load one by one when they first come into view.
export const soloIds=style=>[
  ...[...forts,'dock',...wonders].map(type=>`${type}-s${style}`),
  ...(style>1?[`navalYard-s${style}`,`airfield-s${style}-continental`]:[])
]
// Matches from before the continental sizes keep their small foundations. The
// compact models fit them and also load one by one.
const compactStyles={archery:2,stable:3,siege:6}
export const compactIds=[
  ...Array.from({length:assetStyles},(_,style)=>[1,2,3].map(n=>`house-s${style}-v${n}`)).flat(),
  ...[...halls,'farm','colosseum'].flatMap(type=>
    Array.from({length:compactStyles[type]??assetStyles},(_,style)=>`${type}-s${style}`)),
  ...[2,3].flatMap(style=>[`airfield-s${style}`,`airfield-s${style}-legacy`])
]
export const assetIds=[...Array.from({length:assetStyles},(_,style)=>[...styleIds(style),...soloIds(style)]).flat(),...compactIds]
// These exports have no matching entity in the browser simulation yet.
export const conceptIds=['market','garrison','palisade','palisade-ecke','palisade-tor','palisade-zerstoert',
  'tank-works','fixed-flak','radar-flak','missile-base','robot-lab','robot-works','automated-farm',
  'space-dock','orbital-station','orbital-cannon','orbital-flak']
export const previewIds=[...conceptIds,...assetIds]
// Parts that the game moves or reveals separately. The jetty hangs from the
// deck, because dockPose stretches the last child of the deck.
const assemblies={
  dock:[['deck','steg'],['huette']],
  navalYard:[['deck','steg'],['halle']],
  airfield:[['vorfeld','piste'],['gebaeude'],['signale']]
}
// Distance from the camera in metres, up to which each level is used.
export const ranges=[18,45,90]

export function assetId({type,id=0,housing,arena:revision},epoch=3,{aviation}={}){
  const style=epochStyle(epoch)
  if(style>=assetStyles)return null
  if(type==='house'&&housing===1)return `house-s${style}-v${Math.abs(id)%3+1}-continental`
  if(type==='farm'&&housing===1||type==='colosseum'&&revision===2||housing===2&&halls.includes(type))return `${type}-s${style}-continental`
  if(type==='dock'||forts.includes(type)||wonders.includes(type))return `${type}-s${style}`
  if(type==='navalYard')return `navalYard-s${Math.max(2,style)}`
  if(type==='airfield')return `airfield-s${Math.max(2,style)}${aviation===4?'-continental':aviation>=2?'':'-legacy'}`
  if(type==='house')return `house-s${style}-v${Math.abs(id)%3+1}`
  // The workshop changes more often than the other halls.
  if(type==='siege')return `siege-s${Math.min(5,kernel.workshop_style(epoch))}`
  if(type==='farm'||type==='colosseum'||halls.includes(type))return `${type}-s${Math.min((compactStyles[type]??assetStyles)-1,style)}`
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
  const ktx=textureLoader(renderer)
  return {
    load(url,done,progress,fail){
      const key=new URL(url,location.href).href
      if(!pool.has(key))pool.set(key,ktx.loader.loadAsync(key).then(texture=>{
        texture.anisotropy=4
        return texture
      }))
      pool.get(key).then(done,fail)
    },
    dispose:()=>ktx.release()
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
  // A player needs one style at a time. Load each one when its epoch comes up
  // and keep the procedural models on screen until then.
  async function load(ids){
    // Two epochs on one map share the transcoder.
    if(!pending++)textures=sharedTextures(renderer,pool)
    const loader=new GLTFLoader().setKTX2Loader(textures)
    await Promise.all(ids.map(async id=>{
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
          if([...wonders,'colosseum'].includes(id.split('-')[0])){
            gltf.scene.traverse(mesh=>{if(mesh.isMesh)stageTriangles(mesh.geometry,height)})
          }
          return gltf.scene
        }))
        library.set(id,levels)
      }catch(error){console.warn('Building asset '+id+' unavailable',error)}
    }))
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
  // Clone every level into one group, or into the moving parts of a dock,
  // naval yard or airfield. Only the chosen level stays visible.
  function assemble(type,levels,team){
    const parts=[],wanted=assemblies[type],roots=new Map()
    const groups=wanted?wanted.map(names=>{
      const group=new T.Group()
      for(const name of names)roots.set(name,group)
      if(names[1]==='steg'){
        const jetty=new T.Group()
        jetty.position.z=-.75
        group.add(jetty)
        roots.set('steg',jetty)
      }
      return group
    }):[new T.Group()]
    for(const level of levels)for(const piece of level.children){
      const copy=piece.clone(),name=/^lod\d_([a-z]+)/.exec(piece.name)?.[1]
      const root=wanted?roots.get(name):groups[0]
      if(!root)continue
      if(name==='steg')copy.position.z=0
      copy.traverse(mesh=>{
        if(!mesh.isMesh)return
        mesh.material=dye(mesh.material,team)
        parts.push(mesh)
      })
      if(name==='deck')root.children.unshift(copy),copy.parent=root
      else root.add(copy)
    }
    return {groups,parts}
  }
  function create(e,team,epoch,rules={}){
    const id=assetId(e,epoch,rules),levels=library.get(id)
    if(!levels){
      if(!id||available&&!available.has(id))return null
      const style=epochStyle(epoch),batch=!available&&styleIds(style).includes(id)?style:id
      if(id&&!loading.has(batch))loading.set(batch,load(batch===id?[id]:styleIds(style)))
      return null
    }
    const node=new T.Group(),{groups,parts}=assemble(e.type,levels,team)
    node.add(...groups)
    node.userData.external=true
    node.userData.assetId=id
    const height=levels[0].userData.height
    if(forts.includes(e.type))groups[0].name='fort-masonry'
    if(e.type==='stable')node.add(...e.housing?[stallHorse()]:[-.56,.56].map(x=>stallHorse(false,x,.17,.02)))
    if(e.type==='navalYard')node.userData.oceanYard=rules.submarines===4
    if(e.type==='airfield')node.userData.mountRadius=3.23
    if(!e.housing)node.userData.barHeight=height+.4
    // The roof has to start below the ground, whatever the procedural depth is.
    if(e.type==='house'||e.type==='farm'||halls.includes(e.type))node.userData.sinkDepth=height+.2
    // The arena is three times as wide, so its levels last longer.
    views.set(node,{parts,level:0,scale:e.type==='colosseum'?2.2:1})
    return node
  }
  function detail(node,distance,lite){
    const view=views.get(node)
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
  const arrived=(node,e,epoch,rules)=>!node.userData.external&&library.has(assetId(e,epoch,rules))
  return {create,detail,arrived}
}
