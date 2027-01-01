import * as T from 'three'
import {scenery,sceneryMesh} from './scenery.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {radius,box,rod,add,ash,timber,iron,bronze,hide} from './siege-chassis.js'

// One draw per moving fragment. Bake the hardware colours into each shared
// fragment, rather than holding the live rig or allocating materials per loss.
const templates=new Map()
const finish=new T.MeshStandardMaterial({vertexColors:true,roughness:.79})
function fragment(name,shape){
  const group=new T.Group()
  shape(group)
  const parts=group.children.map(p=>{
    p.updateMatrix()
    const g=p.geometry.applyMatrix4(p.matrix)
    const color=p.material.color.clone().multiplyScalar(.77)
    const count=g.attributes.position.count,colors=new Float32Array(count*3)
    for(let i=0;i<count;i++)color.toArray(colors,3*i)
    g.setAttribute('color',new T.BufferAttribute(colors,3))
    return g
  })
  const geometry=mergeGeometries(parts)
  geometry.computeBoundingBox()
  const part=new T.Mesh(geometry,finish)
  part.name=name
  part.castShadow=part.receiveShadow=true
  return part
}

const sides=[-1,1],halfPi=Math.PI/2
function imported(heavy){
  const parts=scenery(heavy?'wreck-heavy-ram':'wreck-ram')
  if(!parts)return null
  const piece=(name,label=name)=>{
    const mesh=sceneryMesh(parts.get(name),1)
    mesh.geometry.computeBoundingBox()
    mesh.name=label
    return mesh
  }
  return {rim:piece('rim'),logs:[piece('ramtail','ram-tail'),piece('ramhead','ram-head')],rail:piece('rail'),
    plank:piece('stanchion'),panel:heavy&&piece('roof'),slat:piece('slat'),chip:piece('splinter')}
}
function build(heavy){
  const r=heavy?.199:.154
  const rim=fragment('rim',g=>{
    // A broken felloe leaves the two snapped spokes exposed.
    for(const [m,size,thickness] of [[timber,radius-.05,.049],[iron,radius-.016,.016]]){
      const hoop=new T.TorusGeometry(size,thickness,5,18,Math.PI*1.65)
      add(g,hoop.rotateY(halfPi),m,0,0,0)
    }
    for(let i=0;i<10;i++){
      const a=i*Math.PI/5,len=i===9?.12:.282
      box(g,ash,0,Math.sin(a)*len/2,-Math.cos(a)*len/2,.048,.045,len).rotation.x=a
    }
    rod(g,timber,0,0,0,.096,.17,true).rotation.z=halfPi
    rod(g,iron,.076,0,0,.1,.041,true).rotation.z=halfPi
    rod(g,bronze,.1,0,0,.044,.032,true).rotation.z=halfPi
  })
  const logs=sides.map(s=>fragment(s>0?'ram-head':'ram-tail',g=>{
    // Matching ragged end grain at the central fracture.
    const log=new T.CylinderGeometry(r,r,1.358,16).rotateX(halfPi)
    const pos=log.attributes.position
    for(let i=0;i<pos.count;i++)if(pos.getZ(i)*s<0){
      const angle=Math.atan2(pos.getY(i),pos.getX(i))
      pos.setZ(i,pos.getZ(i)+.079*Math.sin(angle*7+.47)+.043*Math.cos(angle*5))
    }
    log.computeVertexNormals()
    add(g,log,timber,0,0,0)
    const ring=(m,z,size,len)=>rod(g,m,0,0,z-s*.679,size,len).rotation.x=halfPi
    for(const z of [.64,1.287])ring(iron,s*z,r+.016,.098)
    if(s>0){
      ring(iron,1.109,r+.016,.098)
      ring(iron,1.391,r+.045,.204)
      ring(bronze,1.483,r+.073,.055)
      ring(iron,1.561,r+.024,.115)
      for(const side of sides)box(g,iron,side*r,0,.448,.053,.08,.597)
    }
  }))
  const rail=fragment('rail',g=>{
    box(g,timber,0,0,0,.14,.173,2.17)
    for(const s of sides){
      box(g,iron,0,0,s*.64,.168,.216,.16)
      rod(g,bronze,0,.11,s*.64,.027,.02,true)
    }
  })
  const plank=fragment('stanchion',g=>{
    box(g,timber,0,0,0,.123,1.24,.15)
    box(g,iron,0,-.496,0,.136,.096,.162)
  })
  const panel=heavy&&fragment('roof',g=>{
    box(g,ash,0,0,0,.894,.091,2.21)
    for(let i=0;i<6;i++)box(g,hide,0,.09,-.92+i*.368,.88,.066,.358)
    for(const z of [-1.06,0,1.06])box(g,iron,0,.126,z,.88,.036,.043)
  })
  const slat=fragment('slat',g=>{
    box(g,ash,0,0,0,.082,.14,2.04)
    for(const z of [-.8,.8])box(g,iron,0,0,z,.092,.153,.049)
  })
  const chip=fragment('splinter',g=>rod(g,ash,0,0,0,.035,.275,true,.004))
  return {rim,logs,rail,plank,panel,slat,chip}
}

