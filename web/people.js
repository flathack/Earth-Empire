import * as T from 'three'
import {outfit,uniform,shield,weapon} from './equipment.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// Cross-sections in metres along a local vertical axis. Each mesh pivots at
// its proximal joint. Limb, tunic and head profiles have separate proportions.
const cloth=new T.MeshStandardMaterial({roughness:.93,vertexColors:true,side:T.DoubleSide})
const people=new Map()
function makeParts(){
  const parts=[]
  function profile(color,sections,n=12,folds=0){
    const xyz=[],rgb=[],indices=[]
    const base=new T.Color(color)
    for(const [j,[height,rx,rz,x=0,z=0]] of sections.entries()){
      for(let i=0;i<n;i++){
        const angle=i*2*Math.PI/n
        const fold=folds*Math.sin(7*angle+j*.16)
        xyz.push(x+rx*(1+fold)*Math.sin(angle),height,z+rz*(1+fold)*Math.cos(angle))
        const f=1+fold*2-.08*Math.cos(3*angle+j*.4)
        rgb.push(base.r*f,base.g*f,base.b*f)
        const a=j*n+i,b=j*n+(i+1)%n
        if(j)indices.push(a-n,b-n,b,a-n,b,a)
      }
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    geo.setIndex(indices);geo.computeVertexNormals()
    parts.push(geo)
  }
  function finish(){
    const node=new T.Mesh(mergeGeometries(parts),cloth)
    node.castShadow=node.receiveShadow=true
    return node
  }
  return {profile,finish}
}

export function person(soldier,team,id,gear='spear',unit=''){
  const key=[soldier,team,id%3,gear,unit].join('-')
  if(people.has(key))return people.get(key).clone()
  const root=new T.Group()
  const style=outfit(gear,unit,team)
  const ranged=soldier&&style.ranged
  root.userData={gear:soldier?gear:null,ranged}
  const linen=[0xab9270,0x927752,0xccc0a0][id%3]
  const skin=[0xad7754,0xc58a63,0x935e40][id%3], leather=0x503321
  const hair=[0x30231c,0x472e1c,0x251d18][id%3]
  const bronze=0x8e613b
  const torso=makeParts(),shape=torso.profile
  shape(soldier?style.coat:linen,[
    [ranged?.817:.65,.205,.152],[ranged?.846:.68,.207,.152],[.86,.181,.135],[1.04,.158,.113],
    [1.19,.196,.137],[1.32,.206,.132],[1.39,.214,.108],[1.44,.125,.088],[1.45,.063,.071]
  ],28,.065)
  if(!ranged)shape(team,[[.655,.211,.157],[.687,.212,.157]],28,.065)
  shape(leather,[[.974,.178,.134],[1.04,.169,.128]])
  shape(bronze,[[.981,.035,.01,0,.136],[1.029,.035,.01,0,.133]],8)
  shape(skin,[[1.395,.073,.075],[1.535,.064,.071]])
  shape(skin,[
    [1.485,.036,.059,0,.043],[1.516,.074,.094,0,.016],[1.578,.092,.104],
    [1.637,.095,.105,0,-.006],[1.707,.081,.095,0,-.012],[1.743,.01,.004]
  ],16)
  shape(skin,[[1.565,.018,.016,0,.105],[1.581,.017,.024,0,.108],[1.622,.01,.007,0,.098]],8)
  for(const s of [-1,1]){
    shape(hair,[[1.597,.015,.006,s*.041,.091],[1.607,.021,.005,s*.041,.092]],8)
    shape(skin,[[1.541,.008,.013,s*.095],[1.59,.015,.024,s*.094],[1.61,.004,.014,s*.09]],8)
  }
  shape(hair,[[1.535,.084,.063,0,-.05],[1.63,.105,.094,0,-.025],[1.682,.098,.124,0,-.008],[1.739,.066,.076],[1.76,0,0]],20,.052)
  if(id%3!==1)shape(hair,[[1.47,.033,.039,0,.059],[1.51,.074,.066,0,.04],[1.55,.085,.064,0,.032]],12)
  if(soldier)uniform(shape,style,gear,unit,team)
  for(const s of [-1,1]){
    const thigh=makeParts(),calf=makeParts()
    thigh.profile(soldier?style.pants:0x604733,[[-.44,.061,.064],[-.35,.067,.078],[-.2,.085,.092],[0,.092,.11]])
    calf.profile(ranged?style.pants:skin,[[-.39,.04,.05],[-.26,.051,.056,0,-.012],[-.14,.067,.074,0,-.018],[.027,.058,.068]])
    calf.profile(soldier?style.boots:leather,[[-.4,.051,.056],[-.255,.059,.069,0,-.01]])
    if(soldier&&(ranged||style.plated)){
      calf.profile(style.plated?0x64666a:style.boots,[[-.298,.062,.071,0,-.01],[-.119,.077,.081,0,-.012]])
    }
    calf.profile(0x35261b,[[-.455,.066,.135,0,.05],[-.418,.07,.137,0,.05],[-.38,.054,.084,0,.018],[-.347,.045,.045]])
    const leg=thigh.finish(),shin=calf.finish()
    leg.position.set(s*.098,.89,0);shin.position.y=-.435;leg.add(shin);root.add(leg)
  }
  const body=torso.finish()
  body.geometry.translate(0,-.96,0)
  body.position.y=.96
  root.add(body)
  for(const s of [-1,1]){
    const arm=makeParts(),forearm=makeParts()
    arm.profile(ranged?style.sleeve:skin,[[-.326,.048,.048],[-.18,.06,.065],[0,.061,.064]])
    arm.profile(soldier?style.sleeve:linen,[[-.199,.073,.08],[-.063,.084,.088],[.036,.066,.074],[.064,.015,.017]],16,.055)
    arm.profile(team,[[-.202,.074,.085],[-.17,.08,.086]],16,.045)
    forearm.profile(skin,[[-.388,.027,.035],[-.323,.042,.054],[-.26,.032,.038],[-.092,.056,.055],[.03,.047,.05]])
    forearm.profile(leather,[[-.265,.037,.043],[-.22,.044,.052]])
    if(ranged||soldier&&style.plated){
      forearm.profile(ranged?style.sleeve:0x66696c,[[-.27,.048,.052],[-.11,.064,.065],[.035,.051,.053]])
      if(style.futuristic||style.plated)arm.profile(style.futuristic?style.coat:0x7d7e76,
        [[-.109,.091,.096],[-.035,.096,.103],[.049,.077,.082],[.081,.013,.018]],16)
    }
    const upper=arm.finish(),lower=forearm.finish()
    upper.position.set(s*.219,.4,0);upper.rotation.z=s*.12
    lower.position.y=-.296;upper.add(lower);body.add(upper)
    if(soldier){
      const kit=makeParts()
      if(s>0)weapon(kit.profile,gear,unit,team)
      else if(!shield(kit.profile,gear,team))continue
      const tool=kit.finish()
      tool.position.set(0,-.329,0);lower.add(tool)
    }
  }
  people.set(key,root)
  return root.clone()
}

// Analytic two-link solution in torso space. Target the grip and forward
// stock independently so neither hand leaves the gun when the barrel tilts.
const down=new T.Vector3(0,-1,0), xAxis=new T.Vector3(1,0,0)
const direction=new T.Vector3(), pole=new T.Vector3(), elbow=new T.Vector3()
const hand=new T.Vector3(), inverse=new T.Quaternion()
function aim(upper,side,tilt,recoil){
  const fore=upper.children[0]
  const along=side<0?.248:0
  hand.set(.095,.29-along*Math.sin(tilt),.25+along*Math.cos(tilt)-recoil)
  direction.subVectors(hand,upper.position)
  const length=direction.length()
  direction.normalize()
  const proj=(.296**2-.329**2+length**2)/(2*length)
  pole.set(side*.41,-1,-.38)
  pole.addScaledVector(direction,-pole.dot(direction)).normalize()
  elbow.copy(direction).multiplyScalar(proj).addScaledVector(pole,Math.sqrt(Math.max(0,.296**2-proj**2)))
  upper.quaternion.setFromUnitVectors(down,elbow.normalize())
  inverse.copy(upper.quaternion).invert()
  direction.subVectors(hand,upper.position).applyQuaternion(inverse).sub(fore.position).normalize()
  fore.quaternion.setFromUnitVectors(down,direction)
  if(side>0){
    inverse.multiplyQuaternions(upper.quaternion,fore.quaternion).invert()
    fore.children[0].quaternion.setFromAxisAngle(xAxis,Math.PI/2+tilt).premultiply(inverse)
  }
}

export function pose(node,e,ms,moving){
  const [left,right,body]=node.children
  const phase=ms*.014+e.id
  const firing=(e.order?.type==='attack'||e.order?.engage&&e.order.target)&&!moving
  const {gear,ranged}=node.userData
  const strike=firing?Math.max(0,Math.sin(ms*.00628))**5:0
  const labor=!moving&&['gather','build','repair'].includes(e.order?.type)
  const bend=labor?.23+.21*Math.cos(ms*.007):strike*.17
  body.rotation.x=ranged?-.035*strike:bend
  for(const [i,leg] of [left,right].entries()){
    const s=i?1:-1,step=moving?s*Math.sin(phase):0
    leg.rotation.x=step*.48
    leg.children[0].rotation.x=moving?Math.max(0,s*Math.cos(phase))*.84:0
    const arm=body.children[i],fore=arm.children[0]
    if(ranged){
      const tilt=firing?(gear==='mortar'?-.48:-.06*strike):.34+.052*Math.sin(phase)*(moving?1:0)
      aim(arm,s,tilt,strike*.061)
      continue
    }
    arm.rotation.x=-step*.27-(labor?bend*1.6:.08)-strike*.48
    fore.rotation.x=gear?-1.5:-.16-bend
    if(fore.children.length){
      const tool=fore.children[0]
      const polearm=gear==='spear'||gear==='pike'||gear==='halberd'
      const swing=gear==='bow'?.16:gear==='javelin'?strike*1.65:polearm?strike*1.45:-.45+strike*2.12
      tool.rotation.x=-fore.rotation.x-arm.rotation.x-bend+(i?swing:Math.PI/2)
    }
  }
}
