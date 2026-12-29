import * as T from 'three'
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

export function person(soldier,team,id){
  const key=[soldier,team,id%3].join('-')
  if(people.has(key))return people.get(key).clone()
  const root=new T.Group()
  const linen=[0xab9270,0x927752,0xccc0a0][id%3]
  const skin=[0xad7754,0xc58a63,0x935e40][id%3], leather=0x503321
  const hair=[0x30231c,0x472e1c,0x251d18][id%3]
  const bronze=0x8e613b
  const torso=makeParts(),shape=torso.profile
  shape(soldier?0x5d4434:linen,[
    [.65,.205,.152],[.68,.207,.152],[.86,.181,.135],[1.04,.158,.113],
    [1.19,.196,.137],[1.32,.206,.132],[1.39,.214,.108],[1.44,.125,.088],[1.45,.063,.071]
  ],28,.065)
  shape(team,[[.655,.211,.157],[.687,.212,.157]],28,.065)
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
  if(soldier){
    shape(bronze,[[1.623,.119,.135],[1.655,.108,.13],[1.705,.101,.12],[1.757,.073,.083],[1.79,0,0]],18)
    shape(0xb79256,[[1.616,.121,.137],[1.634,.121,.137]],18)
    for(let i=0;i<5;i++){
      const y=1.04+.062*i,w=.181+.009*i
      shape(i%2?0x795638:0x69472e,[[y,w+.01,.153],[y+.062,w,.148]],18)
    }
  }
  for(const s of [-1,1]){
    const thigh=makeParts(),calf=makeParts()
    thigh.profile(0x604733,[[-.44,.061,.064],[-.35,.067,.078],[-.2,.085,.092],[0,.092,.11]])
    calf.profile(skin,[[-.39,.04,.05],[-.26,.051,.056,0,-.012],[-.14,.067,.074,0,-.018],[.027,.058,.068]])
    calf.profile(leather,[[-.4,.051,.056],[-.255,.059,.069,0,-.01]])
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
    arm.profile(skin,[[-.326,.048,.048],[-.18,.06,.065],[0,.061,.064]])
    arm.profile(soldier?team:linen,[[-.199,.073,.08],[-.063,.084,.088],[.036,.066,.074],[.064,.015,.017]],16,.055)
    arm.profile(team,[[-.202,.074,.085],[-.17,.08,.086]],16,.045)
    forearm.profile(skin,[[-.388,.027,.035],[-.323,.042,.054],[-.26,.032,.038],[-.092,.056,.055],[.03,.047,.05]])
    forearm.profile(leather,[[-.265,.037,.043],[-.22,.044,.052]])
    const upper=arm.finish(),lower=forearm.finish()
    upper.position.set(s*.219,.4,0);upper.rotation.z=s*.12
    lower.position.y=-.296;upper.add(lower);body.add(upper)
    if(soldier){
      const gear=makeParts()
      if(s>0){
        gear.profile(0x664028,[[-1.035,.019,.019],[1.17,.016,.016]],8)
        gear.profile(0xb29260,[[1.15,.016,.016],[1.22,.043,.012],[1.43,0,0]],8)
      }else{
        gear.profile(0x603e24,[[-.04,.322,.322],[.011,.32,.32],[.033,.29,.29]],24)
        gear.profile(team,[[.033,.29,.29],[.041,.27,.27],[.05,.05,.05]],24)
        gear.profile(bronze,[[.05,.078,.078],[.09,.055,.055],[.12,0,0]])
      }
      const tool=gear.finish()
      tool.position.set(0,-.329,0);lower.add(tool)
    }
  }
  people.set(key,root)
  return root.clone()
}

export function pose(node,e,ms,moving){
  const [left,right,body]=node.children
  const phase=ms*.014+e.id
  const strike=e.order?.type==='attack'?Math.max(0,Math.sin(ms*.00628))**5:0
  const labor=!moving&&['gather','build'].includes(e.order?.type)
  const bend=labor?.23+.21*Math.cos(ms*.007):strike*.17
  body.rotation.x=bend
  for(const [i,leg] of [left,right].entries()){
    const s=i?1:-1,step=moving?s*Math.sin(phase):0
    leg.rotation.x=step*.48
    leg.children[0].rotation.x=moving?Math.max(0,s*Math.cos(phase))*.84:0
    const arm=body.children[i],fore=arm.children[0]
    arm.rotation.x=-step*.27-(labor?bend*1.6:.08)-strike*.48
    fore.rotation.x=e.type==='soldier'?-1.5:-.16-bend
    if(fore.children.length){
      const tool=fore.children[0]
      tool.rotation.x=-fore.rotation.x-arm.rotation.x-bend+(i?strike*1.45:Math.PI/2)
    }
  }
}
