import * as T from 'three'
import {hasDetail,treeDetail} from './tree-model.js'

// Identity parent for fixed resources only. Each new resource has already
// received its final world transform through fixResourcePose. Geometry swaps,
// cutaway materials and selection change without moving any child.
class ResourceCell extends T.Object3D{
  bounds=new T.Box3()
  updateMatrixWorld(){}
}

export function resourceCells(scene){
  const cells=new Map(),index=new WeakMap(),box=new T.Box3()
  const view=new T.Frustum(),vp=new T.Matrix4(),sphere=new T.Sphere()
  function add(node){
    const key=Math.floor(node.position.x/32)+','+Math.floor(node.position.z/32)
    let cell=cells.get(key)
    if(!cell){
      cell=new ResourceCell()
      cell.name='resource-cell'
      cells.set(key,cell)
      index.set(cell,key)
      scene.add(cell)
    }
    cell.add(node)
    cell.bounds.expandByPoint(node.position)
    // Enclose the same bounding spheres Three tests, including the ring and
    // both levels of detail. Bounds may safely overestimate after harvesting.
    function include(part){
      if(!part.isMesh)return
      const geometry=part.geometry
      if(!geometry.boundingSphere)geometry.computeBoundingSphere()
      sphere.copy(geometry.boundingSphere).applyMatrix4(part.matrixWorld)
      cell.bounds.union(sphere.getBoundingBox(box))
    }
    if(hasDetail(node.userData.type)){
      treeDetail(node,0,false)
      node.traverse(include)
      treeDetail(node,Infinity,false)
    }
    node.traverse(include)
  }
  function remove(node){
    const cell=node.parent
    node.removeFromParent()
    if(index.has(cell)&&!cell.children.length){
      cells.delete(index.get(cell))
      cell.removeFromParent()
    }
  }
  function detail(position,lite){
    for(const cell of cells.values()){
      // Beyond both LOD thresholds including hysteresis, switch the whole
      // cell to far once. Revisit it on approach, even if behind the eye.
      const close=cell.bounds.distanceToPoint(position)<=64
      if(!close&&!cell.close)continue
      cell.close=close
      for(const node of cell.children)if(hasDetail(node.userData.type)){
        treeDetail(node,close?position.distanceTo(node.position):Infinity,lite)
      }
    }
  }
  function prepare(camera,light){
    if(!cells.size)return
    view.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    // The mirror does not update shadows. The main pass must keep casters
    // outside the camera, using the current frame's light transform.
    if(light)light.shadow.updateMatrices(light)
    const shadow=light?.shadow.getFrustum()
    for(const cell of cells.values()){
      cell.visible=view.intersectsBox(cell.bounds)||!!shadow?.intersectsBox(cell.bounds)
    }
  }
  function restore(){
    for(const cell of cells.values())cell.visible=true
  }
  return {add,remove,detail,prepare,restore}
}
