import {finish,loadFinish,distantFinish} from './mount-finishes.js'
import {mountSupport} from './mount-ground.js'
import {kernel} from './kernel.js'
import {batch,sections,variants,levelsFor} from './mount-shapes.js'
import {horseBody} from './horse.js'
import {cavalryGear,tack,ride} from './cavalry-tack.js'
import {chariotBody} from './chariot.js'
import * as T from 'three'
import {person} from './people.js'

export const mountedUnits=new Set(['chariot-archer','cavalry-archer','elephant-archer'])
export const isMounted=unit=>mountedUnits.has(unit)||Object.hasOwn(cavalryGear,unit)
const materials=new Map()

function material(color,roughness=.86,metalness=0){
  const key=color+':'+roughness+':'+metalness
  if(!materials.has(key))materials.set(key,new T.MeshStandardMaterial({color,roughness,metalness}))
  return materials.get(key)
}
function mesh(geometry,color,roughness=.86,metalness=0){
  const part=new T.Mesh(geometry,color.isMaterial?color:material(color,roughness,metalness))
  part.castShadow=part.receiveShadow=true
  return part
}
function oval(rx,ry,rz,color,roughness,metalness){
  return mesh(new T.SphereGeometry(1,14,10).scale(rx,ry,rz),color,roughness,metalness)
}
function beam(radius,length,color,top=radius){
  const cylinder=n=>new T.CylinderGeometry(top,radius,length,n)
  return mesh(variants(cylinder(9),cylinder(6),cylinder(4)),color)
}
function box(w,h,d,color,roughness,metalness){
  return mesh(new T.BoxGeometry(w,h,d),color,roughness,metalness)
}

function loft(rows,color){
  return mesh(variants(sections(rows),sections(rows,10),sections(rows,6)),color)
}
function cord(points,radius,color){
  const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
  const tube=(segments,sides)=>new T.TubeGeometry(curve,segments,radius,sides)
  return mesh(variants(tube(points.length*3,6),tube(points.length+1,4),tube(points.length-1,3)),color)
}
const kit={finish,mesh,oval,beam,box,loft,cord}
function legs(root,color,heavy){
  const h=heavy?1.54:1.04,ankle=heavy?.17:.105,len=(h-ankle)/2
  for(const s of [-1,1])for(const front of [-1,1]){
    const group=new T.Group(),shin=new T.Group(),foot=new T.Group()
    group.position.set(s*(heavy?.35:.193),h,front*(heavy?.67:.535))
    group.userData.joint={front,phase:(s>0?.5:0)+(front>0?0:heavy?.25:.5),len,ankle,heavy}
    root.add(group)
    shin.position.y=-len
    foot.position.y=-len
    group.add(shin)
    shin.add(foot)
    group.add(loft(heavy?[
      [-len-.12,0,0,0],[-len,.178,.19,0],[-.44,.22,.235,-front*.04],
      [-.19,.25,.32,0],[.12,.27,.34,0],[.4,.15,.21,-front*.04],[.48,0,0,0]
    ]:[
      [-len-.064,0,0,0],[-len,.065,.076,0],[-.32,.08,.102,-front*.035],
      [-.15,.115,.149,-front*.025],[.1,.145,.2,0],[.31,.1,.15,0],[.39,0,0,0]
    ],color))
    shin.add(loft(heavy?[
      [-len-.07,.165,.17,0],[-len+.02,.18,.18,0],[-.54,.157,.16,0],
      [-.34,.174,.18,-.02],[-.14,.18,.19,-.014],[0,.18,.19,0],[.12,0,0,0]
    ]:[
      [-len-.04,.042,.05,0],[-len+.02,.057,.063,-.015],[-.35,.043,.05,-.03],
      [-.18,.047,.055,-.02],[-.04,.066,.075,0],[.05,.061,.07,0],[.09,0,0,0]
    ],color))
    foot.add(loft(heavy?[
      [-ankle,0,0,.03],[-ankle,.18,.2,.03],[-.12,.207,.223,.03],
      [-.035,.199,.21,.023],[.055,.165,.177,0],[.09,0,0,0]
    ]:[
      [-ankle,0,0,.03],[-ankle,.074,.09,.03],[-.085,.077,.094,.03],
      [-.015,.057,.066,.012],[.015,.042,.055,0],[.018,0,0,0]
    ],heavy?color:0x332a24))
    if(heavy)for(let i=-2;i<=2;i++){
      const nail=oval(.043,.047,.024,0x948b76)
      nail.position.set(.185*Math.sin(i*.47),-.117,.03+.215*Math.cos(i*.47))
      nail.rotation.y=i*.47
      nail.userData.fine=true
      foot.add(nail)
    }
  }
}

