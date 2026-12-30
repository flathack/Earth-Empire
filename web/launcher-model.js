import * as T from 'three'
import {kernel} from './kernel.js'
import {siegeById} from './siege.js'
import {batch,variants} from './mount-shapes.js'
import {chassis,timber,ash,hide,iron,bronze,livery,axle,track,radius,place,add,box,rod,wheel} from './siege-chassis.js'

const stone=new T.MeshStandardMaterial({color:0x958779,roughness:.96,flatShading:true})
const cord=new T.MeshStandardMaterial({color:0xb8996a,roughness:.94})
const templates=new Map()
const sides=[-1,1]
const rightAngle=Math.PI/2

function joint(parent,name,x,y,z){
  const node=place(parent,new T.Group(),x,y,z)
  node.name=name
  return node
}
function brace(parent,x,y,z,endY,endZ,width){
  const h=Math.hypot(endY-y,endZ-z)
  box(parent,ash,x,(y+endY)/2,(z+endZ)/2,width,h,width).rotation.x=Math.atan2(endZ-z,endY-y)
}
function frame(body){
  const w=wheel()
  for(const s of sides){
    rod(body,iron,0,radius,s*axle,.064,1.46).rotation.z=rightAngle
    box(body,ash,0,.45,s*axle,1.21,.145,.16)
    box(body,timber,s*.5,.56,0,.17,.18,2.24)
    box(body,livery,s*.588,.56,0,.015,.07,2.18)
    for(const end of sides){
      const hub=place(body,w.clone(),s*track,radius,end*axle)
      if(s<0)hub.rotation.y=Math.PI
      box(body,iron,s*.5,.56,end*1.013,.19,.205,.117)
      rod(body,bronze,s*.6,.56,end*1.013,.029,.03,true).rotation.z=rightAngle
    }
  }
  // Rear windlass with two handles and bound drum.
  rod(body,timber,0,.56,-.876,.069,1.52).rotation.z=rightAngle
  for(let i=-5;i<=5;i++)
    rod(body,cord,i*.026,.56,-.876,.103,.024,true).rotation.z=rightAngle
  for(const s of sides){
    rod(body,iron,s*.72,.56,-.876,.083,.061).rotation.z=rightAngle
    rod(body,ash,s*.73,.56,-.876,.025,.52).rotation.x=s*.68
  }
}

function throwingArm(body,unit){
  const tall=unit==='trebuchet',small=unit==='stone-thrower'
  const height=tall?2.12:small?.76:.85,z=tall?.12:.31
  const length=tall?1.87:small?1.21:1.55
  const stop=small?1.37:1.75,stopZ=small?.28:.15
  for(const s of sides){
    const x=s*.444
    if(tall){
      for(const end of sides){
        brace(body,x,.61,end*.97,height,z,.133)
        brace(body,x,.61,end*.43,1.39,z,.076)
      }
      box(body,timber,x,1.37,z,.144,1.59,.138)
      for(const y of [1.32,1.94])box(body,livery,x,y,z,.162,.127,.154)
    }else{
      // Braided torsion bundle and a padded crossbar to arrest the lever.
      brace(body,x,.6,z,stop,stopZ,.164)
      brace(body,x,.6,.97,stop-.1,stopZ,.116)
      box(body,livery,x,stop-.17,stopZ+.021,.18,.142,.181)
      if(!small){
        // The larger onager carries hide-faced sideboards above the axles.
        brace(body,x,.63,-.69,stop-.137,stopZ,.098)
        for(let i=0;i<3;i++)
          box(body,i===1?livery:hide,s*.553,.781+i*.124,.083,.061,.12,1.296-i*.153)
        for(const offset of [-.298,.503]){
          box(body,iron,s*.59,.907,offset,.027,.406,.054)
          for(const y of [.759,1.05])rod(body,bronze,s*.612,y,offset,.02,.025,true).rotation.z=rightAngle
        }
      }
      rod(body,cord,s*.263,height,z,.127,.33).rotation.z=rightAngle
      for(let i=0;i<10;i++){
        const a=i*Math.PI/5
        rod(body,hide,s*.263,height+.125*Math.sin(a),z+.125*Math.cos(a),.018,.33,true).rotation.z=rightAngle
      }
    }
    rod(body,iron,s*.515,height,z,.132,.093).rotation.z=rightAngle
    rod(body,bronze,s*.583,height,z,.073,.065).rotation.z=rightAngle
  }
  if(!tall){
    box(body,timber,0,stop,stopZ,1.18,.143,.169)
    box(body,hide,0,stop,stopZ,.47,.184,.226)
    for(const s of sides)box(body,cord,s*.186,stop,stopZ,.036,.201,.238)
  }
  rod(body,iron,0,height,z,.078,1.14).rotation.z=rightAngle
  const arm=joint(body,'arm',0,height,z)
  const tail=tall?.66:.112
  rod(arm,ash,0,0,(tail-length)/2,.063,length+tail,false,.106).rotation.x=rightAngle
  for(const offset of [0,-length+.17,-length*.5]){
    const r=.115+offset/length*.04
    rod(arm,iron,0,0,offset,r,.091).rotation.x=rightAngle
  }
  let cup
  if(tall){
    const weight=joint(arm,'weight',0,0,tail)
    rod(weight,iron,0,0,0,.051,.435).rotation.z=rightAngle
    for(const s of sides){
      box(weight,iron,s*.162,-.159,0,.045,.36,.069)
      box(weight,iron,s*.162,-.439,0,.048,.333,.441)
    }
    for(let i=0;i<3;i++)box(weight,timber,0,-.335-.108*i,0,.502,.104,.418)
    box(weight,stone,0,-.286,0,.43,.09,.38)
    const sling=joint(arm,'sling',0,0,-length)
    for(const s of sides)rod(sling,cord,s*.059,0,-.305,.016,.61).rotation.x=rightAngle
    cup=joint(sling,'cup',0,0,-.61)
  }else cup=joint(arm,'cup',0,.082,-length)
  const r=.16
  rod(cup,hide,0,0,0,r*.56,.117,false,r*1.31)
  rod(cup,bronze,0,.048,0,r*1.325,.024)
  payload(cup,.053+r*.71,0)
}

