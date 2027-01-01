import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {textureLoader} from './asset-textures.js'
import {epochStyle} from './epoch-style.js'
import {kernel} from './kernel.js'
import {boatTier} from './model-key.js'

// Trial import of external siege engines, guns, mounts, ships and fighters
// (#366), only with ?modelle=1. tools/assets/pack-units.py writes the files and
// install-units.mjs copies them to web/modelle/einheiten. The procedural model
// keeps its joints and pose code. Only its surfaces are replaced, once the file
// has arrived.
const machines=['ram','heavy-ram','catapult','trebuchet','stone-thrower','ballista','siege-tower','heavy-siege-tower',
  'basilisk','serpentine','culverin','bronze-cannon','bombard','artillery','howitzer','at-57','at-120','paladin','colossus','thor','hercules']
const riders=['horseman','spear-cavalry','cavalry-archer','persian-cavalry','cataphract','knight','dragoon','carabineer',
  'royal-cuirassier','imperial-cuirassier','chariot-archer','war-elephant','elephant-archer']
const styles=[0,1,2,3],count=(n,name)=>Array.from({length:n},(_,i)=>name(i))
// Earlier refits never appear in epochs that could not build them.
const refits=[[1,0],[1,1],[1,2],[1,3],[2,1],[2,2],[2,3],[3,2],[3,3]]
export const unitIds=[...machines,...riders.map(n=>'mount-'+n),'warRaft',...count(10,i=>`frigate-${i+1}`),...count(5,i=>`transport-${i+1}`),
  ...count(3,i=>`hunter-${i}`),...count(6,i=>`fighter-${i}`),...styles.flatMap(s=>[`boat-s${s}`,`transport-s${s}`]),
  ...refits.map(([n,s])=>`boat-refit-${n}-s${s}`),'boat-refit-4']
const known=new Set(unitIds)

// The best model for an entity, or null.
export function unitId(e,epoch=3){
  let id=null
  if(e.type==='soldier')id=riders.includes(e.unit)?'mount-'+e.unit:e.unit
  else if(e.type==='boat'){
    const style=Math.min(3,epochStyle(epoch)),tier=boatTier(e.level)
    if(e.hunter)id='hunter-'+(e.hunterLevel??0)
    else if(e.warRaft)id=e.frigateLevel>0?'frigate-'+e.frigateLevel:'warRaft'
    else if(e.transport)id=e.ferryLevel>0?'transport-'+e.ferryLevel:'transport-s'+style
    else if(tier===4)id='boat-refit-4'
    else if(tier)id=`boat-refit-${tier}-s${Math.max(style,tier-1)}`
    else id='boat-s'+style
  }
  return known.has(id)?id:null
}

const shades=[1,.84,1.14]
// Names of the joints in the procedural model for each external part.
const joints={bruecke:'tower-bridge',winde:'tower-winch',seil:'tower-line',sling:'sling',limbr:'limb1',limbl:'limb-1',
  stringr:'string1',stringl:'string-1',rad:'wheel'}

