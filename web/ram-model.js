import * as T from 'three'
import {kernel} from './kernel.js'
import {batch,variants,levelsFor} from './mount-shapes.js'
import {finish,loadFinish,distantFinish} from './mount-finishes.js'

const timber=finish('wood',0x96643d),ash=finish('wood',0xbc8a54),hide=finish('leather',0x694029)
const iron=new T.MeshStandardMaterial({color:0x57524b,metalness:.71,roughness:.48})
const bronze=new T.MeshStandardMaterial({color:0xc79554,metalness:.68,roughness:.4})
const livery=new T.MeshStandardMaterial()
const templates=new Map(),paint=new Map()
const axle=.74,track=.696,radius=.335,hinge=1.69,drop=.72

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

function carriage(heavy){
  const body=new T.Group()
  const rolling=wheel()
  // Pin the suspension to two independent transverse beams.
  for(const s of [-1,1]){
    rod(body,iron,0,radius,s*axle,.064,1.46).rotation.z=Math.PI/2
    box(body,ash,0,.45,s*axle,1.22,.14,.14)
    box(body,timber,s*.517,.54,0,.14,.173,2.17)
    box(body,ash,s*.356,hinge,0,.138,.124,2.14)
    box(body,timber,0,hinge,.64*s,1.05,.14,.155)
    for(const side of [-1,1]){
      const w=place(body,rolling.clone(),side*track,radius,s*axle)
      if(side<0)w.rotation.y=Math.PI
      box(body,timber,side*.44,1.124,s*.64,.123,1.24,.15).rotation.z=side*.128
      box(body,ash,side*.475,1.04,s*.35,.078,1.096,.088).rotation.set(s*.56,0,side*.127,'ZXY')
      box(body,iron,side*.573,.522,s*.64,.068,.216,.16)
      for(const y of [.47,.578])
        rod(body,bronze,side*.612,y,s*.64,.019,.02,true).rotation.z=Math.PI/2
      box(body,livery,side*.517,.541,s*.965,.157,.18,.146)
    }
    if(!heavy){
      // A low painted rail keeps the beam and lashings visible from above.
      box(body,timber,s*.543,.843,0,.075,.126,1.65)
      box(body,livery,s*.585,.843,0,.02,.081,1.64)
    }else{
      for(let i=0;i<5;i++)
        box(body,i===3?livery:i%2?timber:ash,s*.57,.76+i*.176,0,.066,.171,2.04)
      for(const z of [-.941,-.39,.39,.941]){
        box(body,iron,s*.612,1.11,z,.037,.897,.052)
        for(let i=0;i<5;i++)
          rod(body,bronze,s*.635,.76+i*.176,z,.015,.022,true).rotation.z=Math.PI/2
      }
      // Hide panels over plank decking, with overlapping edges and bronze rivets.
      const slope=Math.atan(.6)
      const roof=(m,z,width,y,h,fine=false)=>{
        const panel=box(body,m,s*.382,y,z,.894,h,width,fine)
        panel.rotation.z=-s*slope
      }
      roof(ash,0,2.21,1.818,.091)
      for(let i=0;i<6;i++)roof(i===1||i===4?livery:hide,-.92+i*.368,.377,1.906+.005*(i%2),.066)
      for(let i=0;i<=6;i++){
        const z=-1.098+i*.366
        roof(iron,z,.045,1.95,.036,true)
        for(let j=0;j<4;j++){
          const x=.105+j*.189
          rod(body,bronze,s*x,2.21-.6*x,z,.015,.022,true).rotation.z=-s*slope
        }
      }
      box(body,iron,s*.758,1.661,0,.067,.111,2.258)
    }
  }
  if(heavy){
    box(body,iron,0,2.16,0,.114,.088,2.29)
    for(const z of [-1.12,1.12])box(body,bronze,0,2.166,z,.126,.103,.08)
  }
  batch(body)
  return body
}

function striker(heavy){
  const beam=new T.Group()
  beam.name='beam'
  const r=heavy?.199:.154
  rod(beam,timber,0,0,0,r,2.716,false,r*.944).rotation.x=Math.PI/2
  for(const z of [-1.294,-.64,.64,1.109,1.287]){
    rod(beam,iron,0,0,z,r+.016,.098).rotation.x=Math.PI/2
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4
      rod(beam,bronze,Math.sin(a)*(r+.016),Math.cos(a)*(r+.016),z,.016,.018,true).rotation.z=-a
    }
  }
  rod(beam,iron,0,0,1.391,r+.034,.204,false,r+.068).rotation.x=Math.PI/2
  rod(beam,bronze,0,0,1.483,r+.073,.055).rotation.x=Math.PI/2
  rod(beam,iron,0,0,1.561,r+.061,.115,false,r+.012).rotation.x=Math.PI/2
  for(const z of [-.64,.64])rod(beam,iron,0,0,z,.04,.555).rotation.z=Math.PI/2
  for(const s of [-1,1]){
    box(beam,iron,s*r,0,1.127,.053,.08,.597)
  }
  batch(beam)
  return beam
}

function build(heavy){
  const body=carriage(heavy)
  body.add(striker(heavy))
  const sling=new T.Group()
  sling.name='sling'
  for(const s of [-1,1]){
    box(sling,hide,s*.238,-drop/2,0,.044,drop,.074)
    for(const y of [-.07,-drop+.08])box(sling,bronze,s*.238,y,0,.054,.041,.086,true)
  }
  batch(sling)
  for(const z of [-.64,.64])place(body,sling.clone(),0,hinge,z)
  return body
}

export function ramModel(unit,team){
  if(typeof document!=='undefined'){
    loadFinish('wood')
    loadFinish('leather')
  }
  const heavy=unit==='heavy-ram'
  if(!templates.has(heavy))templates.set(heavy,build(heavy))
  if(!paint.has(team))paint.set(team,new T.MeshStandardMaterial({color:team,roughness:.85}))
  const root=new T.Group(),body=templates.get(heavy).clone()
  const wheels=[],slings=[],parts=[]
  const beam=body.getObjectByName('beam')
  body.traverse(part=>{
    if(part.name==='wheel')wheels.push(part)
    if(part.name==='sling')slings.push(part)
    if(!part.isMesh)return
    if(part.material===livery)part.material=paint.get(team)
    const near=part.material,far=distantFinish(near),lod=levelsFor(part.geometry)
    if(part.userData.fine||far||lod)parts.push({part,near,far,lod})
  })
  // The simulation's position is towards the striking end of the chassis.
  const shift=heavy?-.78:-1.18
  body.position.z=shift
  root.add(body)
  root.userData.mount=body
  root.userData.mountRadius=1.52
  root.userData.markerZ=shift+.21
  let level=0,roll=0,lastX,lastZ
  const at=new T.Vector3()
  root.userData.poseRam=(distance,lite,elapsed,ground)=>{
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
    if(lastX!==undefined){
      const step=Math.hypot(x-lastX,z-lastZ)
      if(step<2)roll=(roll+step/radius)%(2*Math.PI)
    }
    lastX=x
    lastZ=z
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
        p.y=radius+sample(at.x,at.z)-body.position.y-at.y
      }
    }
    // A confirmed hit starts the recoil. The two parallel slings constrain
    // the log to a circular arc while keeping its long axis horizontal.
    const t=T.MathUtils.clamp(elapsed/6,0,1)
    const swing=.37*Math.cos(t*Math.PI*2)*(1-t)**2
    for(const arm of slings)arm.rotation.x=-swing
    beam.position.set(0,hinge-drop*Math.cos(swing),drop*Math.sin(swing))
  }
  root.userData.poseRam(0,false,6)
  return root
}
