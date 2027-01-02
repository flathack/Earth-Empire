import * as T from 'three'
import {scaffold} from './scaffold.js'
import {isWonder} from './wonders.js'

// Derived contacts only. Never put a foundation into the server entity list
// or infer work from a foreign villager's animation.
export function constructionSites(frame){
  const sites=[]
  for(const row of frame.entities){
    const job=row.order?.FoundBuilding,total=row.construction?.total
    if(row.owner!==frame.player.seat||row.kind!=='Villager'||!job||!total)continue
    sites.push({id:'site-'+row.id,builder:row.id,owner:row.owner,kind:job.kind,
      up:job.target_up,forward:job.target_forward,progress:(total-(row.construction.remaining??job.ticks_left))/total})
  }
  return sites
}

// Geometry, textures and the finished building's materials are shared. Each
// site owns only its clipping plane and one copy per distinct material.
export function buildStage(root,node,type){
  // Every wonder rises behind the wide frame of the large arena.
  const frame=isWonder(type)?scaffold('colosseum',2):scaffold(type,undefined,type==='house'||type==='farm'?1:2)
  const scale=['farm','granary','barracks','archery','stable','hospital','university','temple','siege','house'].includes(type)||isWonder(type)?1:type==='launchpad'?.75:2/3
  frame.scale.set(scale,1,scale)
  root.add(frame)
  const plane=new T.Plane(),materials=new Map()
  function clipped(source){
    if(!materials.has(source)){
      const copy=source.clone()
      copy.clippingPlanes=[plane]
      copy.clipShadows=true
      materials.set(source,copy)
    }
    return materials.get(source)
  }
  node.updateWorldMatrix(true,true)
  const inverse=root.matrixWorld.clone().invert(),local=new T.Matrix4(),bounds=new T.Box3()
  let height=0
  node.traverse(mesh=>{
    if(!mesh.isMesh)return
    mesh.material=Array.isArray(mesh.material)?mesh.material.map(clipped):clipped(mesh.material)
    if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox()
    bounds.copy(mesh.geometry.boundingBox).applyMatrix4(local.multiplyMatrices(inverse,mesh.matrixWorld))
    height=Math.max(height,bounds.max.y)
  })
  return {
    node,
    update(up,rotation,radius,progress){
      node.visible=progress>0
      frame.children[1].visible=progress>0&&progress<.9
      plane.normal.fromArray(up).applyQuaternion(rotation).normalize().negate()
      plane.constant=1+height*progress/radius
    },
    accepts(hit){
      for(let part=hit.object;part&&part!==root;part=part.parent){
        if(!part.visible)return false
        if(part===node)return plane.distanceToPoint(hit.point)>=0
      }
      return true
    },
    dispose(){
      frame.removeFromParent()
      for(const copy of materials.values())copy.dispose()
    }
  }
}
