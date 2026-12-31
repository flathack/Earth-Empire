import * as T from 'three'
import {ramCrew} from './ram-crew.js'
import {kernel} from './kernel.js'
import {batch} from './mount-shapes.js'
import {chassis,timber,ash,hide,iron,bronze,livery,axle,track,radius,place,box,rod,wheel} from './siege-chassis.js'

const templates=new Map(),hinge=1.69,drop=.72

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
      // Leave a slot in the middle board for the sliding cross-shaft.
      for(let i=0;i<5;i++){
        if(i===2){
          for(const z of [-.68,.68])box(body,ash,s*.57,1.112,z,.066,.171,.68)
        }else box(body,i===3?livery:i%2?timber:ash,s*.57,.76+i*.176,0,.066,.171,2.04)
      }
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
  // The grips and through-pin move with the log, independently of the chassis.
  rod(beam,iron,0,.11,0,.033,1.7).rotation.z=Math.PI/2
  for(const s of [-1,1]){
    rod(beam,ash,s*.82,.11,0,.035,1.26).rotation.x=Math.PI/2
    for(const z of [-.58,0,.58])rod(beam,iron,s*.82,.11,z,.043,.071).rotation.x=Math.PI/2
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
  const heavy=unit==='heavy-ram'
  if(!templates.has(heavy))templates.set(heavy,build(heavy))
  // The simulation's position is towards the striking end of the chassis.
  const shift=heavy?-.78:-1.18
  const {root,body,poseChassis}=chassis(templates.get(heavy),team,shift)
  root.userData.mountRadius=1.76
  root.userData.markerZ=shift+.21
  root.userData.barHeight=heavy?2.65:2.35
  const beam=body.getObjectByName('beam')
  const slings=body.children.filter(p=>p.name==='sling')
  const operators=ramCrew(body,team,heavy)
  let stride=0,effort=0
  root.userData.poseRam=(distance,lite,elapsed,ground,dt=1/60)=>{
    const travel=poseChassis(distance,lite,ground)
    stride=kernel.ram_stride(stride,travel)
    effort=kernel.ram_effort(effort,travel,dt)
    // A confirmed hit starts the recoil. The two parallel slings constrain
    // the log to a circular arc while keeping its long axis horizontal.
    const swing=kernel.ram_swing(elapsed)
    for(const arm of slings)arm.rotation.x=-swing
    beam.position.set(0,hinge-drop*Math.cos(swing),drop*Math.sin(swing))
    operators(distance,lite,stride,effort,beam.position.y,beam.position.z)
  }
  root.userData.poseRam(0,false,6)
  return root
}
