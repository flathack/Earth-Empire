import * as T from 'three'
import {kernel} from './kernel.js'
import {batch,variants,levelsFor} from './mount-shapes.js'
import {finish,loadFinish,distantFinish} from './mount-finishes.js'

const timber=finish('wood',0x96643d),ash=finish('wood',0xbc8a54),hide=finish('leather',0x694029)
const iron=new T.MeshStandardMaterial({color:0x57524b,metalness:.71,roughness:.48})
const bronze=new T.MeshStandardMaterial({color:0xc79554,metalness:.68,roughness:.4})
const livery=new T.MeshStandardMaterial()
const paint=new Map()
const axle=.74,track=.696,radius=.335

function place(parent,part,x,y,z){
  part.position.set(x,y,z)
  parent.add(part)
  return part
}
function add(parent,geo,material,x,y,z,fine=false){
  const part=place(parent,new T.Mesh(geo,material),x,y,z)
  part.castShadow=part.receiveShadow=true
  part.userData.fine=fine
  return part
}
function box(parent,material,x,y,z,w,h,d,fine){
  return add(parent,new T.BoxGeometry(w,h,d),material,x,y,z,fine)
}
function rod(parent,material,x,y,z,r,h,fine=false,top=r){
  const g=n=>new T.CylinderGeometry(top,r,h,n)
  return add(parent,fine?g(8):variants(g(16),g(10),g(6)),material,x,y,z,fine)
}
function hoop(parent,material,x,y,z,r,t){
  const g=n=>new T.TorusGeometry(r,t,6,n).rotateY(Math.PI/2)
  return add(parent,variants(g(24),g(16),g(12)),material,x,y,z)
}

function wheel(){
  const group=new T.Group()
  group.name='wheel'
  hoop(group,timber,0,0,0,radius-.05,.049)
  hoop(group,iron,0,0,0,radius-.016,.016)
  for(let i=0;i<5;i++){
    box(group,ash,0,0,0,.052,.556,.046).rotation.x=i*Math.PI/5
    for(const s of [-1,1]){
      const angle=i*Math.PI/5
      rod(group,bronze,.047,s*.286*Math.cos(angle),s*.286*Math.sin(angle),.014,.016,true).rotation.z=Math.PI/2
    }
  }
  rod(group,timber,0,0,0,.096,.17).rotation.z=Math.PI/2
  rod(group,iron,.076,0,0,.1,.041).rotation.z=Math.PI/2
  rod(group,bronze,.1,0,0,.044,.032).rotation.z=Math.PI/2
  batch(group)
  return group
}

export { timber,ash,hide,iron,bronze,livery,axle,track,radius,place,add,box,rod,wheel }

export function chassis(template,team,shift=0,wheelRadius=radius){
  if(typeof document!=='undefined'){
    loadFinish('wood')
    loadFinish('leather')
  }
  if(!paint.has(team))paint.set(team,new T.MeshStandardMaterial({color:team,roughness:.85}))
  const root=new T.Group(),body=template.clone()
  const wheels=[],parts=[]
  body.traverse(part=>{
    if(part.name==='wheel')wheels.push(part)
    if(!part.isMesh)return
    if(part.material===livery)part.material=paint.get(team)
    const near=part.material,far=distantFinish(near),lod=levelsFor(part.geometry)
    if(part.userData.fine||far||lod)parts.push({part,near,far,lod})
  })
  body.position.z=shift
  root.add(body)
  root.userData.mount=body
  let level=0,roll=0,lastX,lastZ,lastMetres
  const at=new T.Vector3()
  function poseChassis(distance,lite,ground){
    const next=kernel.mount_detail(distance,level,lite)
    if(next!==level){
      for(const {part,near,far,lod} of parts){
        if(part.userData.fine)part.visible=next===0
        if(lod)part.geometry=lod[next]
        if(far)part.material=next===2?far:near
      }
      level=next
    }
    const {x,y,z}=root.position
    let travel=0
    if(lastX!==undefined){
      const step=Math.hypot(x-lastX,z-lastZ)
      if(step<2)travel=step
      roll=(roll+travel/wheelRadius)%(2*Math.PI)
    }
    lastX=x
    lastZ=z
    // On a globe the root above this node moves. It reports its own metres.
    const metres=root.userData.odometer
    if(metres!==undefined){
      const step=metres-(lastMetres??metres)
      if(step<2)travel=step
      roll=(roll+travel/wheelRadius)%(2*Math.PI)
      lastMetres=metres
    }
    for(const wheel of wheels)wheel.rotation.x=roll
    if(ground){
      const c=Math.cos(root.rotation.y),s=Math.sin(root.rotation.y)
      const sample=(u,v)=>ground(x+u*c+(v+shift)*s,z-u*s+(v+shift)*c)-y
      const a=sample(-track,-axle),b=sample(track,-axle),d=sample(-track,axle),e=sample(track,axle)
      const pitch=-kernel.mount_incline((d+e-a-b)/2,2*axle)
      const bank=kernel.mount_incline((b+e-a-d)*Math.cos(pitch)/2,2*track)
      body.rotation.set(pitch,0,bank)
      body.position.y=(a+b+d+e)/4
      for(const wheel of wheels){
        const p=wheel.position
        at.set(p.x,0,p.z).applyQuaternion(body.quaternion)
        p.y=wheelRadius+sample(at.x,at.z)-body.position.y-at.y
      }
    }
    return travel
  }
  return {root,body,poseChassis}
}
