import * as T from 'three'
import {person} from './people.js'

export const mountedUnits=new Set(['chariot-archer','cavalry-archer','elephant-archer'])
const materials=new Map()

function material(color,roughness=.86,metalness=0){
  const key=color+':'+roughness+':'+metalness
  if(!materials.has(key))materials.set(key,new T.MeshStandardMaterial({color,roughness,metalness}))
  return materials.get(key)
}
function mesh(geometry,color,roughness=.86,metalness=0){
  const part=new T.Mesh(geometry,material(color,roughness,metalness))
  part.castShadow=part.receiveShadow=true
  return part
}
function oval(rx,ry,rz,color,roughness,metalness){
  return mesh(new T.SphereGeometry(1,14,10).scale(rx,ry,rz),color,roughness,metalness)
}
function beam(radius,length,color,top=radius){
  return mesh(new T.CylinderGeometry(top,radius,length,9),color)
}
function box(w,h,d,color,roughness,metalness){
  return mesh(new T.BoxGeometry(w,h,d),color,roughness,metalness)
}
function add(parent,...parts){
  parent.add(...parts)
  return parent
}

function horse(team,id,scale=1){
  const coat=[0x6d4d35,0x523a2b,0x7d6345][id%3],dark=0x2f241e
  const root=new T.Group()
  root.scale.setScalar(scale)
  const body=oval(.34,.36,.82,coat);body.position.set(0,1.12,0);root.add(body)
  const neck=beam(.19,.66,coat,.25);neck.position.set(0,1.45,.62);neck.rotation.x=.42;root.add(neck)
  const head=oval(.17,.19,.34,coat);head.position.set(0,1.76,.93);head.rotation.x=.25;root.add(head)
  const muzzle=oval(.115,.11,.19,dark);muzzle.position.set(0,1.69,1.18);root.add(muzzle)
  for(const s of [-1,1]){
    const ear=mesh(new T.ConeGeometry(.055,.16,7),coat);ear.position.set(s*.11,1.98,.84);ear.rotation.z=-s*.12;root.add(ear)
    const eye=mesh(new T.SphereGeometry(.024,7,5),0x171310);eye.position.set(s*.15,1.8,1.08);root.add(eye)
  }
  const mane=box(.09,.52,.17,dark);mane.position.set(0,1.58,.53);mane.rotation.x=.42;root.add(mane)
  const tail=beam(.035,.62,dark,.06);tail.position.set(0,1.22,-.88);tail.rotation.x=.6;root.add(tail)
  const saddle=box(.46,.055,.48,team);saddle.position.set(0,1.455,-.04);root.add(saddle)
  const strap=box(.71,.055,.07,dark);strap.position.set(0,1.17,.36);root.add(strap)
  const legs=[]
  for(const [i,[x,z,phase]] of [[-.2,.57,0],[.2,.57,Math.PI],[-.2,-.57,Math.PI],[.2,-.57,0]].entries()){
    const leg=new T.Group()
    leg.position.set(x,.86,z)
    const shaft=beam(.1,.78,coat,.075);shaft.position.y=-.39;leg.add(shaft)
    const hoof=box(.14,.11,.16,dark);hoof.position.y=-.805;hoof.position.z=.012;leg.add(hoof)
    root.add(leg)
    legs.push({group:leg,phase})
  }
  root.userData.legs=legs
  return root
}

function wheels(team){
  const list=[]
  for(const s of [-1,1]){
    const wheel=new T.Group()
    wheel.position.set(s*.57,.39,-.36)
    const rim=mesh(new T.TorusGeometry(.35,.045,7,20).rotateY(Math.PI/2),0x4d3828)
    wheel.add(rim)
    const hub=beam(.07,.12,0x755a3e);hub.rotation.z=Math.PI/2;wheel.add(hub)
    for(let i=0;i<6;i++){
      const spoke=box(.035,.68,.035,0x8b6a43)
      spoke.rotation.x=i*Math.PI/6
      wheel.add(spoke)
    }
    const rimTeam=mesh(new T.TorusGeometry(.352,.015,5,20).rotateY(Math.PI/2),team,0.8)
    wheel.add(rimTeam)
    list.push(wheel)
  }
  return list
}

function chariot(team,id){
  const root=new T.Group()
  const pony=horse(team,id,.78)
  pony.position.set(0,0,1.24)
  root.add(pony)
  const wood=0x7c5a3b,dark=0x453123
  const floor=box(.92,.12,1.05,wood);floor.position.set(0,.5,-.35);root.add(floor)
  const front=box(.92,.42,.08,wood);front.position.set(0,.75,.16);root.add(front)
  for(const s of [-1,1]){
    const side=box(.07,.38,.92,wood);side.position.set(s*.43,.73,-.36);root.add(side)
    const stripe=box(.075,.085,.86,team,.82);stripe.position.set(s*.445,.83,-.36);root.add(stripe)
    const shaft=beam(.035,1.35,dark);shaft.rotation.x=Math.PI/2-.07;shaft.position.set(s*.24,.55,.9);root.add(shaft)
  }
  const axle=beam(.055,1.2,dark);axle.rotation.z=Math.PI/2;axle.position.set(0,.39,-.36);root.add(axle)
  const wheelList=wheels(team)
  for(const wheel of wheelList)root.add(wheel)
  const pole=beam(.045,1.5,dark);pole.rotation.x=Math.PI/2-.1;pole.position.set(0,1.36,-.82);root.add(pole)
  const flag=box(.36,.24,.035,team,.82);flag.position.set(0,1.28,-1.27);root.add(flag)
  root.userData.legs=pony.userData.legs
  root.userData.wheels=wheelList
  root.userData.riderSeat={y:.56,z:-.36,seated:false,scale:.94,speed:.0065,amp:.5}
  return root
}