function payload(parent,y,z){
  const load=joint(parent,'load',0,y,z)
  const g=n=>new T.IcosahedronGeometry(.16,n)
  add(load,variants(g(2),g(1),g(0)),stone,0,0,0)
}

function ballista(body){
  box(body,timber,0,.795,0,.325,.428,.431)
  box(body,ash,0,1.018,0,.296,.183,2.29)
  box(body,iron,0,1.11,0,.072,.016,2.29)
  for(const s of sides){
    const x=.498*s
    box(body,ash,0,1.204+s*.206,.566,1.516,.115,.297)
    brace(body,x,.62,-.54,.99,.557,.096)
    box(body,timber,x,.829,.566,.152,.478,.144)
    rod(body,cord,x,1.204,.566,.115,.398)
    box(body,livery,s*.691,1.204,.566,.098,.467,.219)
    for(const y of [.918,1.489]){
      rod(body,iron,x,y,.566,.132,.06)
      box(body,bronze,x,y,.566,.291,.056,.075)
    }
    const limb=joint(body,'limb'+s,x,1.204,.566)
    rod(limb,ash,.338*s,0,0,.067,.78,false,.039).rotation.z=-s*rightAngle
    for(const u of [.225,.672])rod(limb,iron,s*u,0,0,u>.5?.049:.072,.054).rotation.z=rightAngle
    const string=joint(body,'string'+s,0,1.204,0)
    rod(string,cord,0,0,0,.014,1).rotation.z=rightAngle
  }
  const carriage=joint(body,'sled',0,1.204,0)
  box(carriage,bronze,0,-.028,-.052,.181,.113,.107)
  rod(carriage,hide,0,-.041,.152,.093,.076,false,.177)
  payload(carriage,.071,.152)
}

function build(unit){
  const body=new T.Group()
  frame(body)
  if(unit==='ballista')ballista(body)
  else throwingArm(body,unit)
  batch(body)
  return body
}

function bowPose(body){
  const sled=body.getObjectByName('sled')
  const limbs=sides.map(s=>({s,limb:body.getObjectByName('limb'+s),string:body.getObjectByName('string'+s)}))
  return pull=>{
    sled.position.z=.438-1.339*pull
    for(const {s,limb,string} of limbs){
      // A fixed length half-string constrains the limb to the moving nock.
      const dz=sled.position.z-limb.position.z
      const d=Math.hypot(.498,dz)
      const angle=Math.acos((1.22**2-d*d-.728**2)/(2*d*.728))-Math.atan2(-dz,.498)
      limb.rotation.y=s*angle
      const x=.498+.728*Math.cos(angle),z=limb.position.z-.728*Math.sin(angle)
      string.position.set(s*x/2,1.204,(z+sled.position.z)/2)
      string.rotation.y=Math.atan2(sled.position.z-z,s*x)
      string.scale.x=1.22
    }
  }
}

function leverPose(body){
  const arm=body.getObjectByName('arm'),weight=body.getObjectByName('weight')
  const sling=body.getObjectByName('sling')
  return pull=>{
    if(!weight){
      arm.rotation.x=.975-.769*pull
      return
    }
    arm.rotation.x=1.28-1.91*pull
    weight.rotation.x=-arm.rotation.x
    sling.rotation.x=.87-.903*pull-arm.rotation.x
  }
}

export function launcherModel(unit,team){
  if(!templates.has(unit))templates.set(unit,build(unit))
  const {root,body,poseChassis}=chassis(templates.get(unit),team)
  const load=body.getObjectByName('load')
  const pose=unit==='ballista'?bowPose(body):leverPose(body)
  const cycle=kernel.reload_ticks(siegeById.get(unit).interval)
  root.userData.mountRadius=1.58
  root.userData.launcherId=unit
  pose(0)
  root.userData.releasePoint=load.getWorldPosition(new T.Vector3())
  root.userData.poseLauncher=(distance,lite,elapsed,ground)=>{
    poseChassis(distance,lite,ground)
    // Only confirmed shots start the stroke. Seeking reconstructs the same
    // follow-through and windlass return without integrating frame deltas.
    const t=T.MathUtils.clamp(elapsed/cycle,0,1)
    const follow=.23*Math.sin(Math.PI*Math.min(1,t/.22))
    pose(T.MathUtils.smoothstep(t,.12,.89)-follow)
    load.visible=t>=.89
  }
  root.userData.poseLauncher(0,false,Infinity)
  return root
}
