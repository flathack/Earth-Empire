import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {finish} from './house.js'

// Batch repeated architectural details by surface, keeping world-scale UVs.
export function hallParts(prefix,seed=2831){
  const parts={clay:[],wood:[],reed:[],door:[],team:[]}
  function add(g,x,y,z,color,kind){
    g.translate(x,y,z)
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    const c=new T.Color(color).multiplyScalar(.87+.25*seed/4294967296)
    const rgb=new Float32Array(g.attributes.position.count*3)
    for(let i=0;i<rgb.length;i+=3)c.toArray(rgb,i)
    g.setAttribute('color',new T.BufferAttribute(rgb,3))
    parts[kind].push(g.index?g.toNonIndexed():g)
  }
  function box(x,y,z,w,h,d,color,kind='wood',pitch=0,roll=0){
    const g=new T.BoxGeometry(w,h,d)
    const {uv,normal}=g.attributes
    for(let i=0;i<uv.count;i++){
      const u=uv.getX(i)*(normal.getX(i)?d:w),v=uv.getY(i)*(normal.getY(i)?d:h)
      if(kind==='wood'&&w>h)uv.setXY(i,v,u)
      else uv.setXY(i,u,v)
    }
    add(g.rotateX(pitch).rotateZ(roll),x,y,z,color,kind)
  }
  const block=(...args)=>box(...args,'clay')
  const stripe=(...args)=>box(...args,0xffffff,'team')
  function disc(x,y,z,r,d,color,kind='wood'){
    add(new T.CylinderGeometry(r,r,d,20).rotateX(Math.PI/2),x,y,z,color,kind)
  }
  function assemble(){
    const root=new T.Group()
    for(const [kind,batch] of Object.entries(parts)){
      if(!batch.length)continue
      const material=finish(kind==='door'||kind==='team'?'wood':kind)
      const mesh=new T.Mesh(mergeGeometries(batch),material)
      mesh.name=prefix+'-'+kind
      mesh.castShadow=mesh.receiveShadow=true
      root.add(mesh)
    }
    return root
  }
  return {add,box,block,stripe,disc,assemble}
}
