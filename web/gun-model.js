import * as T from 'three'
import {batch,variants} from './mount-shapes.js'
import {chassis,timber,ash,hide,iron,bronze,livery,radius,place,add,box,rod,wheel} from './siege-chassis.js'

// Local +Z points towards the target. Elevation affects the silhouette and
// muzzle origin only. The server supplies the flight duration and destination.
const designs=new Map(),templates=new Map()
function design(unit,frame,length,bore,elevation,wheelRadius,round,finish){
  designs.set(unit,{unit,frame,length,bore,elevation,wheelRadius,round,finish})
}
const steel=new T.MeshStandardMaterial({color:0x48515a,metalness:.78,roughness:.36})
const enamel=new T.MeshStandardMaterial({color:0x686b50,metalness:.32,roughness:.63})
const slate=new T.MeshStandardMaterial({color:0x485651,metalness:.44,roughness:.54})
const rubber=new T.MeshStandardMaterial({color:0x282728,roughness:.94})
const black=new T.MeshStandardMaterial({color:0x0e1010,roughness:.93})
const glass=new T.MeshStandardMaterial({color:0x325861,emissive:0x184653,metalness:.6,roughness:.17})
design('basilisk','wood',1.72,.121,.16,.53,'ball',iron)
design('serpentine','wood',2.03,.095,.115,.59,'ball',bronze)
design('culverin','wood',1.83,.073,.085,.48,'ball',iron)
design('bronze-cannon','wood',1.39,.086,.125,.51,'ball',bronze)
design('bombard','bed',1.12,.19,.54,.32,'ball',iron)
design('artillery','trail',1.97,.077,.395,.51,'shell',enamel)
design('howitzer','trail',1.47,.128,.31,.52,'shell',slate)
design('at-57','trail',1.72,.054,.052,.39,'shell',enamel)
design('at-120','trail',2.15,.079,.062,.45,'shell',slate)
design('paladin','hull',1.91,.121,.21,.38,'shell',slate)
design('colossus','hull',1.72,.154,.44,.42,'pulse',steel)
design('thor','hull',1.34,.096,.12,.34,'missile',enamel)
design('hercules','hull',1.48,.104,.18,.365,'missile',slate)

const sides=[-1,1],right=Math.PI/2
function barrel(group,d){
  const {frame,length:l,bore:r,finish,round,unit}=d
  const vintage=frame==='wood'||frame==='bed'
  // Turn the barrel in a single piece, including the flared lip, inner
  // bevel and recessed bore. The origin lies at the trunnion.
  const contour=vintage?
    [[0,-.55],[1.94,-.52],[2.1,-.44],[2.1,-.39],[1.89,-.37],[1.75,0],[1.43,l-.21],[1.67,l-.08],[1.67,l-.02],[1.54,l]]:
    [[0,-.53],[2,-.53],[2,.06],[1.72,.09],[1.28,l-.24],[1.51,l-.22],[1.51,l-.02],[1.39,l]]
  const turn=n=>new T.LatheGeometry([...contour,[1,l],[.94,l-.02],[.94,l-.4]].map(([x,y])=>new T.Vector2(x*r,y)),n).rotateX(right)
  add(group,variants(turn(32),turn(16),turn(8)),finish,0,0,0)
  const band=(z,size,w,material,fine)=>rod(group,material,0,0,z,r*size,w,fine).rotation.x=right
  band(l-.32,.97,.03,round==='pulse'?glass:black)
  if(vintage){
    band(-.58,.65,.16,bronze)
    band(-.67,.88,.08,bronze)
    for(const z of [-.31,.16,l*.51,l-.245])band(z,z<0?2:1.88-.33*z/l,.046,unit==='culverin'?steel:bronze)
    if(frame==='bed')for(let i=0;i<8;i++)band(.23+i*.08,1.82-.035*i,.032,steel,true)
    // Paired lifting handles on top of the reinforce.
    for(const s of sides){
      const h=1.61*r
      box(group,bronze,s*r*.69,h+.056,-.12,.023,.024,.21,true)
      for(const z of [-.21,-.03])box(group,bronze,s*r*.69,h,z,.024,.13,.024,true)
    }
  }else{
    box(group,finish,0,0,-.38,r*4.5,r*4.35,.43)
    band(.245,2,.29,steel)
    band(.45,1.89,.12,livery)
    if(round==='pulse'){
      for(let i=0;i<6;i++)band(.61+.143*i,1.92-i*.045,.082,i%2?steel:glass)
      for(const s of sides)box(group,slate,s*.325,0,.98,.11,.21,1.24)
    }else{
      const brake=unit!=='at-57'
      if(brake)for(let i=0;i<3;i++)band(l-.04-i*.092,1.89,.054,steel)
      for(const s of sides)rod(group,steel,s*r*1.1,-2*r,.27,.043,.95).rotation.x=right
    }
  }
}

