import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {finish} from './house.js'
import {epochStyle} from './epoch-style.js'

// The delivery ID stays town-s3. Communications equipment is added on the roof.
export const townStyle=epoch=>epoch>=15?5:epoch>=14?4:epochStyle(epoch)
const templates=new Map(),dyes=new Map(),levels=new WeakMap()
const stone=0xe6e1d3,frame=0x30404b,brass=0xc58a4c,glass=0x365966,white=0xffffff
const signs=[-1,1]
function hall(large,stage){
  const x=large?4:2.17,z=large?2.5:1.55
  const batches={shell:[],glass:[],team:[],door:[]},fine=[]
  function part(geo,a,b,c,color,layer='shell'){
    geo.translate(a,b,c)
    const {position:p,normal,uv}=geo.attributes
    const rgb=new Float32Array(p.count*3),tint=new T.Color(color)
    for(let i=0;i<p.count;i++){
      const u=p.getX(i),v=p.getY(i),w=p.getZ(i)
      uv.setXY(i,Math.abs(normal.getX(i))>.7?w:u,Math.abs(normal.getY(i))>.7?w:v)
      const fade=.72+.28*T.MathUtils.smoothstep(v,0,.68)
      rgb.set([tint.r*fade,tint.g*fade,tint.b*fade],i*3)
    }
    geo.setAttribute('color',new T.BufferAttribute(rgb,3))
    const batch=layer==='fine'?fine:batches[layer]
    batch.push(geo.index?geo.toNonIndexed():geo)
  }
  function box(a,b,c,w,h,d,color,layer,angle=0){
    part(new T.BoxGeometry(w,h,d).rotateX(angle),a,b,c,color,layer)
  }
  function shaft(a,b,c,r,h,color,layer){
    part(new T.CylinderGeometry(r,r,h,18),a,b,c,color,layer)
  }
  // 14 cm threshold and 2.2 m clear opening. The compact council has a rear lift core.
  box(0,.06,0,2*x,.16,2*z,0x939999)
  box(0,.06,z+.25,2.4,.16,.5,stone)
  box(0,5.82,0,2*x,.16,2*z,stone)
  if(large){
    box(-1.125,2.94,0,5.25,.16,4.5,stone)
    box(2.625,2.94,1.48,2.25,.16,1.54,stone)
    box(2.625,1.5,-1.75,2.25,.16,1,stone)
    for(let i=1;i<=7;i++){
      box(2.08,.08+.18*i,.85-.28*i,1.06,.12,.28,frame)
      box(3.17,1.52+.18*i,-1.39+.28*i,1.06,.12,.28,frame)
    }
    for(const s of signs){
      box(-2.48,.93,s,1.75,.09,.75,brass)
      box(-2.48,.53,s,1.52,.79,.55,frame)
    }
  }else{
    box(.71,2.94,0,2.92,.16,2*z,stone)
    box(-1.46,2.94,.72,1.42,.16,1.66,stone)
    box(-1.35,2.94,-.7,1.22,5.6,1.22,frame)
  }
  const front=x-.9
  box(0,3,-z+.125,2*x,5.72,.25,glass,'glass')
  box(0,4.04,z-.125,1.8,3.4,.25,glass,'glass')
  for(const s of signs){
    box(s*(x-.125),3,0,.25,5.72,2*z-.5,glass,'glass')
    box(s*(.9+front/2),3,z-.125,front,5.72,.25,glass,'glass')
    box(s*.45,1.24,z,.9,2.2,.1,0x254652,'door')
    box(s*.083,1.2,z+.09,.035,.75,.054,brass,'door')
    box(s*.958,1.24,z+.02,.116,2.2,.1,frame)
    for(const f of signs){
      box(s*(x-.12),3,f*(z-.1),.29,5.82,.26,stone)
      for(const y of [.38,2.87,5.57]){
        const split=f===1&&y<1
        box(s*(split?.9+front/2:x/2),y,f*z,split?front:x,.42,.13,stone)
      }
    }
    for(const y of [.38,2.87,5.57])box(s*x,y,0,.13,.42,2*z,stone)
    for(let i=1;i<(large?6:4);i++){
      const at=-z+i*2*z/(large?6:4)
      box(s*x,3,at,.12,5.4,.054,frame)
      box(s*(x+.067),3,at,.045,5.4,.022,brass,'fine')
    }
    for(const y of [2.26,5.05]){
      box(s*x,y,0,.07,.044,2*z,frame,'fine')
      if(s<0||y>3)box(0,y,s*z,2*x,.044,.07,frame,'fine')
      else for(const f of signs)box(f*(.9+front/2),y,z,front,.044,.07,frame,'fine')
    }
    for(let i=1;i<=(large?4:2);i++){
      const a=s*(.939+(i-1)*front/(large?4:2))
      for(const f of signs){
        box(a,3,f*z,.058,5.46,.136,frame)
        if(i>1)box(a,4.16,f*(z+.09),.056,2.37,.19,brass,'fine')
      }
    }
    // Porcelain sunshades with a recessed team-colour fascia.
    box(s*x,3.03,0,.28,.14,2*z+.12,stone)
    box(0,3.03,s*z,2*x,.14,.28,stone)
    box(0,5.72,s*(z+.075),2*x,.22,.05,white,'team')
    box(s*(x+.075),5.72,0,.05,.22,2*z,white,'team')
  }
  for(const s of signs){
    // Project the entrance bay in front of the glazing. Keep the columns
    // outside the door swing and the canopy above the head of the frame.
    box(s*1.092,1.24,z+.32,.16,2.48,.21,stone)
    box(s*1.092,1.27,z+.428,.068,2.25,.025,brass,'fine')
    box(s*1.092,.17,z+.32,.21,.34,.26,frame)
    if(large){
      box(s*2.67,.24,z+.35,1.91,.48,.54,stone)
      box(s*2.67,.49,z+.35,1.79,.035,.43,0x483e30)
      for(let j=0;j<7;j++){
        const shrub=new T.IcosahedronGeometry(.25,0).scale(1,.8+.32*Math.sin(j),.88)
        part(shrub,s*(1.94+j*.24),.61,z+.35,0x536939+j*0x030402,'fine')
      }
    }
  }
  box(0,2.45,z+.3,2.55,.19,.87,frame)
  box(0,2.46,z+.741,2.27,.1,.02,brass)
  box(0,4.16,z+.08,1.27,2.14,.11,frame)
  box(0,4.17,z+.144,1.13,2.02,.04,white,'team')
  part(new T.TorusGeometry(.36,.041,6,32),0,4.18,z+.19,white)
  for(const s of signs)part(new T.ConeGeometry(.15,.55,4).rotateZ(s>0?0:Math.PI),0,4.18+s*.274,z+.2,stone)
  // Photovoltaic wings on tilted rails around the roof service spine.
  box(0,5.94,0,2*x+.29,.16,2*z+.22,stone)
  box(0,6.17,-.19,1.29,.37,2*z-.8,frame)
  for(const s of signs){
    const w=x-.83,a=s*(.71+w/2)
    for(const y of [-1,1])box(a,6.145-y*.035,y*(z-.46),w,.28-y*.07,.09,frame)
    for(const f of signs){
      const depth=z-.22
      box(a,6.35,f*depth/2,w,.09,depth-.03,0x203851,'glass',.11)
      for(let j=0;j<=6;j++)
        box(a,6.401-(j/6-.5)*depth*.11,f*depth/2+(j/6-.5)*depth,w,.014,.017,0x82929c,'fine',.11)
      for(let j=0;j<=5;j++)box(a+w*(j/5-.5),6.401,f*depth/2,.017,.014,depth,0x849ca4,'fine',.11)
    }
  }
  for(let i=0;i<9;i++)box(0,6.37,-z+.32+i*.091,1.13,.05,.047,stone,'fine')
  if(stage===3){
    shaft(0,6.99,0,.046,1.45,frame)
    for(const s of signs)box(s*.14,7.23,0,.11,.63,.18,stone)
  }else{
    shaft(0,6.57,0,.59,.48,frame)
    shaft(0,6.83,0,.61,.09,white,'team')
    if(stage===4){
      part(new T.SphereGeometry(.88,24,12,0,Math.PI*2,0,Math.PI/2),0,6.91,0,stone)
      shaft(0,6.91,0,.905,.1,frame)
    }else{
      shaft(0,7.25,0,.17,.84,stone)
      // Solid-backed parabolic receiver aimed above the front elevation.
      const curve=[]
      for(let i=0;i<=12;i++)curve.push(new T.Vector2(i*.1,i*i*.003))
      for(let i=12;i>=0;i--)curve.push(new T.Vector2(i*.1,i*i*.003-.068))
      part(new T.LatheGeometry(curve,32).rotateX(.72),0,7.68,0,stone)
      part(new T.CylinderGeometry(.055,.055,1.05,10).rotateX(.72),0,8.06,.34,frame)
      part(new T.SphereGeometry(.145,12,8),0,8.45,.68,brass)
    }
  }
  const root=new T.Group()
  for(const [name,list] of Object.entries(batches)){
    const mat=finish('clay').clone()
    if(name==='glass'||name==='door'){
      mat.roughness=.23
      mat.metalness=.22
      mat.normalScale.set(.025,.025)
    }
    const geo=mergeGeometries(name==='shell'?list.concat(fine):list)
    if(name==='shell'){
      const pair={near:geo,far:mergeGeometries(list)}
      levels.set(pair.near,pair)
      levels.set(pair.far,pair)
    }
    const mesh=new T.Mesh(geo,mat)
    mesh.castShadow=mesh.receiveShadow=true
    mesh.name='town-'+name
    root.add(mesh)
  }
  root.userData.townStage=stage
  return root
}

export function modernTown(large,team,epoch){
  const stage=townStyle(epoch),key=stage+(large?10:0)
  if(!templates.has(key))templates.set(key,hall(large,stage))
  const root=templates.get(key).clone()
  if(!dyes.has(team)){
    const dye=finish('clay').clone()
    dye.color.set(team)
    dyes.set(team,dye)
  }
  root.getObjectByName('town-team').material=dyes.get(team)
  return root
}

export function townDetail(mesh,distance,lite){
  const pair=levels.get(mesh.geometry)
  if(pair)mesh.geometry=!lite&&distance<(mesh.geometry===pair.near?38:34)?pair.near:pair.far
}
