import * as T from 'three'
import {structureBatch} from './structure-batch.js'
import {finish} from './house.js'

const templates=new Map()
const metal=new T.MeshStandardMaterial({vertexColors:true,metalness:.52,roughness:.48})
const enamel=new T.MeshStandardMaterial({vertexColors:true,metalness:.17,roughness:.39})
const glass=new T.MeshStandardMaterial({vertexColors:true,metalness:.46,roughness:.14})
const doors=new T.MeshStandardMaterial({vertexColors:true,metalness:.48,roughness:.36})
const beacon=new T.MeshStandardMaterial({vertexColors:true,emissive:0xff3814,emissiveIntensity:1.6})
const {PI,sin,cos}=Math
const black=0x222b32,steel=0x596568,silver=0xbac1bc,white=0xe6e5d9
const oxide=0xb64122,amber=0xf5ab33

// Vertical shuttle berth. All dimensions in metres within the 4.5 m site.
export function launchpad(team){
  if(templates.has(team))return templates.get(team).clone()
  const b=structureBatch(metal,new Map([[doors,'lift-doors'],[beacon,'mast-light']]))
  const ship=structureBatch(metal,new Map([[glass,'flight-deck']]))
  const bridge=structureBatch(metal)
  const {box,rod,add}=b
  const drum=(...args)=>drumAt(b,...args)
  function drumAt(batch,x,z,y,h,r,top,color,material=metal){
    batch.add(new T.CylinderGeometry(top,r,h,40).translate(x,y+h/2,z),color,material)
  }
  const deck=finish('clay')
  drum(0,0,-.42,.51,4.43,4.43,0x8c8982,deck)
  drum(0,0,.09,.07,4.43,4.35,0xb4afa0,deck)
  function ring(radius,width,color){
    add(new T.RingGeometry(radius-width,radius,80).rotateX(-PI/2).translate(0,.165,0),color,enamel)
  }
  ring(4.23,.1,white)
  ring(3.82,.05,amber)
  for(let i=0;i<48;i++){
    const a=PI*i/24
    add(new T.BoxGeometry(.09,.016,i%6?.18:.47).translate(0,.17,3.98).rotateY(a),i%6?white:amber,enamel)
  }
  // Heat shield, blast aperture and radial hold-down arms.
  const x=.68
  drum(x,0,.16,.29,2.14,1.98,steel)
  drum(x,0,.45,.04,1.75,1.75,black)
  for(let i=0;i<8;i++){
    const a=PI*(i+.5)/4
    const at=(r,y)=>[x+r*cos(a),y,r*sin(a)]
    rod(at(1.81,.42),at(1.4,1.78),.106,steel)
    rod(at(1.15,.42),at(1.4,1.78),.067,silver)
    rod(at(1.43,1.78),at(1.04,1.78),.135,amber)
  }
  const {rod:pipe}=ship
  const cylinder=(...args)=>drumAt(ship,...args)
  // Reusable lower stage with four flared bells and external feed lines.
  for(const s of [-1,1])for(const t of [-1,1]){
    const u=x+s*.44,v=t*.44
    cylinder(u,v,.63,.66,.393,.18,black)
    cylinder(u,v,.65,.065,.401,.39,silver)
    cylinder(u,v,1.29,.29,.26,.26,steel)
  }
  const hull=(y,h,r,top,c,m=enamel)=>cylinder(x,0,y,h,r,top,c,m)
  hull(1.5,.5,1.15,1.27,black)
  hull(2,5.48,1.27,1.27,white)
  hull(2.18,.35,1.279,1.279,team)
  for(const y of [2,2.65,4.14,5.66,7.36,8.17])hull(y,.045,1.284,1.284,steel,metal)
  for(let i=0;i<12;i++){
    const a=PI*i/6
    const at=y=>[x+1.272*cos(a),y,1.272*sin(a)]
    pipe(at(2.04),at(7.46),i%3?.014:.052,i%3?silver:steel)
  }
  hull(7.48,.69,1.27,1.27,black)
  hull(8.17,.92,1.27,1.33,team)
  hull(9.09,1.92,1.33,1.33,white)
  hull(11.01,.68,1.33,1.04,0x234559,glass)
  for(let i=0;i<10;i++){
    const a=i*PI/5
    pipe([x+1.33*cos(a),11.01,1.33*sin(a)],[x+1.04*cos(a),11.69,1.04*sin(a)],.052,silver)
  }
  hull(11.69,1.13,1.04,.48,white)
  hull(12.82,.18,.48,.37,black)
  hull(13,.13,.37,.37,silver,metal)
  // Braced service tower. The lift stops at the boarding bridge.
  const tx=-2.56
  for(const s of [-1,1])for(const t of [-1,1]){
    const u=tx+.76*s,v=.79*t
    box(u,5.85,v,.145,11.44,.145,oxide)
    box(u,.35,v,.38,.38,.38,steel)
    for(let i=0;i<4;i++){
      const y=.32+i*2.39
      if(i||t>0)rod([u,y,v],[tx-.76*s,y+2.35,v],.042,oxide)
      rod([u,y,v],[u,y+2.35,-v],.042,oxide)
    }
  }
  box(tx,5.03,0,1.04,9.78,1.12,steel)
  // A 1.02 m sliding entry and one 18 cm step from the pad.
  box(tx,.18,-1.18,1.28,.32,.5,steel)
  box(tx,.34,-1.4,1.28,.018,.05,amber)
  box(tx,1.47,-.59,1.16,2.2,.08,black)
  for(const s of [-1,1]){
    box(tx+s*.26,1.43,-.65,.50,2.10,.045,silver,doors)
    box(tx+s*.26,1.92,-.68,.31,.25,.02,black)
    box(tx+s*.26,.70,-.68,.50,.1,.02,amber)
  }
  for(let i=0;i<5;i++){
    const y=.31+i*2.39
    box(tx,y,0,1.87,.14,1.95,black)
    box(tx,y,.98,1.88,.085,.035,amber)
    for(const z of [-.94,.94]){
      if(!i&&z<0)continue
      for(const u of [-.86,0,.86])box(tx+u,y+.57,z,.043,1.06,.043,amber)
      for(const h of [.59,1.08])box(tx,y+h,z,1.78,.044,.044,amber)
    }
  }
  for(const z of [-.42,0,.42]){
    rod([tx-.98,.22,z],[tx-.98,9.26,z],.112,silver,.112,12)
    for(let i=0;i<6;i++)rod([tx-.98,.9+i*1.52,z],[tx-.98,1+i*1.52,z],.134,oxide)
  }
  bridge.box(-1.22,9.87,0,1.42,.17,1.3,steel)
  for(const z of [-.62,.62]){
    bridge.box(-1.22,10.43,z,1.42,.95,.055,oxide)
    bridge.box(-1.22,10.94,z,1.42,.066,.07,amber)
  }
  box(tx,11.58,0,1.83,.13,1.9,steel)
  rod([tx,11.6,0],[tx,14.4,0],.115,silver,.029)
  drum(tx,0,14.38,.16,.075,.075,white,beacon)
  const model=b.build('launchpad')
  model.add(ship.build('shuttle'),bridge.build('boarding-bridge'))
  templates.set(team,model)
  return model.clone()
}