const coats=[0x6d4d35,0x523a2b,0x7d6345].map(c=>finish('coat',c))
const skins=[0x696964,0x64645f,0x747068].map(c=>finish('hide',c))
const livery=material(0x4398cc)

function horse(team,scale=1){
  const coat=coats[0]
  const root=new T.Group()
  root.scale.setScalar(scale)
  horseBody(root,team,coat,0x2f241e,kit)
  legs(root,coat,false)
  return root
}

export function stableHorse(team){
  return horse(team)
}

function chariot(team){
  const root=new T.Group()
  const pony=horse(team,.78)
  pony.position.set(0,0,1.24)
  root.add(pony)
  const wheels=chariotBody(root,team,kit)
  for(const wheel of wheels){
    wheel.userData.wheel=true
    if(!wheel.parent)root.add(wheel)
  }
  root.userData.riderSeat={y:.56,z:-.36,seated:false,scale:.94,stride:1.04}
  return root
}
function elephant(team){
  const root=new T.Group()
  const skin=skins[0],leather=finish('leather',0x42291e),trim=0xc6a267
  const body=loft([
    [-1.12,0,0,-1.62],[-1.08,.22,.33,-1.62],[-.91,.47,.58,-1.64],
    [-.64,.596,.68,-1.63],[-.31,.622,.74,-1.6],[0,.65,.748,-1.58],
    [.36,.614,.728,-1.615],[.68,.584,.7,-1.66],[.9,.46,.54,-1.75],
    [1.13,.37,.45,-1.8],[1.28,0,0,-1.83]
  ],skin)
  body.rotation.x=Math.PI/2
  root.add(body)
  root.add(loft([
    [.42,0,0,1.98],[.46,.076,.083,1.96],[.51,.077,.11,1.89],
    [.58,.08,.105,1.82],[.8,.098,.106,1.8],[1.08,.13,.14,1.84],
    [1.34,.173,.155,1.79],[1.55,.222,.21,1.69],[1.78,.245,.21,1.62],
    [1.97,.2,.16,1.59],[2.12,0,0,1.54]
  ],skin))
  root.add(loft([[1.18,0,0,1.27],[1.31,.304,.35,1.29],[1.59,.453,.46,1.31],
    [1.87,.49,.5,1.28],[2.12,.422,.4,1.23],[2.32,.29,.26,1.21],[2.38,0,0,1.21]],skin))
  for(const s of [-1,1]){
    root.add(loft([[1.29,0,0,.99,s*.5],[1.38,.053,.17,1,s*.56],
      [1.62,.083,.32,1.04,s*.6],[1.96,.135,.38,1.07,s*.535],
      [2.16,.11,.343,1.1,s*.49],[2.2,0,0,1.1,s*.42]],skin))
    const eye=oval(.037,.029,.035,0x191714)
    eye.position.set(s*.365,1.81,1.605)
    const tusk=loft([[0,.067,.067,0],[.22,.056,.055,.05],[.45,.039,.037,.046],[.68,0,0,-.064]],0xe6dfc7)
    tusk.rotation.x=1.69
    tusk.position.set(s*.221,1.46,1.58)
    tusk.rotation.z=-s*.12
    root.add(eye,tusk)
    const blanket=box(.044,.69,1.17,0x692d25)
    blanket.position.set(s*.612,1.843,-.083)
    blanket.rotation.z=s*.116
    root.add(blanket)
    for(const y of [1.523,1.578]){
      const hem=box(.047,.031,1.17,trim)
      hem.position.set(s*.653,y,-.083)
      root.add(hem)
    }
    for(const z of [-.56,.36]){
      root.add(cord([[s*.36,2.31,z],[s*.59,2.18,z],[s*.673,1.64,z],
        [s*.57,1.223,z],[s*.31,.944,z],[0,.89,z]],.031,leather))
    }
    for(const z of [-.54,.195]){
      const post=beam(.038,.57,leather)
      post.position.set(s*.38,2.56,z)
      const cap=oval(.05,.042,.05,trim,.4,.55)
      cap.position.set(s*.38,2.85,z)
      cap.userData.fine=true
      root.add(post,cap)
    }
    const panel=box(.049,.305,.7,team)
    panel.position.set(s*.382,2.502,-.17)
    root.add(panel)
    root.add(cord([[s*.38,2.76,-.55],[s*.38,2.73,-.17],[s*.38,2.76,.2]],.036,leather))
  }
  const floor=box(.86,.111,.89,0x875333)
  floor.position.set(0,2.32,-.17)
  root.add(floor)
  for(const y of [2.458,2.587,2.73]){
    const rail=box(.75,.076,.059,0x805036)
    rail.position.set(0,y,-.546)
    root.add(rail)
  }
  root.add(cord([[0,1.94,-1.034],[0,1.44,-1.148],[.063,1,-1.146],[.118,.69,-1.18]],.029,skin))
  const tuft=oval(.045,.157,.045,0x372a22)
  tuft.position.set(.118,.642,-1.18)
  root.add(tuft)
  legs(root,skin,true)
  root.userData.riderSeat={y:2.375,z:-.17,seated:false,scale:.84,stride:1.2}
  return root
}
const builders={
  'chariot-archer':chariot,
  'cavalry-archer':team=>{
    const root=horse(team,1.02)
    root.userData.riderSeat={y:.665,z:-.04,shootAngle:.88,seated:true,scale:.96,stride:1.36}
    return root
  },
  'elephant-archer':elephant,
}