function turret(body,d,y,z){
  const {finish,unit,bore:r,length,elevation}=d
  const pivot=place(body,new T.Group(),0,y,z)
  pivot.rotation.x=-elevation
  const slide=place(pivot,new T.Group(),0,0,0)
  slide.name='slide'
  const muzzle=place(slide,new T.Group(),0,0,length)
  muzzle.name='muzzle'
  if(d.round==='missile'){
    // A rotating drum of sealed launch canisters with upper rangefinder.
    const count=unit==='thor'?3:5
    box(slide,finish,0,0,.15,1.06,.47,.69)
    for(let i=0;i<count;i++){
      const a=i*2*Math.PI/count
      const x=.31*Math.sin(a),h=.31*Math.cos(a)
      rod(slide,steel,x,h,(length-.56)/2,r*1.52,length+.56).rotation.x=right
      for(const p of [-.38,.54,length-.11])rod(slide,finish,x,h,p,r*1.67,.15).rotation.x=right
      rod(slide,black,x,h,length,r*1.29,.012).rotation.x=right
    }
    muzzle.position.y=.31
    box(slide,livery,0,.49,.1,.44,.105,.52)
    box(slide,glass,0,.49,.37,.31,.085,.036)
  }else barrel(slide,d)
  const trunnion=d.frame==='bed'?.56:.4
  rod(pivot,iron,0,0,0,.095,trunnion*2+.18).rotation.z=right
  for(const s of sides){
    rod(pivot,bronze,s*(trunnion+.11),0,0,.064,.043,true).rotation.z=right
  }
  return body
}

function carriage(body,d){
  const {frame,wheelRadius:w,finish,unit}=d
  const bed=frame==='bed',heavy=frame==='trail'
  const cheek=bed?.56:.4
  const pivot=w+(bed?.56:heavy?.415:.39)
  for(const s of sides){
    const x=s*cheek
    const paint=heavy?finish:timber
    // Trail arms descend towards the towing eye, spreading on later guns.
    const beam=box(body,paint,x,w*.59,-.615,.16,.177,2.1)
    beam.rotation.order='YXZ'
    beam.rotation.y=s*(heavy?-.29:.285)
    beam.rotation.x=-Math.atan((w-.12)/1.94)
    const rearX=x+(heavy?.29:-.285)*s
    box(body,iron,rearX,.139,-1.59,.195,.19,.24).rotation.y=beam.rotation.y
    box(body,paint,x,w+.152,.22,.174,pivot-w-.035,.86)
    box(body,livery,x+s*.09,w+.158,.22,.027,.108,.83)
    for(const z of [-.116,.545]){
      box(body,iron,x,w+.16,z,.196,.36,.065,true)
      rod(body,bronze,x+.103*s,w+.167,z,.026,.027,true).rotation.z=right
    }
    if(heavy){
      // Angled split shield and riveted inspection hatches.
      const size=unit.startsWith('at-')?.7:.84
      const shield=place(body,new T.Group(),s*.556,pivot-.04,.51)
      shield.rotation.set(-.21,-s*.158,0)
      box(shield,finish,0,0,0,.531,size,.075)
      box(shield,livery,0,-size*.24,.042,.53,.092,.008)
      box(shield,steel,0,size*.19,.053,.27,.098,.032,true)
      for(const i of [-1,0,1])rod(shield,iron,s*.213,i*size*.34,.044,.022,.021,true).rotation.x=right
    }else{
      box(body,hide,x,w+.03,-.52,.205,.157,.21).rotation.y=beam.rotation.y
      box(body,ash,x,w+.289,.21,.168,.093,.78)
    }
  }
  box(body,heavy?steel:ash,0,w,-.21,2*cheek,.15,.152)
  if(!heavy){
    box(body,timber,0,.17,-1.53,bed?.59:.31,.102,.164)
    add(body,new T.TorusGeometry(.079,.016,6,14).rotateX(right),iron,0,.159,-1.701,true)
  }
  return turret(body,d,pivot,.21)
}

