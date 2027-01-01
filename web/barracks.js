import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {finish} from './house.js'
import {epochStyle} from './epoch-style.js'

// Continental quarters. An 8 × 5 m shell with 25 cm walls leaves two
// 2 m sleeping bays either side of the aisle and room for kit at the back.
const templates=new Map(),dyes=new Map()
const stone=0x938776,iron=0x393d3c,brass=0xc89953,linen=0xecdcb2
const sides=[-1,1]
function build(style){
  const wall=[0xdec59c,0xcac1ab,0xb56d50,0xadb5b4][style]
  const roof=[0xbf8e49,0x99503a,0x46525b,0x5d6a71][style]
  const timber=[0x69402a,0x493122,0x583a2a,0x39464d][style]
  const glass=style<2?0x201c17:0x263e49
  const ridge=[4.75,4.55,4.2,3.25][style]
  let seed=2831
  const parts={clay:[],wood:[],reed:[],door:[],team:[]}
  function add(g,x,y,z,color,kind){
    g.translate(x,y,z)
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    const c=new T.Color(color).multiplyScalar(.87+.25*seed/4294967296)
    const rgb=new Float32Array(g.attributes.position.count*3)
    for(let i=0;i<rgb.length;i+=3)c.toArray(rgb,i)
    g.setAttribute('color',new T.BufferAttribute(rgb,3))
    parts[kind].push(g.index?g.toNonIndexed():g)
  }
  function box(x,y,z,w,h,d,color,kind='wood',pitch=0,roll=0){
    const g=new T.BoxGeometry(w,h,d)
    const {uv,normal}=g.attributes
    for(let i=0;i<uv.count;i++){
      const u=uv.getX(i)*(normal.getX(i)?d:w),v=uv.getY(i)*(normal.getY(i)?d:h)
      if(kind==='wood'&&w>h)uv.setXY(i,v,u)
      else uv.setXY(i,u,v)
    }
    add(g.rotateX(pitch).rotateZ(roll),x,y,z,color,kind)
  }
  const block=(...args)=>box(...args,'clay')
  const stripe=(...args)=>box(...args,0xffffff,'team')
  function disc(x,y,z,r,d,color,kind='wood'){
    add(new T.CylinderGeometry(r,r,d,20).rotateX(Math.PI/2),x,y,z,color,kind)
  }
  block(0,.06,0,8,.16,5,stone)
  block(0,.06,2.75,2.4,.16,.5,stone)
  block(0,1.52,-2.375,8,2.76,.25,wall)
  block(0,2.62,2.375,1.8,.56,.25,wall)
  for(const s of sides){
    block(s*2.45,1.52,2.375,3.1,2.76,.25,wall)
    block(s*3.875,1.52,0,.25,2.76,4.5,wall)
    for(let i=0;i<10;i++)block(4*s,.19,(i-4.5)*.49,.14,.35,.485,stone)
    for(let i=0;i<16;i++){
      const x=(i-7.5)*.5
      if(s===1&&Math.abs(x)<1.1)continue
      block(x,.19,s*2.5,.492,.35,.14,stone)
    }
    for(const z of [-2.46,0,2.46])box(4*s,1.59,z,.16,2.53,.17,timber)
    for(const y of [.44,2.78]){
      box(s*4,y,0,.16,.14,5.16,timber)
      if(s>0&&y<1){
        for(const a of sides)box(a*2.55,y,2.5,3.05,.14,.16,timber)
      }else box(0,y,s*2.5,8.15,.14,.16,timber)
    }
    for(const z of [-1.22,1.22]){
      box(s*4,1.66,z,.06,1.11,1.23,glass)
      for(const y of [1.08,2.24])box(s*4.06,y,z,.16,.105,1.46,stone)
      for(const dz of [-.61,0,.61])box(s*4.05,1.66,z+dz,.09,1.1,.07,timber)
      box(s*4.05,1.66,z,.09,.05,1.23,timber)
    }
    for(const x of [1.52,3.81])box(s*x,1.59,2.52,.14,2.53,.16,timber)
    for(const z of [-2.52,2.52]){
      box(s*2.73,1.76,z,1.56,1.03,.05,glass)
      for(const y of [1.22,2.3])box(s*2.73,y,z,1.84,.105,.23,stone,'clay')
      for(let j=-2;j<=2;j++)box(s*2.73+j*.39,1.76,z*1.014,.06,1.04,.08,timber)
      box(s*2.73,1.78,z*1.014,1.55,.062,.07,timber)
    }
    // A ribbon standard beside each jamb, with a folded linen hem.
    box(s*1.5,2.59,2.71,.69,.05,.058,brass)
    stripe(s*1.5,1.81,2.71,.51,1.52,.04)
    for(const x of [-.21,.21])box(s*1.5+x,1.81,2.735,.02,1.51,.018,linen)
    for(const y of [1.15,1.25])box(s*1.5,y,2.735,.5,.035,.02,linen)
    for(const a of sides)box(s*1.5+a*.084,1.92,2.746,.235,.055,.025,linen,'wood',0,-a*.59)
    for(const x of [.99,3.99])box(s*x,1.29,2.54,.18,2.35,.2,timber)
    // Double leaves. The front plane and threshold are independent of roof style.
    for(let i=0;i<6;i++)box(s*(.074+i*.1504),1.24,2.5,.148,2.2,.1,style===3?roof:0x8d5d39,'door')
    for(const y of [.47,1.95]){
      box(s*.5,y,2.58,.81,.066,.059,iron)
      for(let j=0;j<4;j++)disc(s*(.2+.19*j),y,2.62,.023,.023,brass)
    }
    disc(.135*s,1.19,2.59,.065,.09,brass)
    if(style<2){
      // A low spear rest and a pair of bronze-rimmed shields.
      for(const x of [2.26,3.52])box(s*x,.54,2.93,.085,1.09,.11,timber)
      for(const y of [.14,.98])box(s*2.89,y,2.93,1.48,.105,.12,timber)
      box(s*2.89,.046,2.85,1.48,.092,.23,timber)
      for(let j=0;j<5;j++){
        const x=s*(2.44+j*.22),length=1.84+(j%3)*.07
        box(x,length/2+.092,2.84,.043,length,.043,0xa5794d)
        add(new T.OctahedronGeometry(1).scale(.058,.17,.029),x,length+.22,2.84,0x899093,'clay')
      }
      for(const x of [2.54,3.26]){
        disc(x*s,.53,3.035,.356,.079,brass)
        disc(x*s,.53,3.084,.32,.034,0xffffff,'team')
        disc(x*s,.53,3.115,.118,.053,iron)
        disc(x*s,.53,3.151,.074,.054,brass)
      }
    }else{
      // Stacked ammunition chests, banded ends and recessed pulls.
      for(let j=0;j<3;j++){
        const x=s*(j===2?2.91:2.46+.92*j),y=j===2?.625:.21
        box(x,y,2.94,.88,.395,.57,style===2?0x806444:0x556250)
        box(x,y+.17,2.94,.896,.06,.587,0x727559)
        for(const dx of [-.32,.32])box(x+dx,y,2.94,.054,.416,.599,iron)
        box(x,y,3.237,.21,.062,.024,iron)
        box(x,y,3.259,.14,.025,.025,stone)
      }
    }
  }
  box(0,2.45,2.55,2.29,.21,.25,timber)
  // Small entry canopy, supported outside the clear opening.
  for(const s of sides)box(s*1.05,2.51,2.86,.09,.71,.1,timber,'wood',.93)
  box(0,2.78,2.91,2.51,.1,1.07,roof,'clay',.16)
  stripe(0,2.64,3.425,2.52,.125,.061)
  if(style<3){
    const pitch=Math.atan((ridge-2.85)/2.5),run=2.91/Math.cos(pitch)
    for(const s of sides){
      const shape=new T.Shape()
      shape.moveTo(-2.5,2.84)
      shape.lineTo(0,ridge)
      shape.lineTo(2.5,2.84)
      shape.closePath()
      add(new T.ShapeGeometry(shape).rotateY(Math.PI/2),4*s,0,0,wall,'clay')
      for(const i of [-1,0,1]){
        const h=(ridge-2.84)*(1-Math.abs(i)*.46)
        box(4*s,2.84+h/2,1.15*i,.16,h,.13,timber)
      }
      const kind=style===0?'reed':'clay'
      for(let j=0;j<9;j++){
        const t=(j+.5)/9
        box(0,ridge-t*run*Math.sin(pitch)-j*.004,s*t*2.91,8.69,.13,run/9+.04,roof,kind,s*pitch)
      }
      for(const a of sides)box(4.33*a,ridge-(ridge-2.85)*.58,s*1.45,.14,.225,run+.08,timber,'wood',s*pitch)
      for(let j=-10;j<=10;j++){
        const x=j*.414
        box(x,ridge-(ridge-2.85)*.582+.085,s*1.455,.038,.05,run,style===1?0xbe7449:timber,'wood',s*pitch)
      }
    }
    box(0,ridge+.084,0,8.91,.145,.21,timber)
    if(style===1){
      // A slatted alarm belfry sits astride the ridge.
      block(0,4.53,0,1.32,.71,1.17,stone)
      for(const s of sides){
        for(const a of sides)box(.56*s,5.21,.5*a,.113,.84,.11,timber)
        for(let i=0;i<4;i++){
          box(0,5+i*.145,.53*s,1.1,.085,.081,timber,'wood',s*.4)
          box(.56*s,5+i*.145,0,.081,.085,1,timber)
        }
      }
      add(new T.ConeGeometry(1.19,.67,4).rotateY(Math.PI/4),0,5.9,0,roof,'clay')
    }
    if(style===2){
      block(2.59,4.21,-.74,.61,2.15,.62,wall)
      for(const y of [5.06,5.29])block(2.59,y,-.74,.73,.11,.73,stone)
      block(2.59,5.35,-.74,.39,.01,.4,iron)
    }
  }else{
    block(0,2.98,0,8.33,.24,5.35,roof)
    for(const s of sides){
      block(0,3.2,2.51*s,8.1,.28,.155,wall)
      block(s*3.99,3.2,0,.16,.28,5.04,wall)
      stripe(0,2.99,2.68*s,8.15,.14,.035)
      block(s*2.15,3.34,-.6,2.51,.64,1.64,0x7d8481)
      for(let j=-7;j<=7;j++)box(s*2.15+j*.15,3.67,-.6,.096,.06,1.42,iron)
    }
    for(let i=0;i<4;i++)box(3.35,4.27+i*.32,1.5,1.23-i*.15,.039,.045,iron)
    box(3.35,4.22,1.5,.076,2.45,.076,iron)
  }
  const root=new T.Group()
  for(const [kind,batch] of Object.entries(parts)){
    if(!batch.length)continue
    const material=finish(kind==='door'||kind==='team'?'wood':kind)
    const mesh=new T.Mesh(mergeGeometries(batch),material)
    mesh.name='barracks-'+kind
    mesh.castShadow=mesh.receiveShadow=true
    root.add(mesh)
  }
  return root
}

export function barracksModel(team,epoch=3){
  const style=epochStyle(epoch)
  if(!templates.has(style))templates.set(style,build(style))
  const root=templates.get(style).clone()
  if(!dyes.has(team)){
    const mat=finish('wood').clone()
    mat.color.set(team)
    dyes.set(team,mat)
  }
  root.getObjectByName('barracks-team').material=dyes.get(team)
  return root
}
