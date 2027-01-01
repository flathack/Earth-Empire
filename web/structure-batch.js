import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

export function structureBatch(paint,names=new Map()){
  const parts=new Map()
  function add(shape,tint,material=paint){
    const g=shape.index?shape.toNonIndexed():shape
    const c=new T.Color(tint),data=new Float32Array(g.attributes.position.count*3)
    for(let i=0;i<data.length;i+=3)c.toArray(data,i)
    g.setAttribute('color',new T.BufferAttribute(data,3))
    if(!parts.has(material))parts.set(material,[])
    parts.get(material).push(g)
  }
  function box(x,y,z,w,h,d,c,m){
    add(new T.BoxGeometry(w,h,d).translate(x,y,z),c,m)
  }
  function rod(a,b,r,c,top=r,segments=6){
    const from=new T.Vector3(...a),to=new T.Vector3(...b)
    const dir=to.clone().sub(from),mid=from.lerp(to,.5)
    const g=new T.CylinderGeometry(top,r,dir.length(),segments)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize()))
    add(g.translate(mid.x,mid.y,mid.z),c)
  }
  function build(name){
    const group=new T.Group()
    group.name=name
    for(const [material,pieces] of parts){
      const mesh=new T.Mesh(mergeGeometries(pieces),material)
      mesh.castShadow=mesh.receiveShadow=true
      mesh.name=names.get(material)??''
      group.add(mesh)
    }
    return group
  }
  return {add,box,rod,build}
}
