import * as THREE from 'three'
import {kernel} from './kernel.js'
import {scenery,sceneryMesh} from './scenery.js'

const {sin, cos, PI, atan2} = Math
const riverY = -.32
const scale = kernel.mallard_scale()

// Loft elliptical cross sections along the local forward axis, with separate
// profiles for the breast, folded flight feathers, neck and bill.
function plumage() {
  const vertices=[], colors=[], indices=[]
  function loft(rows, sides=12, x=0, z=0, yaw=0) {
    const start=vertices.length/3, c=cos(yaw), s=sin(yaw)
    for(let i=0;i<rows.length;i++){
      const [along,y,width,height,tint]=rows[i]
      const color=new THREE.Color(tint)
      for(let j=0;j<sides;j++){
        const a=j*2*PI/sides, across=width*cos(a)
        vertices.push(x+across*c+along*s, y+height*sin(a), z+along*c-across*s)
        const light=.84+.16*sin(a)+.045*sin(i*7+j*4)
        colors.push(color.r*light,color.g*light,color.b*light)
        if(i>0){
          const u=start+(i-1)*sides+j, v=start+(i-1)*sides+(j+1)%sides
          indices.push(u,v,u+sides, v,v+sides,u+sides)
        }
      }
    }
  }
  function feather(x,y,z,angle,length,width,root,tip,rise=0) {
    loft([[0,y,0,0,root],[length*.28,y+rise*.35,width,.009,root],
      [length*.79,y+rise*.78,width*.71,.006,tip],[length,y+rise,0,0,tip]],6,x,z,angle)
  }
  function mesh(){
    const geo=new THREE.BufferGeometry()
    geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3))
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    const result=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.72}))
    result.castShadow=result.receiveShadow=true
    return result
  }
  return {loft,feather,mesh}
}

function mallard(drake) {
  const b=plumage(), h=plumage()
  const back=drake?0x776b59:0x67452b, breast=drake?0x803e26:0xb88955
  const side=drake?0xc6beb0:0xc39a66, crown=drake?0x0b4937:0x604329
  const cheek=drake?0x176048:0xc19761, bill=drake?0xe9b238:0xa96637
  b.loft([[-.31,.119,0,0,0x231e21],[-.219,.065,.059,.042,0x252326],
    [-.164,.052,.095,.075,back],[-.092,.04,.113,.098,side],
    [.036,.036,.12,.102,side],[.105,.035,.108,.103,breast],
    [.17,.042,.084,.085,breast],[.199,.045,.055,.062,breast],
    [.213,.047,0,0,breast]],20)
  for(const s of [-1,1]){
    for(let i=0;i<6;i++) {
      const t=i/5, highlight=i===4?0x343a81:i===5?0xeee7d6:back
      b.feather(s*(.012+t*.084),.138-t*t*.045,.084-t*.078,
        PI+s*.09,.313-.048*t,.028,back,highlight,-.027)
    }
    for(let i=0;i<6;i++) {
      b.feather(s*(.015+.009*i),.093,-.126,PI+s*(i*.053-.14),
        .17-.007*i,.014,0x3e3730,i===5?0xede8db:0x252222,.04)
    }
    if(!drake) for(let j=0;j<4;j++) for(let i=0;i<6;i++) {
      b.feather(s*(.015+j*.021),.145-j*j*.002,.07-i*.036,PI+s*.17,
        .052,.011,0xa98353,0x473224,-.008)
    }
  }
  const neck=drake?0xf9f4db:cheek
  h.loft([[-.053,.052,0,0,breast],[-.033,.052,.046,.048,breast],
    [-.015,.067,.052,.064,neck],[.004,.075,.05,.077,crown],
    [.033,.103,.059,.063,crown],[.064,.108,.055,.056,cheek],
    [.09,.104,.04,.04,cheek],[.106,.102,0,0,cheek]],18)
  h.loft([[.076,.099,.034,.017,bill],[.115,.091,.027,.014,bill],
    [.156,.084,.023,.009,bill],[.169,.084,.013,.008,0x483126],
    [.174,.084,0,0,0x392c1c]])
  for(const s of [-1,1]){
    h.loft([[.057,.118,0,0,0x19140f],[.066,.118,.008,.009,0x181616],
      [.075,.118,0,0,0x161310]],8,s*.053)
    if(!drake) h.feather(.056*s,.117,.078,PI,.074,.006,0x362213,0x261c15)
  }
  const root=b.mesh(), head=h.mesh()
  head.position.set(0,.088,.115)
  root.name=drake?'mallard-drake':'mallard-hen'
  root.scale.setScalar(scale)
  root.add(head)
  return root
}

// The curves stay clear of both the bridge and the variable banks.
function course(t,i) {
  const a=t*.089+i*.415
  return {x:-17.8+8.8*sin(a), z:(1.69+.38*i-.96*THREE.MathUtils.smoothstep(sin(a),.28,.6))*cos(a)+.09*sin(a*3+i),
    yaw:atan2(8.8*cos(a),-(1.69+.38*i)*sin(a)+.27*cos(a*3+i))}
}