export function unitAssets(renderer,prepare,base='/modelle/einheiten/'){
  const library=new Map(),loading=new Set(),dyed=new Map(),views=new WeakMap()
  let index=null,textures,pending=0,version=0
  const ready=fetch(base+'einheiten.json').then(r=>{
    if(!r.ok)throw Error(r.status)
    return r.json()
  }).then(list=>{index=new Set(Object.keys(list))})
    .catch(error=>console.warn('Unit assets unavailable',error.message))

  async function load(id){
    if(!pending++)textures=textureLoader(renderer)
    try{
      const gltf=await new GLTFLoader().setKTX2Loader(textures.loader).loadAsync(`${base}${id}.glb`)
      const parts=new Map()
      gltf.scene.updateMatrixWorld()
      for(const node of gltf.scene.children){
        const [,level,name]=/^lod(\d)_(.+)$/.exec(node.name)
        if(!parts.has(name))parts.set(name,{name,position:node.position.clone(),levels:[[],[],[]]})
        node.traverse(mesh=>{
          if(!mesh.isMesh)return
          for(const map of ['map','normalMap','roughnessMap'])mesh.material[map].anisotropy=4
          parts.get(name).levels[level][/team/.test(mesh.material.name)?1:0]={geometry:mesh.geometry,material:mesh.material}
        })
      }
      library.set(id,[...parts.values()])
      version++
    }catch(error){console.warn('Unit asset '+id+' unavailable',error)}
    if(!--pending)textures.release()
  }
  function dye(material,colour){
    const key=material.uuid+colour
    if(!dyed.has(key)){
      const copy=material.clone()
      if(typeof colour==='number')copy.color.set(colour)
      else copy.color.setScalar(+colour)
      dyed.set(key,copy)
    }
    return dyed.get(key)
  }
  // Remove the procedural surfaces, but keep every joint and all figures.
  function strip(root,rider){
    const surfaces=[]
    const visit=node=>{
      if(node.isSkinnedMesh||node.isSprite||node===rider||node.name==='deck-watch'||node.name.startsWith('ram-operator'))return
      if(node.isMesh)surfaces.push(node)
      node.children.forEach(visit)
    }
    visit(root)
    for(const mesh of surfaces){
      if(mesh.children.length)mesh.layers.disableAll()
      else mesh.removeFromParent()
    }
  }
  function build(part,view){
    const meshes=[0,1].flatMap(slot=>{
      const levels=part.levels.map(level=>level[slot]&&{geometry:level[slot].geometry,
        material:dye(level[slot].material,slot?view.team:view.shade)})
      const first=levels.find(Boolean)
      if(!first)return []
      const mesh=new T.Mesh(first.geometry,first.material)
      mesh.castShadow=mesh.receiveShadow=true
      view.meshes.push({mesh,levels})
      return mesh
    })
    return meshes
  }
  function named(root,name){
    const found=[]
    root.traverse(node=>{if(node.name===name)found.push(node)})
    return found
  }
  function fit(node,view,parts){
    const {kind}=view,root=kind==='boat'?node.children[0]:kind==='fighter'?node:node.userData.mount
    const targets=new Map(),free=new Set(),scales=new Map(),legs=root.userData.legs
    if(kind==='boat')root.userData.hull=null
    // Choose a joint for every part before the old surfaces disappear.
    for(const part of parts){
      const {name,position}=part
      const stem=joints[name]?name:name.replace(/(\d+|[rl])$/,'')
      let target=null
      if(kind==='mount'&&legs){
        const [,piece,number]=/^(bein|schien|huf)(\d)$/.exec(name)??[]
        if(piece){
          const leg=legs[number-1]
          target=piece==='bein'?leg.group:piece==='schien'?leg.shin:leg.pad??leg.foot
        }else if(name==='pferd')target=legs[0].group.parent
        else if(name==='ruessel1')target=root.getObjectByName('trunk-base')
        else if(name==='ruessel2')target=root.getObjectByName('trunk-tip')
        else if(/^rad/.test(name))target=root.userData.wheels.find(w=>Math.sign(w.position.x)===Math.sign(position.x))
      }else if(kind==='machine'&&name!=='body'){
        const near=named(root,joints[stem]??name).filter(n=>!free.has(n)).map(n=>
          [Math.hypot(n.position.x-position.x,stem==='rad'||stem==='sling'?n.position.z-position.z:0),n]).sort((a,b)=>a[0]-b[0])[0]
        if(near&&(stem!=='rad'||near[0]<.45))target=near[1]
        if(target)free.add(target)
      }
      targets.set(part,target)
      if(target){
        let scale=1
        for(let n=target;n&&n!==root;n=n.parent)scale*=n.scale.x
        // Wing and rope lengths are animated through the joint's own scale.
        scales.set(part,['string','seil'].includes(stem)||target.name==='elephant-pad'?1:1/scale)
      }
    }
    const wheel=kind==='machine'&&named(root,'wheel')[0]
    strip(root,node.userData.rider)
    if(root.userData.fine)root.userData.fine.length=0
    const hull=new T.Group()
    hull.name='unit-asset'
    if(kind==='boat'&&!view.hunter){
      hull.rotation.y=-root.rotation.y
      hull.scale.setScalar(1/root.scale.x)
    }
    for(const part of parts){
      const meshes=build(part,view),target=targets.get(part)
      if(target){
        for(const mesh of meshes)mesh.scale.setScalar(scales.get(part))
        target.add(...meshes)
        continue
      }
      const group=new T.Group()
      group.name=part.name
      group.position.copy(part.position)
      group.add(...meshes)
      hull.add(group)
      if(part.name!=='body')view.moving.push(group)
    }
    root.add(hull)
    view.wheel=wheel
    view.ready=true
    if(kind==='fighter')view.rotor=view.moving.find(p=>/^propeller/.test(p.name))
    const watch=kind==='boat'&&root.getObjectByName('deck-watch')
    if(watch)standOn(watch,root,hull)
    const crew=kind==='boat'&&node.userData.rider
    if(crew){
      // The crew stands on the new deck instead of the old one.
      root.updateWorldMatrix(true,true)
      const from=crew.getWorldPosition(new T.Vector3())
      from.y+=.5
      const hit=new T.Raycaster(from,new T.Vector3(0,-1,0),0,1.2).intersectObject(hull,true)[0]
      if(hit)crew.position.y=root.worldToLocal(hit.point).y
    }
    prepare(hull)
    for(const {mesh} of view.meshes)prepare(mesh)
    node.userData.unitAsset=view.id
  }
  // The watch is a single mesh. Use the deck height that most sailors share.
  function standOn(watch,root,hull){
    root.updateWorldMatrix(true,true)
    const ray=new T.Raycaster(undefined,new T.Vector3(0,-1,0)),box=new T.Box3().setFromObject(watch),heights=[]
    for(const z of [.2,.35,.5,.65,.8])for(const x of [.3,.7]){
      ray.ray.origin.set(T.MathUtils.lerp(box.min.x,box.max.x,x),box.min.y+.25,T.MathUtils.lerp(box.min.z,box.max.z,z))
      const hit=ray.intersectObject(hull,true)[0]
      if(hit)heights.push(root.worldToLocal(hit.point).y)
    }
    if(heights.length)watch.position.y=heights.sort((a,b)=>a-b)[heights.length>>1]
  }
  function request(id){
    if(!index?.has(id)||loading.has(id))return
    loading.add(id)
    load(id)
  }
  function watch(node,id,kind,team,options={}){
    views.set(node,{id,kind,team,shade:'1',meshes:[],moving:[],level:-1,ready:false,...options})
    request(id)
  }
  // Remember which model belongs to a new node. It is dressed on arrival.
  function attach(node,e,team,epoch){
    const id=node&&unitId(e,epoch)
    if(!id)return
    const mount=id.startsWith('mount-')
    watch(node,id,e.type==='boat'?'boat':mount?'mount':'machine',team,
      {hunter:!!e.hunter,shade:mount?String(shades[Math.abs(e.id)%3]):'1'})
  }
  function attachFighter(node,level,team){
    const id='fighter-'+level
    if(known.has(id))watch(node,id,'fighter',team)
  }
  function pose(view,e,seconds,moving){
    const t=seconds+(e?.id??0)*.87
    if(view.kind==='boat'){
      const {sin,cos}=Math,stroke=sin(t*3.1)*(moving?.26:.018),lift=.12*cos(t*3.1)*(moving?1:.1)
      for(const part of view.moving){
        const {name}=part
        if(name==='ruder_r')part.rotation.set(0,stroke,lift)
        else if(name==='ruder_l')part.rotation.set(0,-stroke,-lift)
        else if(name==='fahne')part.rotation.y=.25*sin(3*t)+.19*sin(4.7*t)
        else if(name==='radar')part.rotation.y=t*1.43
        else if(name==='schraube')part.rotation.z=seconds*(moving?19:1.2)
        else if(name.startsWith('geschuetz'))part.rotation.y=e.order?.type==='attack'?0:.16*sin(.83*t+part.position.z)
      }
    }else if(view.kind==='machine'&&view.wheel){
      for(const part of view.moving)if(part.name.startsWith('rad'))part.rotation.x=view.wheel.rotation.x
    }
  }
  function detail(node,distance,lite,e,seconds=0,moving=false){
    const view=views.get(node)
    if(!view)return
    if(!view.ready){
      const parts=library.get(view.id)
      if(!parts)return request(view.id)
      fit(node,view,parts)
    }
    const level=kernel.mount_detail(distance,Math.max(0,view.level),lite)
    if(level!==view.level){
      view.level=level
      for(const {mesh,levels} of view.meshes){
        const next=levels[level]
        mesh.visible=!!next
        if(next)Object.assign(mesh,next)
      }
    }
    if(level<2)pose(view,e,seconds,moving)
  }
  return {attach,attachFighter,detail,ready,rotor:node=>views.get(node)?.rotor,get version(){return version},get pending(){return pending}}
}