// Paths are sampled from absolute playback time. No mutable integrator,
// random state or frame history is involved when scrubbing a replay.
export function ramWreck(node){
  const body=node.userData.mount,beam=body.getObjectByName('beam')
  const heavy=node.userData.unit==='heavy-ram'||body.position.z > -1
  const key=(scenery(heavy?'wreck-heavy-ram':'wreck-ram')?'imported-':'')+heavy
  if(!templates.has(key))templates.set(key,imported(heavy)??build(heavy))
  const {rim,logs,rail,plank,panel,slat,chip}=templates.get(key)
  const root=new T.Group(),pieces=[]
  root.name='ram-wreck'
  root.position.copy(body.position)
  root.quaternion.copy(body.quaternion)
  const id=node.userData.id??0
  function toss(proto,x,y,z,dx,dz,rotation,lift=0,delay=0,stack=0,start){
    const part=proto.clone()
    root.add(part)
    const from=start?.clone()??new T.Quaternion()
    const to=new T.Quaternion().setFromEuler(new T.Euler(...rotation,'YXZ'))
    const bounds=proto.geometry.boundingBox.clone().applyMatrix4(new T.Matrix4().makeRotationFromQuaternion(to))
    const floor=stack-bounds.min.y
    const flight=(lift+Math.sqrt(lift*lift+19.62*Math.max(.015,y-floor)))/9.81
    pieces.push({part,x,y,z,dx,dz,from,to,delay,lift,flight,floor})
  }
  for(const w of body.children.filter(p=>p.name==='wheel')){
    const {x,y,z}=w.position,s=Math.sign(x),a=Math.sign(z)
    toss(rim,x,y,z,s*(a>0?.68:.47),a*.49,[0,.64*a,s*halfPi],1.22,.025,0,w.quaternion)
  }
  for(const [i,s] of sides.entries()){
    toss(logs[i],0,beam.position.y,beam.position.z+s*.679,s*.23,s*.28,[0,.29*s,-.22*s],0,.055)
    toss(rail,s*.517,.54,0,s*.14,s*.18,[0,.23*s,.32*s],0,.09)
    toss(slat,s*.543,.843,0,s*.44,-s*.27,[0,-.36*s,halfPi],.45,.07,.07)
    toss(slat,s*.356,1.69,0,s*.36,s*.25,[0,.33*s,.08],.2,.03,.19)
    for(const a of sides){
      const initial=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),s*.128)
      toss(plank,s*.44,1.124,a*.64,s*.48,a*.29,[0,.49*a,-s*halfPi],.41,.03,.105,initial)
    }
    if(panel){
      const initial=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),-s*Math.atan(.6))
      toss(panel,s*.382,1.818,0,s*.47,-s*.24,[0,-s*.21,s*.31],.26,.025,.225,initial)
    }
  }
  for(let i=0;i<10;i++){
    const a=2.4*i+id*.53,r=.57+(i%4)*.31
    toss(chip,.1*Math.cos(a),beam.position.y,beam.position.z+.13*Math.sin(a),
      r*Math.cos(a),r*Math.sin(a),[halfPi,a+.43,0],1.2+(i%3)*.51,i*.008)
  }
  const rest=Math.max(...pieces.map(p=>p.delay+p.flight+.16))
  let settled=false
  function pose(seconds){
    if(settled&&seconds>=rest)return
    settled=seconds>=rest
    for(const p of pieces){
      const t=Math.max(0,seconds-p.delay),f=Math.min(1,t/p.flight)
      const bounce=T.MathUtils.clamp((t-p.flight)/.16,0,1)
      const travel=f+.12*bounce*(2-bounce)
      const y=f<1?p.y+p.lift*t-4.905*t*t:p.floor+.16*bounce*(1-bounce)
      p.part.position.set(p.x+p.dx*travel,y,p.z+p.dz*travel)
      p.part.quaternion.slerpQuaternions(p.from,p.to,f)
    }
  }
  pose(0)
  return {root,pose}
}
