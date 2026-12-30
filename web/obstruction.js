import * as T from 'three'

// Trees and buildings are assembled from contiguous strips. Keep their local
// bounds across frames, even when a building moves or switches detail levels.
const blocks=new WeakMap()
const blockSize=3*16
const vertex=new T.Vector3()
function bounds(geometry,position,index,count){
  const version=position.isInterleavedBufferAttribute?position.data.version:position.version
  const cached=blocks.get(geometry)
  if(cached&&cached.position===position&&cached.version===version&&
    cached.index===index&&cached.revision===index?.version)return cached.boxes
  // Store the hierarchy in traversal order. A missed box skips its entire
  // subtree without allocating a stack for each camera ray.
  const boxes=[]
  function add(start,end){
    const box=new T.Box3()
    const block={box,start,end,skip:0}
    boxes.push(block)
    if(end-start<=blockSize){
      for(let i=start;i<end;i++)
        box.expandByPoint(vertex.fromBufferAttribute(position,index?index.getX(i):i))
    }else{
      const middle=start+3*Math.floor((end-start)/6)
      box.union(add(start,middle)).union(add(middle,end))
    }
    block.skip=boxes.length
    return box
  }
  add(0,count)
  blocks.set(geometry,{position,version,index,revision:index?.version,boxes})
  return boxes
}

const inverse=new T.Matrix4(),local=new T.Ray(),hit=new T.Vector3()
const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),hits=[]

// Occlusion needs a single hit within the sight segment. Picking still uses
// the full raycaster, as do animated meshes and multi-material draw ranges.
export function obstructs(mesh,probe){
  const {geometry,material}=mesh
  const position=geometry.attributes.position,index=geometry.index
  const count=index?.count??position?.count
  if(count<blockSize||!position||geometry.drawRange.start!==0||geometry.drawRange.count<count||
    mesh.raycast!==T.Mesh.prototype.raycast||mesh.getVertexPosition!==T.Mesh.prototype.getVertexPosition||
    geometry.morphAttributes.position||Array.isArray(material)||!material||index?.isInterleavedBufferAttribute){
    hits.length=0
    mesh.raycast(probe,hits)
    return hits.length>0
  }
  local.copy(probe.ray).applyMatrix4(inverse.copy(mesh.matrixWorld).invert())
  if(geometry.boundingBox&&!local.intersectsBox(geometry.boundingBox))return false
  const boxes=bounds(geometry,position,index,count)
  const back=material.side===T.BackSide,cull=material.side!==T.DoubleSide
  for(let j=0;j<boxes.length;){
    const {box,skip,start,end}=boxes[j++]
    if(!local.intersectsBox(box)){
      j=skip
      continue
    }
    if(skip!==j)continue
    for(let i=start;i+2<end;i+=3){
      a.fromBufferAttribute(position,index?index.getX(i):i)
      b.fromBufferAttribute(position,index?index.getX(i+1):i+1)
      c.fromBufferAttribute(position,index?index.getX(i+2):i+2)
      if(!local.intersectTriangle(back?c:a,b,back?a:c,cull,hit))continue
      const distance=probe.ray.origin.distanceTo(hit.applyMatrix4(mesh.matrixWorld))
      if(distance>=probe.near&&distance<=probe.far)return true
    }
  }
  return false
}