function wake(count) {
  const n=20, points=[], rgba=[], faces=[]
  for(let i=0;i<count*2;i++) for(let j=0;j<=n;j++){
    const u=j/n, v=points.length/3
    for(const a of [0,1,0]) {
      points.push(0,0,0)
      rgba.push(.77,.87,.82,.51*a*(1-u)**1.35)
    }
    if(j>0) for(let k=v;k<v+2;k++) faces.push(k-3,k,k+1,k-3,k+1,k-2)
  }
  const geo=new THREE.BufferGeometry()
  const pos=new THREE.Float32BufferAttribute(points,3).setUsage(THREE.DynamicDrawUsage)
  geo.setAttribute('position',pos)
  geo.setAttribute('color',new THREE.Float32BufferAttribute(rgba,4))
  geo.setIndex(faces)
  const mesh=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({
    transparent:true,vertexColors:true,side:THREE.DoubleSide,depthWrite:false
  }))
  mesh.name='mallard-wake'
  mesh.frustumCulled=false
  function update(t) {
    for(let i=0;i<count;i++) for(let j=0;j<=n;j++){
      const u=j/n, {x,z,yaw}=course(t-u*1.9*scale,i)
      for(let side=0;side<2;side++) for(let k=0;k<3;k++){
        const w=scale*(side*2-1)*(.106+u*.318+(k-1)*(.017+u*.042)+.01*sin(t*5-u*16))
        pos.setXYZ(((2*i+side)*(n+1)+j)*3+k,
          x+w*cos(yaw),riverY+.009*scale,z-w*sin(yaw))
      }
    }
    pos.needsUpdate=true
  }
  return {mesh,update}
}

function kite() {
  const b=plumage(), red=0x9d542d, brown=0x563a27, dark=0x281f1b
  b.loft([[-.257,0,0,0,brown],[-.11,.014,.078,.073,red],
    [.04,.013,.101,.091,brown],[.17,.029,.074,.07,0xa49680],
    [.23,.051,.056,.055,0xc0ad8e],[.257,.05,.044,.036,0xc6b69b],
    [.27,.05,0,0,0xb9986e]])
  b.loft([[.245,.04,.023,.02,0xd39834],[.288,.036,.013,.014,0x473424],
    [.289,.008,0,0,dark]])
  for(let i=-6;i<=6;i++) b.feather(0,.008,-.15,PI+i*.061,
    .22+Math.abs(i)*.019,.031,red,0x713620,.026)
  const body=b.mesh()
  for(const s of [-1,1]){
    const wing=plumage()
    for(let i=0;i<17;i++){
      const t=i/16
      const x=.034+t*.687,z=.112+.073*sin(t*PI)-t*.094
      const angle=PI-s*(.14+t*t*.85)
      wing.feather(s*x,.032*sin(t*PI),z,angle,.343+.037*sin(t*PI),
        .042,t>.59?0xc6b89b:red,dark,.026-t*.071)
      wing.feather(s*x,.018+.032*sin(t*PI),z+.025,angle,.205,.048,brown,
        t>.59?0xddd4bd:0x955a33,.003)
    }
    body.add(wing.mesh())
  }
  return body
}

// Same hierarchy as the built models: the head or the wings are children.
function imported(id,joints,size=1) {
  const parts=scenery(id)
  if(!parts)return null
  const root=sceneryMesh(parts.get('body'))
  root.name=id
  root.scale.setScalar(size)
  for(const name of joints){
    const part=parts.get(name),mesh=sceneryMesh(part)
    mesh.position.copy(part.position)
    root.add(mesh)
  }
  return root
}
function importedKite() {
  const bird=imported('red-kite',['fluegell','fluegelr'])
  // The fade changes opacity, so it needs its own material.
  const paint=bird?.material.clone()
  bird?.traverse(mesh=>{mesh.material=paint})
  return bird
}

export function wildlife(scene) {
  const ducks=[true,false].map(drake=>imported(drake?'mallard-drake':'mallard-hen',['kopf'],scale)??mallard(drake))
  const bird=importedKite()??kite(), ripples=wake(ducks.length)
  bird.name='red-kite'
  const plumageParts=[bird,...bird.children]
  scene.add(...ducks,bird,ripples.mesh)
  function update(t,camera) {
    ducks.forEach((duck,i)=>{
      const {x,z,yaw}=course(t,i), beat=t*4.8+i*2
      duck.position.set(x,riverY+scale*.005*sin(beat),z)
      duck.rotation.set(.024*cos(beat),yaw,.043*sin(beat*.5),'YXZ')
      const head=duck.children[0]
      head.rotation.y=.27*sin(t*1.32+i)
      head.rotation.x=.078*sin(beat)+1.4*Math.max(0,cos(t*.53+i*3))**18
    })
    ripples.update(t)
    const a=t*.164, flap=Math.max(0,sin(t*.96))**4
    bird.position.set(-5+20*sin(a),7.4+sin(a*3)*1.3,1+14*cos(a))
    // Radial distance keeps the fade stable through camera rotations.
    // Use the main camera once, before both the reflection and colour passes.
    const opacity=camera?kernel.kite_opacity(
      2*bird.position.distanceTo(camera.position)/camera.projectionMatrix.elements[5]):1
    bird.visible=opacity>0
    if(bird.material.opacity!==opacity){
      for(const part of plumageParts){
        const mat=part.material,blend=opacity<1
        if(mat.transparent!==blend){
          mat.transparent=blend
          mat.depthWrite=!blend
          mat.needsUpdate=true
        }
        mat.opacity=opacity
        part.castShadow=!blend
      }
    }
    bird.rotation.set(-.087*cos(3*a),atan2(20*cos(a),-14*sin(a)),-.26,'YXZ')
    const angle=.109+flap*.48*sin(13*t)
    bird.children[0].rotation.z=-angle
    bird.children[1].rotation.z=angle
  }
  update(0)
  return update
}