for(const unit of Object.keys(cavalryGear))builders[unit]=team=>{
  const root=unit==='war-elephant'?elephant(team):builders['cavalry-archer'](team)
  tack(root,unit,team,kit)
  return root
}

const identity=new T.Matrix4()
const templates=new Map()
function instance(unit,team,id){
  // Colour changes only replace material references on the clone.
  if(!templates.has(unit)){
    const source=builders[unit](livery)
    batch(source)
    templates.set(unit,source)
  }
  const mount=templates.get(unit).clone(),legs=[],wheels=[],fine=[],variable=[],surfaces=[]
  mount.traverse(group=>{
    if(group.material===livery)group.material=material(team)
    else if(group.material===coats[0])group.material=coats[id%3]
    else if(group.material===skins[0])group.material=skins[id%3]
    // Motion belongs to the parent joint. Rigid leaf meshes never move
    // locally. Bind identity leaves only after cloning, per actor.
    if(group.isMesh&&!group.children.length){
      group.matrixAutoUpdate=false
      if(group.matrix.equals(identity)){
        group.matrixWorldAutoUpdate=false
        group.matrixWorld=group.parent.matrixWorld
      }
    }
    if(group.userData.joint){
      const shin=group.children.find(c=>c.isGroup)
      legs.push({...group.userData.joint,group,shin,foot:shin.children.find(c=>c.isGroup)})
    }
    if(group.userData.wheel)wheels.push(group)
    if(group.userData.fine)fine.push(group)
    else if(group.isMesh){
      const far=distantFinish(group.material)
      if(far)surfaces.push({group,near:group.material,far})
      const levels=levelsFor(group.geometry)
      if(levels)variable.push({group,levels})
    }
  })
  let level=0
  function selectDetail(distance,lite){
    const next=kernel.mount_detail(distance,level,lite)
    if(next===level)return
    for(const part of fine){
      part.visible=next===0
      if(part.matrixWorld!==part.parent.matrixWorld)part.matrixWorldAutoUpdate=part.visible
    }
    for(const part of variable)part.group.geometry=part.levels[next]
    for(const part of surfaces)part.group.material=next===2?part.far:part.near
    level=next
  }
  Object.assign(mount.userData,{legs,wheels,fine,selectDetail})
  return mount
}

