import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {finish} from './house.js'

// A plaster ward with a ventilated ridge, shaded beds and a herb garden.
const models=new Map()
function ward(team){
  const root=new T.Group(),parts={wood:[],clay:[],reed:[]}
  const ash=0x775039,linen=0xe7d9b7,lime=0xd9bd90,stone=0x9b8a73,terra=0xa55235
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
  block(0,.94,.158,.64,1.39,.06,0x44332a)
  for(const side of [-1,1]){
    const x=side*.84
    block(x,1.23,.154,.53,.52,.06,0x463b2f)
    for(let j=-2;j<=2;j++)block(x+j*.09,1.23,.19,.026,.55,.031,ash)
    // Raised wooden cot, linen roll and narrow dyed coverlet.
    for(const dx of [-.23,.23])for(const z of [.34,.96])block(x+dx,.41,z,.05,.32,.05,ash)
    block(x,.55,.65,.56,.07,.74,ash)
    block(x,.64,.65,.51,.115,.71,linen,'reed')
    block(x,.724,.39,.39,.07,.135,linen,'reed')
    block(x,.694,.84,.53,.06,.22,team,'reed')
    for(let j=0;j<7;j++){
      const z=side*(.107+.181*j),y=2.44-.47*Math.abs(z)
      block(0,y,z,2.91,.067,.256,j%2?0xa35e40:0xb66b46,'clay',side*.46)
    }
    for(const dx of [-.17,.17])block(dx,2.54,side*.13,.045,.27,.045,ash)
    block(0,2.69,.13*side,.66,.05,.34,team,'wood',side*.59)
    for(let j=0;j<4;j++){
      const z=-.64+j*.36
      add('clay',new T.CylinderGeometry(.13,.092,.225,10),terra,side*1.52,.11,z)
      for(let k=0;k<6;k++){
        const angle=k*Math.PI/3
        add('reed',new T.SphereGeometry(.052,6,4).scale(.62,2.45,.45)
          .rotateZ(.69).rotateY(angle),k%2?0x677341:0x829150,
          side*1.52-.065*Math.cos(angle),.302,z+.065*Math.sin(angle))
      }
    }
  }
  for(const [kind,batch] of Object.entries(parts)){
    const mesh=new T.Mesh(mergeGeometries(batch),finish(kind))
    mesh.castShadow=mesh.receiveShadow=true
    mesh.name='hospital-'+kind
    root.add(mesh)
  }
  return root
}

export function hospitalModel(team){
  if(!models.has(team))models.set(team,ward(team))
  return models.get(team).clone()
}
