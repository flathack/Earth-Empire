import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {finish} from './house.js'
import {epochStyle} from './epoch-style.js'

// Four 2.40 × 1.85 m bins flank a 2.40 m wide handcart aisle.
// The high loading hatch and pulley serve the loft above the 2.20 m doors.
const templates=new Map(),dyes=new Map()
const sides=[-1,1],wheat=0xf5c35f,shadow=0x302a20,iron=0x41494b
function barn(style){
  const wall=[0xe4c18b,0xc4996a,0xac5d41,0xd7d8ca][style]
  const trim=[0x865333,0x542e1b,0x6a3422,0x475c63][style]
  const roof=[0xc59852,0x814636,0x4a5b64,0x80969b][style]
  const rim=[0x70472e,0x623620,0xe6d3ac,0xe0e4df][style]
  const timber=style<2
  const parts={clay:[],wood:[],reed:[],door:[],team:[]}
  let seed=815
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  function add(g,x,y,z,tint,kind='wood'){
    g.translate(x,y,z)
    const {position,uv,normal}=g.attributes
    const rgb=new Float32Array(3*position.count)
    const color=new T.Color(tint).multiplyScalar(.92+.13*random())
    for(let i=0;i<position.count;i++){
      const a=position.getX(i),b=position.getY(i),c=position.getZ(i)
      uv.setXY(i,Math.abs(normal.getX(i))>.7?c:a,Math.abs(normal.getY(i))>.7?c:b)
      const shade=.74+.26*T.MathUtils.smoothstep(b,0,.51)
      rgb[3*i]=color.r*shade
      rgb[3*i+1]=color.g*shade
      rgb[3*i+2]=color.b*shade
    }
    g.setAttribute('color',new T.BufferAttribute(rgb,3))
    parts[kind].push(g.index?g.toNonIndexed():g)
  }
  function box(x,y,z,w,h,d,c,kind='wood',roll=0){
    add(new T.BoxGeometry(w,h,d).rotateZ(roll),x,y,z,c,kind)
  }
  function stone(...args){box(...args,'clay')}
  function brace(x,y,z,w,h,t,c=trim){
    box(x,y,z,Math.hypot(w,h),t,t,c,'wood',Math.atan2(h,w))
  }
  const ridge=[5.55,6.21,5.67,5.25][style],run=4.3,rise=ridge-3.45,pitch=Math.atan(rise/run)
  stone(0,.06,0,8,.16,5,0xa79d89)
  stone(0,.06,2.75,2.4,.16,.5,0xc1b399)
  stone(0,1.87,-2.375,8,3.46,.25,wall)
  stone(0,2.97,2.375,1.8,1.26,.25,wall)
  for(const s of sides){
    stone(s*2.45,1.87,2.375,3.1,3.46,.25,wall)
    stone(s*3.875,1.87,0,.25,3.46,4.5,wall)
    stone(s*4,.36,0,.15,.44,5.1,0x958572)
    stone(s*2.52,.36,2.5,3.02,.44,.15,0x958572)
    // Tapered gables and upper-floor vents. Both ends are finished.
    const end=new T.Shape()
    end.moveTo(-4,3.59)
    end.lineTo(0,ridge)
    end.lineTo(4,3.59)
    end.closePath()
    add(new T.ExtrudeGeometry(end,{depth:.25,bevelEnabled:false}),0,0,s===1?2.25:-2.5,wall,'clay')
    for(const y of [2.78,3.54])box(0,y,s*2.53,8.15,.135,.14,rim)

    for(const z of [-2.46,0,2.46])box(4*s,1.87,z,.18,3.46,.16,trim)
    for(const x of [-3.92,-2.46,-1.03,1.03,2.46,3.92]){
      box(x,1.86,s*2.53,.16,3.44,.14,trim)
      if(timber&&Math.abs(x)>1.5)brace(x-Math.sign(x)*.27,3.13,s*2.54,.56,Math.sign(x)*.71,.077)
    }
    for(const z of [-1.23,1.23]){
      box(4.034*s,2.19,z,.082,.92,1.55,shadow)
      for(let j=0;j<6;j++)box(4.111*s,1.83+j*.15,z,.078,.073,1.56,trim,'wood',-.38*s)
      for(const y of [1.71,2.66])box(4.081*s,y,z,.17,.078,1.75,rim)
      if(timber)for(const d of sides)brace(2.46*s,1.68,d*2.56,2.77,2.13*d*s,.119)
    }
    for(const d of sides){
      const x=(style===3?1.95:2.28)*d,y=style>=2?3.88:3.98
      box(x,y,s*2.52,1.19,.47,.063,shadow)
      for(let j=0;j<4;j++)box(x,y-.18+j*.111,s*2.584,1.23,.063,.078,trim)
    }
    if(style===3){
      for(let j=0;j<14;j++)box(s*(1.17+.197*j),1.69,2.51,.051,2.18,.047,0xecefe6,'clay')
      for(let j=0;j<20;j++)box(4.02*s,1.14,-2.28+.24*j,.06,1.13,.052,0xecefe6,'clay')
    }
    // Sunken plank doors and iron straps. The lintel begins at y=2.34.
    for(let i=0;i<6;i++)box(s*(.075+.15*i),1.24,2.5,.15,2.2,.10,style===3?trim:0x9b622f,'door')
    box(.99*s,1.24,2.55,.18,2.2,.2,trim)
    for(const y of [.37,2.11]){
      box(.45*s,y,2.57,.886,.109,.063,iron)
      for(const x of [.16,.72])add(new T.CylinderGeometry(.026,.026,.023,8).rotateX(Math.PI/2),x*s,y,2.61,0xaf996c)
    }
    brace(.45*s,1.24,2.56,.75,-1.63*s,.094)
    add(new T.TorusGeometry(.079,.014,5,14),.12*s,1.18,2.626,iron)
    // Staved bins with a metal upper band and a shallow mound of grain.
    for(const sign of sides){
      const x=2.4*s,z=1.04*sign
      for(const d of sides){
        box(x+1.15*d,.88,z,.1,1.48,1.85,trim)
        box(x,.88,z+.875*d,2.2,1.48,.1,trim)
      }
      box(x-1.15*s,1.623,z,.1,.006,1.85,iron)
      add(new T.SphereGeometry(1,14,7).scale(1.09,.31,.81),x,1.38,z,0xd2a157,'clay')
    }
    // Planked loft hatch in team livery with a raised wheat ear.
    box(.48*s,3.76,2.573,.949,1.66,.08,0xffffff,'team')
    box(1.005*s,3.76,2.592,.106,1.86,.132,trim)
    for(let j=0;j<5;j++){
      const y=3.43+j*.173
      add(new T.SphereGeometry(1,9,5).scale(.062,.161,.038).rotateZ(-s*.713),s*.13,y,2.636,wheat,'clay')
    }
    // The hoist bracket is above the hatch and clear of the cart aisle.
    box(s*.32,4.748,2.896,.076,.102,.76,trim)
    // A broad overhang, stepped thatch or shingle courses, later standing seams.
    const tile=style===0?'reed':'clay'
    const courses=style===0?10:style===1?18:1
    for(let i=0;i<courses;i++){
      const t=(i+.5)/courses
      box(s*run*t,ridge-rise*t,0,Math.hypot(run,rise)/courses+.044,style===0?.254:.132,5.78,roof,tile,-s*pitch)
    }
    if(style>=2)for(let i=-6;i<=6;i++)
      box(s*run*.5,ridge-rise*.5+.09,i*.452,Math.hypot(run,rise),.056,.042,rim,'clay',-s*pitch)
    for(const d of sides)brace(run*.5*s,ridge-rise*.5,2.905*d,run,-rise*s,.134,rim)
    box(4.28*s,3.412,0,.13,.213,5.89,trim)
  }
  box(0,2.823,0,7.5,.128,4.5,trim)
  box(0,2.45,2.56,2.31,.22,.215,trim)
  box(0,2.887,2.61,2.31,.112,.313,trim)
  box(0,3.77,2.628,.032,1.66,.03,wheat)
  box(0,4.725,2.96,.21,.156,1.18,trim)
  add(new T.CylinderGeometry(.14,.14,.123,14).rotateZ(Math.PI/2),0,4.59,3.386,iron)
  add(new T.CylinderGeometry(.022,.022,1.27,6),0,3.962,3.51,0xb99460)
  add(new T.TorusGeometry(.088,.022,6,14),0,3.253,3.51,iron)
  box(0,ridge+.08,0,.283,.211,5.96,trim)
  if(style===2){
    // Industrial ridge ventilator.
    box(0,ridge,.071,.86,.814,3.88,iron)
    for(const s of sides){
      for(let j=-7;j<=7;j++)box(s*.435,ridge+.16,.071+j*.25,.079,.442,.057,rim)
      box(.302*s,ridge+.488,.071,.669,.102,4.13,roof,'clay',-s*.36)
    }
  }
  if(style===3){
    for(const z of [-1.25,1.25]){
      add(new T.CylinderGeometry(.39,.39,.61,20),0,ridge+.17,z,iron,'clay')
      for(let i=0;i<4;i++)add(new T.CylinderGeometry(.484,.49,.063,20),0,ridge+.22+i*.099,z,rim,'clay')
      add(new T.ConeGeometry(.54,.172,20),0,ridge+.664,z,roof,'clay')
    }
  }
  // Stacked grain sacks on a timber skid beside the entry.
  box(-2.51,.089,2.994,1.83,.178,.764,trim)
  for(let row=0;row<3;row++)for(let i=0;i<3-row;i++){
    const x=-2.51+(i-1+row*.5)*.564
    add(new T.SphereGeometry(1,12,7).scale(.295,.22,.353),x,.378+.35*row,2.99,0xdab982,'reed')
    add(new T.CylinderGeometry(.067,.041,.086,8).rotateX(1.15),x,.489+.35*row,3.303,0xb59769,'reed')
  }
  const root=new T.Group()
  for(const [kind,batch] of Object.entries(parts)){
    if(!batch.length)continue
    const mesh=new T.Mesh(mergeGeometries(batch),finish(kind==='team'||kind==='door'?'wood':kind))
    mesh.name='granary-'+kind
    mesh.castShadow=mesh.receiveShadow=true
    root.add(mesh)
  }
  return root
}

export function continentalGranary(team,epoch=3){
  const style=epochStyle(epoch)
  if(!templates.has(style))templates.set(style,barn(style))
  if(!dyes.has(team)){
    const mat=finish('wood').clone()
    mat.color.set(team)
    dyes.set(team,mat)
  }
  const root=templates.get(style).clone()
  root.getObjectByName('granary-team').material=dyes.get(team)
  return root
}