function hull(body,d){
  const {finish,wheelRadius:w,round,unit}=d
  const y=w+.35
  box(body,steel,0,w+.09,0,1.14,.42,2.08)
  box(body,finish,0,y,0,1.52,.207,2.23)
  box(body,finish,0,y-.089,1.13,1.51,.22,.28).rotation.x=-.53
  for(const s of sides){
    box(body,livery,.707*s,y+.089,0,.097,.046,2.21)
    box(body,steel,.48*s,y+.116,-.867,.304,.07,.37,true)
    for(let n=0;n<6;n++)box(body,black,.48*s,y+.153,-1.009+n*.055,.28,.018,.02,true)
    box(body,glass,.539*s,y-.049,1.276,.178,.094,.035)
    box(body,finish,.45*s,y+.29,-.16,.193,.342,1.02)
  }
  rod(body,steel,0,y+.142,-.16,.57,.17)
  rod(body,finish,0,y+.243,-.16,.533,.173)
  if(round!=='missile'){
    const tall=unit==='colossus'
    box(body,finish,0,y+.42,-.57,1.123,.429,.612)
    for(const s of sides)box(body,livery,s*.569,y+.438,-.57,.022,.103,.58)
    box(body,glass,.368,y+.676,-.61,.251,.119,.23)
    rod(body,steel,-.411,y+.902,-.763,.017,.656,true,.009)
    return turret(body,d,y+(tall?.69:.56),-.095)
  }
  return turret(body,d,y+.671,-.146)
}

function tyre(){
  const group=new T.Group()
  group.name='wheel'
  const g=n=>new T.TorusGeometry(.258,.077,8,n).rotateY(right)
  add(group,variants(g(24),g(16),g(10)),rubber,0,0,0)
  rod(group,steel,0,0,0,.207,.142).rotation.z=right
  rod(group,enamel,.08,0,0,.158,.036).rotation.z=right
  rod(group,iron,.106,0,0,.075,.039).rotation.z=right
  for(let i=0;i<24;i++){
    const a=2*Math.PI*i/24
    box(group,rubber,0,.323*Math.cos(a),.323*Math.sin(a),.106,.02,.038,true).rotation.x=a
    if(i%4===0)rod(group,steel,.103,.116*Math.cos(a),.116*Math.sin(a),.016,.02,true).rotation.z=right
  }
  return group
}

function build(d){
  const body=new T.Group(),w=d.wheelRadius
  const modern=d.frame==='hull',bed=d.frame==='bed'
  if(modern)hull(body,d)
  else carriage(body,d)
  const rim=modern||d.frame==='trail'?tyre():wheel()
  const track=bed?.82:modern?.681:.703
  for(const z of modern?[-.773,0,.773]:bed?[-.94,.28]:[.21]){
    rod(body,iron,0,w,z,.067,2*track).rotation.z=right
    for(const side of sides){
      const part=place(body,rim.clone(),side*track,w,z)
      part.scale.setScalar(w/radius)
      if(side<0)part.rotation.y=Math.PI
    }
  }
  batch(body)
  return body
}

export function gunModel(unit,team){
  const d=designs.get(unit)
  if(!d)throw new Error('Unknown field gun '+unit)
  if(!templates.has(unit))templates.set(unit,build(d))
  const {root,body,poseChassis}=chassis(templates.get(unit),team,0,d.wheelRadius)
  const slide=body.getObjectByName('slide')
  root.userData.mountRadius=1.65
  root.userData.round=d.round
  root.userData.releasePoint=body.getObjectByName('muzzle').getWorldPosition(new T.Vector3())
  root.userData.poseGun=(distance,lite,elapsed,ground)=>{
    poseChassis(distance,lite,ground)
    // A rapid stroke and a slower hydraulic return, driven by replay ticks.
    const stroke=d.round==='missile'?.048:d.frame==='wood'?.16:.26
    const kick=T.MathUtils.smoothstep(elapsed,0,.72)
    const recover=T.MathUtils.smoothstep(elapsed,.72,5.6)
    slide.position.z=-stroke*(kick-recover)
  }
  root.userData.poseGun(0,false,Infinity)
  return root
}