function elephant(team,id){
  const root=new T.Group()
  const skin=[0x797a74,0x6d706b,0x85847b][id%3],dark=0x555852
  const body=oval(.64,.76,1.15,skin);body.position.set(0,1.62,0);root.add(body)
  const head=oval(.52,.57,.54,skin);head.position.set(0,1.68,1.25);root.add(head)
  for(const s of [-1,1]){
    const ear=oval(.11,.55,.46,0x686b65);ear.position.set(s*.57,1.83,1.11);ear.rotation.z=-s*.12;root.add(ear)
    const tusk=mesh(new T.ConeGeometry(.07,.55,9),0xe6dfc7,.55);tusk.position.set(s*.24,1.4,1.63);tusk.rotation.x=1.1;root.add(tusk)
    const eye=mesh(new T.SphereGeometry(.035,7,5),0x171310);eye.position.set(s*.36,1.78,1.62);root.add(eye)
  }
  const trunk=[new T.Vector3(0,1.55,1.63),new T.Vector3(0,1.18,1.86),new T.Vector3(0,.78,1.79),new T.Vector3(0,.47,1.61)]
  root.add(mesh(new T.TubeGeometry(new T.CatmullRomCurve3(trunk),12,.115,8),skin))
  const tail=beam(.04,.72,dark,.07);tail.position.set(0,1.25,-1.19);tail.rotation.x=-.35;root.add(tail)
  const legs=[]
  for(const [i,[x,z,phase]] of [[-.39,.68,0],[.39,.68,Math.PI],[-.39,-.68,Math.PI],[.39,-.68,0]].entries()){
    const leg=new T.Group()
    leg.position.set(x,1.22,z)
    const shaft=beam(.21,1.16,skin,.18);shaft.position.y=-.58;leg.add(shaft)
    const foot=box(.43,.14,.46,dark);foot.position.y=-1.15;leg.add(foot)
    root.add(leg)
    legs.push({group:leg,phase})
  }
  const howdah=box(.82,.12,.86,0x8b603b);howdah.position.set(0,2.29,-.17);root.add(howdah)
  for(const s of [-1,1]){
    const rail=box(.07,.52,.76,0x9f7448);rail.position.set(s*.39,2.56,-.17);root.add(rail)
    const cloth=box(.075,.2,.72,team,.8);cloth.position.set(s*.405,2.48,-.17);root.add(cloth)
  }
  const back=box(.8,.46,.07,0x9f7448);back.position.set(0,2.55,-.57);root.add(back)
  const banner=box(.56,.14,.03,team,.8);banner.position.set(0,2.55,-.61);root.add(banner)
  root.userData.legs=legs
  root.userData.riderSeat={y:2.34,z:-.17,seated:false,scale:.84,speed:.0042,amp:.28}
  return root
}

const builders={
  'chariot-archer':(team,id)=>chariot(team,id),
  'cavalry-archer':(team,id)=>{
    const root=horse(team,id,1.02)
    root.userData.riderSeat={y:.47,z:-.04,seated:true,scale:.96,speed:.0065,amp:.46}
    return root
  },
  'elephant-archer':(team,id)=>elephant(team,id),
}

export function mountedFigure(unit,team,id=0,epoch=3){
  if(!mountedUnits.has(unit))return null
  const wrapper=new T.Group()
  const mount=builders[unit](team,id)
  const seat=mount.userData.riderSeat
  const rider=person(true,team,id,'bow',unit,epoch)
  rider.position.set(0,seat.y,seat.z)
  rider.scale.setScalar(seat.scale)
  wrapper.userData.rider=rider
  wrapper.userData.mount=mount
  wrapper.userData.mountRadius=unit==='elephant-archer'?1.75:1.15
  wrapper.userData.seat=seat
  wrapper.userData.poseMount=(node,e,ms,moving)=>{
    const motion=node.userData.mount,seat=node.userData.seat,phase=ms*seat.speed+(Number(e.id)||0)*.61
    const swing=moving?Math.sin(phase):0
    for(const {group,phase:offset} of motion.userData.legs)
      group.rotation.x=moving?Math.sin(phase+offset)*seat.amp:0
    const bob=moving?.025*Math.sin(phase*2):0
    motion.position.y=bob
    const rider=node.userData.rider
    rider.position.y=seat.y+bob
    if(motion.userData.wheels)
      for(const wheel of motion.userData.wheels)
        wheel.rotation.x=moving?ms*.0013:0
  }
  wrapper.add(mount,rider)
  return wrapper
}
