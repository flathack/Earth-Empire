import * as T from 'three'
import {gridHeight} from './mount-ground.js'
import {kernel as k} from './kernel.js'
import {sample} from './travel-samples.js'

// Transport the chart without rotating the camera at the poles. Prepare
// the next window before the citizen reaches the high-detail region's edge.
export function travelLand(scene,config,frame,ground){
  const {radius}=config,n=128
  const geo=new T.PlaneGeometry(1,1,n,n).rotateX(-Math.PI/2)
  const material=ground.clone()
  material.customProgramCacheKey=()=>ground.customProgramCacheKey()+'-travelling'
  material.onBeforeCompile=shader=>{
    ground.onBeforeCompile(shader)
    shader.vertexShader=shader.vertexShader.replace('worldXZ=position.xz','worldXZ=uv')
  }
  const land=new T.Mesh(geo,material)
  land.receiveShadow=true
  land.visible=false
  scene.add(land)
  const origin=new T.Vector3().fromArray(frame),north=new T.Vector3().fromArray(frame,3)
  let height,datum,loads=0,serial=0,active,pending,worker,failed=false
  function axes(up){
    const anchor=origin.distanceTo(up)*radius<180?null:active
    const from=anchor?.up??origin
    const turn=new T.Quaternion().setFromUnitVectors(from,up)
    const forward=(anchor?.forward??north).clone().applyQuaternion(turn).normalize()
    const right=new T.Vector3().crossVectors(forward,up).normalize()
    forward.crossVectors(up,right).normalize()
    const shift=local(up,anchor??{up:origin,forward:north,right:new T.Vector3().crossVectors(north,origin)})
    if(anchor)shift.forEach((v,i)=>shift[i]=v+anchor.shift[i])
    return {up,forward,right,shift}
  }
  function local(point,basis){
    const x=point.dot(basis.right),z=point.dot(basis.forward),h=Math.hypot(x,z)
    const scale=h?radius*Math.atan2(h,point.dot(basis.up))/h:radius
    return [x*scale,z*scale]
  }
  function request(point){
    const basis=axes(point)
    const data={...config,n,serial:++serial,up:[...point],forward:[...basis.forward],right:[...basis.right],shift:basis.shift}
    pending={basis,data}
    if(!worker&&!failed){
      try{
        worker=new Worker(new URL('./travel-samples.js',import.meta.url),{type:'module'})
        worker.onmessage=({data})=>{if(pending?.data.serial===data.serial)pending.mesh=data.mesh}
        worker.onerror=()=>{worker.terminate();worker=null;failed=true}
      }catch{failed=true}
    }
    worker?.postMessage(data)
  }
  function prepare(normal){
    if(!pending)request(new T.Vector3().fromArray(normal))
  }
  function locate(normal){
    const point=new T.Vector3().fromArray(normal)
    const d=active?active.up.distanceTo(point)*radius:Infinity
    if(d>18&&!pending)request(point)
    const changed=d>26||d>20&&!!pending?.mesh
    if(changed){
      const mesh=pending.mesh??sample(pending.data)
      for(const [name,array] of Object.entries(mesh)){
        const attr=geo.getAttribute(name)
        if(attr){attr.array.set(array);attr.needsUpdate=true}
        else geo.setAttribute(name,new T.BufferAttribute(array,name==='color'?3:2))
      }
      geo.computeVertexNormals()
      geo.computeBoundingSphere()
      height=gridHeight(geo.attributes.position,n)
      active=pending.basis
      datum=k.globe_height(config.id,radius,config.seed,...active.up)
      pending=null
      land.visible=true
      loads++
    }
    return {changed,at:local(point,active)}
  }
  return {land,prepare,locate,get shift(){return active.shift},
    level:(x,z)=>radius*(Math.cos(Math.hypot(x,z)/radius)-1)-datum,
    project:normal=>local(new T.Vector3().fromArray(normal),active),
    ground:(x,z)=>height(x,z),get loads(){return loads},
    reset(){active=pending=null},dispose(){worker?.terminate()}}
}
