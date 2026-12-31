import * as T from 'three'
import {batch} from './mount-shapes.js'
import {chassis,timber,ash,hide,iron,bronze,livery,axle,track,radius,place,box,rod,wheel} from './siege-chassis.js'

const templates=new Map()
// Sized for 1.73 m soldiers inside both bays and a 3.44 m wall crest.
const hingeZ=.93,span=1.68,eye=1.38,pulleyY=1.98,pulleyZ=.78,wallCrest=3.48
const sides=[-1,1]

function carriage(body,deck,heavy){
  const rolling=wheel()
  for(const s of sides){
    rod(body,iron,0,radius,s*axle,.064,1.48).rotation.z=Math.PI/2
    box(body,timber,0,.443,s*axle,1.2,.15,.15)
    box(body,ash,s*.50,.545,0,.16,.17,2.1)
    for(const side of sides){
      const hub=place(body,rolling.clone(),side*track,radius,s*axle)
      if(side<0)hub.rotation.y=Math.PI
      box(body,iron,side*.5,.544,s*.92,.17,.19,.09)
    }
  }
  const height=deck-.63
  // The ladder ends in an open hatch at the back of the fighting platform.
  for(let i=0;i<10;i++){
    const z=(i-4.5)*.178
    box(body,i%3?timber:ash,0,.645,z,1.11,.064,.175)
    if(i<3){
      for(const s of sides)box(body,ash,s*.44,deck-.047,z,.23,.09,.175)
    }else box(body,i%3?ash:timber,0,deck-.047,z,1.11,.09,.175)
  }
  const frontPlanks=7
  const frontSpan=deck-.84
  for(let i=0;i<frontPlanks;i++)
    box(body,i===frontPlanks-2?livery:timber,0,.76+(i+.5)*frontSpan/frontPlanks,.793,1.08,frontSpan/frontPlanks-.006,.081)
  const ladderTilt=.11
  for(const s of sides){
    box(body,ash,s*.27,.645+height/2,-.57,.065,height+.13,.066).rotation.x=ladderTilt
    box(body,timber,s*.505,deck-.129,0,.12,.146,1.91)
    box(body,timber,s*.505,.645+height/2,0,.11,.12,1.68)
    for(const end of sides){
      box(body,timber,s*.503,deck/2+.306,end*.782,.134,height+.093,.148)
      for(const y of [.751,deck-.244]){
        box(body,iron,s*.503,y,end*.782,.156,.097,.167)
        rod(body,bronze,s*.591,y,end*.782,.027,.039,true).rotation.z=Math.PI/2
      }
    }
    // Two stacked cross-braced bays keep diagonal angles near 45 degrees.
    const bayRise=(height-.23)/2,run=1.49
    for(let bay=0;bay<2;bay++){
      const mid=.745+(bay+.5)*bayRise
      for(const end of sides){
        box(body,ash,s*(end===1?.49:.41),mid,0,.082,Math.hypot(run,bayRise),.099)
          .rotation.x=end*Math.atan2(run,bayRise)
      }
    }
    if(heavy){
      // Alternating overlaps on the hide sheathing, with metal edge straps.
      const bands=6,bandH=(height-.23)/bands
      for(let i=0;i<bands;i++)
        box(body,i===bands-3?livery:hide,s*(.579+(i%2)*.011),.71+(i+.5)*bandH,0,.051,bandH+.007,1.677)
      for(const z of [-.786,0,.786]){
        box(body,iron,s*.625,deck/2+.274,z,.04,height-.20,.069)
        for(let i=0;i<bands;i+=2)
          rod(body,bronze,s*.649,.71+(i+.5)*bandH,z,.019,.016,true).rotation.z=Math.PI/2
      }
    }
  }
  // Ten timber treads give ~28-29 cm rise per step for adult soldiers.
  for(let i=1;i<=10;i++){
    const offset=height*i/11
    box(body,ash,0,.645+offset,-.57+(offset-height/2)*Math.tan(ladderTilt),.568,.048,.058)
  }
}

