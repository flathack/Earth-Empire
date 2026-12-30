import * as T from 'three'

// Prepare after scene matrix propagation. Each articulated part keeps its
// own pose. Geometry alone cannot identify team colours and hide variants.
export function mountCrowd(scene){
  return batches(scene,false)
}

export function forestCrowd(scene){
  return batches(scene,true)
}

function batches(scene,forest){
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
      group={parts:[],mesh:null}
      groups.set(key,group)
    }
    group.parts.push(part)
  }
  function prepare(roots,camera){
    // Leave distant offscreen mounts to normal per-part culling. Otherwise
    // a single visible horse can submit a whole map of matching instances.
    if(roots.length>=4){
      frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
      for(const mount of roots){
        if(forest){
          // Retain original offscreen parts for the light's shadow frustum.
          // Rings, hidden trees and detached nodes never enter a batch.
          if(!mount.visible||mount.parent!==scene)continue
          for(const part of mount.children){
            if((part.name==='crown'||part.name==='trunk')&&part.visible&&frustum.intersectsObject(part))collect(part)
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
      }
      if(!size){
        groups.delete(key)
        continue
      }
      if(size>=4){
        if(!mesh){
          const {geometry,material}=parts[0]
          mesh=group.mesh=new T.InstancedMesh(geometry,material,T.MathUtils.ceilPowerOfTwo(size))
          if(forest)mesh.name='forest-'+parts[0].name
          mesh.castShadow=mesh.receiveShadow=true
          mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
          scene.add(mesh)
        }
        mesh.visible=true
        mesh.count=size
        for(let i=0;i<size;i++){
          mesh.setMatrixAt(i,parts[i].matrixWorld)
          parts[i].visible=false
          hidden.push(parts[i])
        }
        mesh.instanceMatrix.needsUpdate=true
        mesh.computeBoundingSphere()
      }
      parts.length=0
    }
  }
  function restore(){
    // Mirrors, ray picking and the next sight update use individual parts.
    if(forest)for(const {mesh} of groups.values())if(mesh)mesh.visible=false
    for(const part of hidden)part.visible=true
    hidden.length=0
  }
  return {prepare,restore}
}