// Symmetric links reach a planted heel on the support stroke. During swing
// the knee folds and the toe lifts. The sole remains parallel to the ground.
function stride(leg,phase,moving,bob,span,support){
  const {group,shin,foot,len,heavy,front}=leg
  const t=phase+leg.phase
  const lift=moving?kernel.hoof_lift(t):0
  const z=moving?kernel.hoof_offset(t)*span:0
  const drop=2*len+bob-support(leg,z)-lift*(heavy?.102:.142)
  const bend=front*lift*(heavy?.256:.452)
  const swing=-Math.atan2(z,drop)
  group.rotation.x=swing-bend
  shin.rotation.x=2*bend
  foot.rotation.x=-swing-bend
  shin.position.y=foot.position.y=-Math.hypot(z,drop)/(2*Math.cos(bend))
}

export function mountedFigure(unit,team,id=0,epoch=3){
  if(!isMounted(unit))return null
  const heavy=unit==='elephant-archer'||unit==='war-elephant'
  const gear=cavalryGear[unit]
  if(typeof document!=='undefined'){
    loadFinish('leather')
    loadFinish(heavy?'hide':'coat')
    if(unit==='chariot-archer')loadFinish('wood')
  }
  const wrapper=new T.Group()
  const mount=instance(unit,team,id)
  const seat=mount.userData.riderSeat
  const rider=person(true,team,id,gear??'bow',unit,epoch)
  rider.userData.shootAngle=seat.shootAngle??0
  // Only ranged units use the shot cycle and two-link grip solver.
  const shooting=gear==='musket'||unit==='persian-cavalry'
  if(shooting)rider.userData.mountedShooter=true
  if(gear==='musket')rider.userData.muzzleZ=unit==='dragoon'?.944:.826
  rider.position.set(0,seat.y,seat.z)
  rider.scale.setScalar(seat.scale)
  wrapper.userData.rider=rider
  wrapper.userData.mount=mount
  wrapper.userData.mountRadius=heavy?1.75:1.15
  wrapper.userData.seat=seat
  const scale=mount.userData.legs[0].group.parent.scale.y
  let phase=(id*.097)%1,lastX,lastZ,lastTime,travelled=false,roll=0
  const footing=mountSupport(mount)
  let settled=false,lastY,lastYaw,lastGround
  wrapper.userData.poseMount=(node,e,ms,moving,ground)=>{
    if(gear&&!shooting)ride(rider,e,ms,moving,gear,heavy)
    const motion=node.userData.mount
    const {x,y,z}=node.position
    if(!moving&&settled&&x===lastX&&y===lastY&&z===lastZ&&node.rotation.y===lastYaw&&ground===lastGround){
      lastTime=ms
      return
    }
    settled=!moving
    lastY=y
    lastYaw=node.rotation.y
    lastGround=ground
    if(moving&&lastTime!==undefined){
      let distance=Math.hypot(x-lastX,z-lastZ)
      if(distance>0)travelled=true
      // Studio previews can walk in place without moving the root.
      if(!travelled)distance=Math.max(0,ms-lastTime)*seat.stride/960
      phase=(phase+distance/seat.stride)%1
      roll=(roll+distance/.39)%(2*Math.PI)
    }
    if(!moving)travelled=false
    lastTime=ms
    lastX=x
    lastZ=z
    const bob=moving&&!motion.userData.wheels.length?.018*Math.sin(phase*4*Math.PI):0
    footing.align(node,ground)
    for(const leg of motion.userData.legs)
      stride(leg,phase,moving,bob/scale,seat.stride/scale,footing.support)
    footing.seatRider(node.userData.rider,seat,bob)
    for(const wheel of motion.userData.wheels)wheel.rotation.x=roll
  }
  wrapper.add(mount,rider)
  return wrapper
}
