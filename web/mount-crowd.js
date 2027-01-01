import * as T from 'three'

const fixed=new WeakSet()
const insidePass=Symbol('insidePass'),insideResult=Symbol('insideResult')

// The cell encloses the world spheres of every tree LOD and deposit.
// The least favourable corner must be inside every plane. A partial cell
// or a cell kept just for shadows still needs the individual sphere test.
function entirelyInside(cell,frustum,pass){
  if(cell[insidePass]===pass)return cell[insideResult]
  cell[insidePass]=pass
  const {min,max}=cell.bounds
  for(const plane of frustum.planes){
    const {x,y,z}=plane.normal
    if(x*(x>=0?min.x:max.x)+y*(y>=0?min.y:max.y)+z*(z>=0?min.z:max.z)+plane.constant<0)
      return cell[insideResult]=false
  }
  return cell[insideResult]=true
}

// Prepare after scene matrix propagation. Each articulated part keeps its
// own pose. Geometry alone cannot identify team colours and hide variants.
export function mountCrowd(scene){
  return batches(scene,false)
}

export function forestCrowd(scene,cacheFixed=false){
  return batches(scene,true,cacheFixed)
}

function batches(scene,forest,cacheFixed){
  // Only the view can guarantee fixed roots and notify us about snapshot
  // and cutaway changes. Other callers always get a fresh visibility pass.
  let previousRoots
  const previousProjection=new T.Matrix4()
  const stationary=[]
  function invalidate(){
    previousRoots=undefined
    stationary.length=0
  }
  const groups=new Map(),keys=new WeakMap(),hidden=[]
  const frustum=new T.Frustum(),projection=new T.Matrix4(),extent=new T.Sphere(new T.Vector3(),4)
  function collect(part){
    if(!part.isMesh)return
    let finishes=keys.get(part.geometry)
    if(!finishes)keys.set(part.geometry,finishes=new WeakMap())
    let key=finishes.get(part.material)
    if(!key)finishes.set(part.material,key={})
    let group=groups.get(key)
    if(!group){
      group={parts:[],mesh:null,previous:forest?[]:null}
      groups.set(key,group)
    }
    group.parts.push(part)
  }
  function prepare(roots,camera){
    // Leave distant offscreen mounts to normal per-part culling. Otherwise
    // a single visible horse can submit a whole map of matching instances.
    if(roots.length>=4){
      projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      if(cacheFixed&&previousRoots===roots&&projection.equals(previousProjection)){
        if(stationary.length){
          for(const {mesh} of groups.values())if(mesh)mesh.visible=true
          for(const node of stationary){
            node.visible=false
            hidden.push(node)
          }
          return
        }
        for(const {mesh,previous} of groups.values())if(mesh){
          mesh.visible=true
          for(const part of previous){
            part.visible=false
            hidden.push(part)
          }
        }
        // On the first stationary frame, all instanced parts are hidden.
        // Skip their entire cell on subsequent frames only if nothing else
        // remains to draw (including selection rings and shadow casters).
        // Camera moves never pay for building this second-level cache.
        const skipped=new Set()
        for(const part of hidden){
          const cell=part.parent.parent
          if(skipped.has(cell))continue
          if(cell?.name==='resource-cell'&&cell.children.every(root=>
            !root.visible||root.children.every(child=>!child.visible))){
            skipped.add(cell)
            stationary.push(cell)
          }else stationary.push(part)
        }
        return
      }
      frustum.setFromProjectionMatrix(projection)
      const pass={}
      for(const mount of roots){
        if(forest){
          // Retain original offscreen parts for the light's shadow frustum.
          // Rings, hidden trees and detached nodes never enter a batch.
          if(!mount.visible)continue
          const parent=mount.parent
          if(parent!==scene&&!(parent?.name==='resource-cell'&&parent.visible&&parent.parent===scene))continue
          const inside=parent!==scene&&parent.bounds&&entirelyInside(parent,frustum,pass)
          for(const part of mount.children){
            if((part.name==='crown'||part.name==='trunk'||part.name==='outcrop')&&part.visible&&(inside||frustum.intersectsObject(part)))collect(part)
          }
          continue
        }
        extent.center.setFromMatrixPosition(mount.matrixWorld)
        extent.center.y+=1.3
        if(frustum.intersectsSphere(extent))mount.traverseVisible(collect)
      }
    }
    for(const [key,group] of groups){
      const parts=group.parts,size=parts.length
      let mesh=group.mesh
      if(mesh&&(size<4||size>mesh.instanceMatrix.count)){
        mesh.removeFromParent()
        mesh.dispose()
        mesh=group.mesh=null
        if(forest)group.previous.length=0
      }
      if(!size){
        groups.delete(key)
        continue
      }
      if(size>=4){
        if(!mesh){
          const {geometry,material}=parts[0]
          mesh=group.mesh=new T.InstancedMesh(geometry,material,T.MathUtils.ceilPowerOfTwo(size))
          if(forest)mesh.name=parts[0].name==='outcrop'?'mineral-outcrop':'forest-'+parts[0].name
          mesh.castShadow=mesh.receiveShadow=true
          mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
          scene.add(mesh)
        }
        mesh.visible=true
        // An unchanged sequence of fixed parts also has unchanged world
        // transforms. A different LOD or cutaway selects a different group.
        const reuse=forest&&group.previous.length===size&&parts.every((part,i)=>part===group.previous[i])
        mesh.count=size
        for(let i=0;i<size;i++){
          if(!reuse)mesh.setMatrixAt(i,parts[i].matrixWorld)
          parts[i].visible=false
          hidden.push(parts[i])
        }
        if(!reuse){
          mesh.instanceMatrix.needsUpdate=true
          mesh.computeBoundingSphere()
          if(forest){
            group.previous.length=0
            // Recycle the two lists as the camera moves. Keep the order
            // used for this upload without copying thousands of references.
            if(parts.every(part=>fixed.has(part))){
              group.parts=group.previous
              group.previous=parts
            }
          }
        }
      }
      group.parts.length=0
    }
    invalidate()
    if(cacheFixed&&roots.length>=4&&[...groups.values()].every(g=>!g.mesh||g.previous.length===g.mesh.count)){
      previousRoots=roots
      previousProjection.copy(projection)
    }
  }
  function restore(){
    // Mirrors, ray picking and the next sight update use individual parts.
    if(forest)for(const {mesh} of groups.values())if(mesh)mesh.visible=false
    for(const part of hidden)part.visible=true
    hidden.length=0
  }
  return {prepare,restore,invalidate}
}

// Natural deposits do not move after placement. Geometry, visibility,
// selection and cutaway materials remain live while transforms stay fixed.
// The scene is the identity parent, even during the mirror pass.
export function fixResourcePose(node){
  node.updateWorldMatrix(true,true)
  node.traverse(part=>{
    fixed.add(part)
    part.matrixAutoUpdate=false
    part.matrixWorldAutoUpdate=false
  })
}
