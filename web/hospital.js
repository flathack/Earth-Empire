import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {finish} from './house.js'
import {epochStyle} from './epoch-style.js'

// A plaster ward with a ventilated ridge, shaded beds and a herb garden.
const models=new Map()
const styles=[
  {ash:0x775039,linen:0xe7d9b7,lime:0xd9bd90,stone:0x9b8a73,terra:0xa55235,roofA:0xa35e40,roofB:0xb66b46,dark:0x44332a,shutter:0x463b2f,accent:0x9b8a73,metal:0x4b4d4c,solar:0x263d4c,plantA:0x677341,plantB:0x829150},
  {ash:0x5c4b3e,linen:0xe4d9c0,lime:0xc9c3b4,stone:0x9b9588,terra:0x806a55,roofA:0x4b5257,roofB:0x5e666b,dark:0x3f332a,shutter:0x3a3530,accent:0x9b9588,metal:0x4b5154,solar:0x263d4c,plantA:0x657044,plantB:0x7d8a53},
  {ash:0x503c30,linen:0xe8ddc5,lime:0xa95f47,stone:0x8d8172,terra:0x92543d,roofA:0x4d565a,roofB:0x636f73,dark:0x332a25,shutter:0x3c332c,accent:0xa25e46,metal:0x434b4f,solar:0x263d4c,plantA:0x5e6c3c,plantB:0x798a47},
  {ash:0x59656a,linen:0xe8ece9,lime:0xd2d8d5,stone:0x929d9d,terra:0x7d8b8c,roofA:0x5d7f8d,roofB:0x7ca2ae,dark:0x333e43,shutter:0x48545a,accent:0x8e9999,metal:0x6d7a7e,solar:0x1f394b,plantA:0x5f8044,plantB:0x83a35a},
]
function ward(team,style=0){
  const root=new T.Group(),parts={wood:[],clay:[],reed:[]}
  const p=styles[style]
  const {ash,linen,lime,stone,terra,roofA,roofB,dark,shutter,accent,metal,solar,plantA,plantB}=p
  function add(kind,geo,tint,x,y,z){
    geo.translate(x,y,z)
    const {position,uv,normal}=geo.attributes,rgb=[]
    const c=new T.Color(tint)
    for(let i=0;i<position.count;i++){
      const u=position.getX(i),v=position.getY(i),w=position.getZ(i)
      uv.setXY(i,Math.abs(normal.getX(i))>.7?w:u,Math.abs(normal.getY(i))>.7?w:v)
      const shade=(.62+.38*T.MathUtils.smoothstep(v,0,.4))*(.88+.12*normal.getY(i))
      rgb.push(c.r*shade,c.g*shade,c.b*shade)
    }
    geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    parts[kind].push(geo.index?geo.toNonIndexed():geo)
  }
  function block(x,y,z,w,h,d,c,kind='wood',slope=0){
    add(kind,new T.BoxGeometry(w,h,d).rotateX(slope),c,x,y,z)
  }
  block(0,.1,0,2.8,.32,2.36,stone,'clay')
  block(0,.17,1.24,1.07,.19,.31,stone,'clay')
  block(0,1.04,-.48,2.53,1.58,1.24,lime,'clay')
  for(const x of [-1.25,-.42,.42,1.25]){
    for(const z of [-1.06,.17,1.07])block(x,1.05,z,.096,1.66,.102,ash)
    block(x,1.82,0,.102,.105,2.34,ash)
  }
  block(0,1.82,1.07,2.71,.12,.126,ash)
  block(0,.94,.158,.64,1.39,.06,dark)
  for(const side of [-1,1]){
    const x=side*.84
    block(x,1.23,.154,.53,.52,.06,shutter)
    for(let j=-2;j<=2;j++)block(x+j*.09,1.23,.19,.026,.55,.031,ash)
    // Raised wooden cot, linen roll and narrow dyed coverlet.
    for(const dx of [-.23,.23])for(const z of [.34,.96])block(x+dx,.41,z,.05,.32,.05,ash)
    block(x,.55,.65,.56,.07,.74,ash)
    block(x,.64,.65,.51,.115,.71,linen,'reed')
    block(x,.724,.39,.39,.07,.135,linen,'reed')
    block(x,.694,.84,.53,.06,.22,team,'reed')
    if(style!==3)for(let j=0;j<7;j++){
      const z=side*(.107+.181*j),y=2.44-.47*Math.abs(z)
      block(0,y,z,2.91,.067,.256,j%2?roofA:roofB,'clay',side*.46)
    }
    if(style!==3){
      for(const dx of [-.17,.17])block(dx,2.54,side*.13,.045,.27,.045,ash)
      block(0,2.69,.13*side,.66,.05,.34,team,'wood',side*.59)
    }
    for(let j=0;j<4;j++){
      const z=-.64+j*.36
      add('clay',new T.CylinderGeometry(.13,.092,.225,10),terra,side*1.52,.11,z)
      for(let k=0;k<6;k++){
        const angle=k*Math.PI/3
        add('reed',new T.SphereGeometry(.052,6,4).scale(.62,2.45,.45)
          .rotateZ(.69).rotateY(angle),k%2?plantA:plantB,
          side*1.52-.065*Math.cos(angle),.302,z+.065*Math.sin(angle))
      }
    }
  }
  if(style===1){
    // Stone buttresses and a tall chimney over the medieval ward.
    for(const side of [-1,1]){
      for(const z of [-.85,-.12,.62]){
        block(side*1.34,.9,z,.16,1.32,.18,stone,'clay')
        block(side*1.34,1.59,z,.2,.12,.22,stone,'clay')
      }
    }
    block(-.82,2.45,-.86,.36,1.15,.36,stone,'clay')
    block(-.82,3.07,-.86,.44,.11,.44,roofA,'clay')
    block(-.82,3.15,-.86,.26,.08,.26,dark,'clay')
  }else if(style===2){
    // Brick chimney, iron bands and two roof ventilators.
    block(.82,2.85,-.86,.38,1.75,.38,accent,'clay')
    for(const y of [2.58,3.02,3.46])block(.82,y,-.86,.43,.055,.43,metal,'clay')
    block(.82,3.77,-.86,.46,.12,.46,metal,'clay')
    block(.82,3.86,-.86,.3,.07,.3,dark,'clay')
    for(const side of [-1,1]){
      block(-.35,2.35,side*.42,.32,.18,.36,metal,'clay')
      block(-.35,2.46,side*.42,.36,.045,.4,dark,'clay')
    }
  }else if(style===3){
    // Flat concrete roof with parapet, solar field and ventilation unit.
    block(0,2.02,-.43,2.76,.16,1.56,stone,'clay')
    for(const side of [-1,1]){
      block(side*1.34,2.21,-.43,.11,.2,1.56,lime,'clay')
      block(0,2.21,-.43+side*.735,2.76,.2,.11,lime,'clay')
    }
    add('wood',new T.BoxGeometry(1.16,.05,.64).rotateX(-.22),solar,-.32,2.35,-.38)
    for(const dx of [-.38,0,.38])
      add('wood',new T.BoxGeometry(.036,.026,.67).rotateX(-.22),metal,-.32+dx,2.387,-.38)
    block(.72,2.24,-.38,.42,.28,.46,metal,'clay')
    block(.72,2.39,-.38,.34,.025,.38,dark,'clay')
  }
  for(const [kind,batch] of Object.entries(parts)){
    const mesh=new T.Mesh(mergeGeometries(batch),finish(kind))
    mesh.castShadow=mesh.receiveShadow=true
    mesh.name='hospital-'+kind
    root.add(mesh)
  }
  return root
}

export function hospitalModel(team,epoch=3){
  const style=epochStyle(epoch),key=team+'-'+style
  if(!models.has(key))models.set(key,ward(team,style))
  return models.get(key).clone()
}