function gallery(body,deck,heavy){
  for(const s of sides){
    for(const z of [-.78,.78]){
      box(body,ash,s*.502,deck+1.06,z,.124,2.14,.125)
      box(body,iron,s*.502,deck+2.02,z,.145,.16,.147)
      rod(body,bronze,s*.58,deck+2.02,z,.031,.034,true).rotation.z=Math.PI/2
    }
    // Chest-high side parapets with raised ends and embrasures for adult fighters.
    for(let i=0;i<9;i++){
      const tall=i<2||i>6||i===4
      const h=tall?1.28:1.04
      box(body,i===4?livery:i%2?ash:timber,s*.582,deck+h/2,(i-4)*.19,.069,h,.186)
    }
    for(const y of [.14,.90]){
      box(body,y<.5?iron:livery,s*.627,deck+y,0,.035,.086,1.73)
      for(let j=-4;j<=4;j++)
        rod(body,bronze,s*.65,deck+y,j*.19,.017,.019,true).rotation.z=Math.PI/2
    }
    // The hoist lines run over paired bronze sheaves above standing headroom.
    rod(body,bronze,s*.406,deck+pulleyY,pulleyZ,.079,.065).rotation.z=Math.PI/2
    rod(body,iron,s*.45,deck+pulleyY,pulleyZ,.026,.186).rotation.z=Math.PI/2
    if(heavy){
      const slope=Math.atan(.52)
      box(body,timber,s*.356,deck+2.21,-.105,.815,.09,1.765).rotation.z=-s*slope
      for(let i=0;i<7;i++){
        const z=(i-3)*.25-.105
        box(body,i===1||i===5?livery:hide,s*.377,deck+2.278+(i%2)*.006,z,.84,.062,.255).rotation.z=-s*slope
        for(const x of [.09,.64])
          rod(body,bronze,s*x,deck+2.524-x*.52,z,.021,.022,true).rotation.z=-s*slope
      }
      box(body,iron,s*.735,deck+2.07,-.105,.06,.122,1.78)
    }else{
      box(body,timber,s*.5,deck+2.08,0,.104,.082,1.79)
    }
  }
  for(const y of [.42,.92])box(body,timber,0,deck+y,-.8,1.07,.108,.085)
  if(heavy)box(body,iron,0,deck+2.47,-.105,.098,.077,1.8)
  rod(body,iron,0,deck,hingeZ,.047,1.175).rotation.z=Math.PI/2
}

function winch(body,deck){
  const drum=place(body,new T.Group(),0,deck+pulleyY,-.78)
  drum.name='tower-winch'
  rod(drum,timber,0,0,0,.065,1.3).rotation.z=Math.PI/2
  for(const s of sides){
    box(body,hide,s*.406,deck+pulleyY+.078,0,.028,.028,1.56)
    rod(drum,hide,s*.406,0,0,.08,.105).rotation.z=Math.PI/2
    box(drum,iron,s*.651,0,0,.039,.043,.427)
    box(drum,ash,s*.708,0,s*.188,.134,.05,.052)
  }
}

function drawbridge(body,deck){
  const bridge=place(body,new T.Group(),0,deck,hingeZ)
  bridge.name='tower-bridge'
  for(let i=0;i<9;i++)
    box(bridge,i%2?ash:timber,0,0,(i+.5)*span/9,.866,.067,span/9-.004)
  for(const s of sides){
    box(bridge,iron,s*.327,-.056,span/2,.073,.052,span)
    for(let i=0;i<9;i++)
      rod(bridge,bronze,s*.327,.035,(i+.5)*span/9,.017,.014,true)
    rod(bridge,bronze,s*.41,.04,eye,.043,.063).rotation.z=Math.PI/2
    rod(bridge,iron,s*.314,0,0,.073,.21).rotation.z=Math.PI/2
  }
  box(bridge,iron,0,.002,span-.02,.882,.076,.057)
  // Group the moving cable separately so batching cannot bake its transform.
  for(const s of sides){
    const line=place(body,new T.Group(),s*.406,deck+pulleyY,pulleyZ)
    line.name='tower-line'
    rod(line,hide,0,.5,0,.019,1)
  }
}

function build(heavy,deck){
  const body=new T.Group()
  carriage(body,deck,heavy)
  gallery(body,deck,heavy)
  winch(body,deck)
  drawbridge(body,deck)
  batch(body)
  return body
}

export function siegeTowerModel(unit,team){
  const heavy=unit==='heavy-siege-tower',deck=heavy?3.82:3.66
  if(!templates.has(heavy))templates.set(heavy,build(heavy,deck))
  const {root,body,poseChassis}=chassis(templates.get(heavy),team,-.48)
  root.userData.mountRadius=1.43
  root.userData.markerZ=body.position.z
  root.userData.barHeight=heavy?6.75:6.15
  const bridge=body.getObjectByName('tower-bridge')
  const drum=body.getObjectByName('tower-winch')
  const lines=body.children.filter(n=>n.name==='tower-line')
  // Leave the tip resting just over the 3.44 m battlements of a level wall.
  const lowered=Math.asin((deck-wallCrest)/span)
  let progress=0
  root.userData.poseTower=(distance,lite,ground,dt=1/60,deployed=false)=>{
    poseChassis(distance,lite,ground)
    progress=T.MathUtils.clamp(progress+(deployed?1:-1)*Math.max(dt,0)/.68,0,1)
    const angle=T.MathUtils.lerp(-Math.PI/2,lowered,T.MathUtils.smoothstep(progress,0,1))
    bridge.rotation.x=angle
    const dy=.04*Math.cos(angle)-eye*Math.sin(angle)-pulleyY
    const dz=hingeZ-pulleyZ+.04*Math.sin(angle)+eye*Math.cos(angle)
    const length=Math.hypot(dy,dz)
    drum.rotation.x=(length-Math.hypot(eye-pulleyY,hingeZ-pulleyZ-.04))/.08
    for(const line of lines){
      line.scale.y=length
      line.rotation.x=Math.atan2(dz,dy)
    }
  }
  root.userData.poseTower(0,false)
  return root
}
