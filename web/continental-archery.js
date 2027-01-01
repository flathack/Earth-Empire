import * as T from 'three'
import {hallParts} from './hall-parts.js'
import {epochStyle} from './epoch-style.js'
import {finish} from './house.js'

const templates=new Map(),dyes=new Map()
function build(style){
  const {add,box,block,stripe,disc,assemble}=hallParts('archery',7291)
  const oak=[0x865634,0x603e27,0x704831,0x47483f][style]
  const wall=[0xdbc29a,0xd1c4a4,0xa35d40,0xb5b6ae][style]
  const roof=[0xb99153,0x9e4e32,0x49575e,0x627076][style]
  const dark=0x392920,iron=0x393e3b,straw=0xc99c50,linen=0xe6d7ab
  // Raised bow store with a recessed porch. The two practice lanes
  // stop against separate timber backstops, clear of the doorway.
  block(0,.06,-1.52,7.88,.16,3.54,0x918675)
  block(0,1.42,-3.15,7.72,2.56,.22,wall)
  block(0,2.54,-.58,1.8,.4,.22,wall)
  for(const s of [-1,1]){
    block(3.75*s,1.42,-1.86,.22,2.56,2.56,wall)
    block(2.38*s,1.42,-.58,2.96,2.56,.22,wall)
    for(let i=0;i<6;i++)box(s*(.075+.15*i),1.24,-.54,.15,2.2,.12,oak,'door')
    for(const y of [.44,1.94]){
      box(.46*s,y,-.456,.84,.105,.05,dark)
      box(.75*s,y,-.418,.32,.053,.025,iron)
    }
    disc(.14*s,1.26,-.418,.057,.12,0xdcae57)
    for(const x of [.99,1.55,3.76]){
      box(x*s,1.42,-.395,.16,2.56,.16,oak)
      block(x*s,.24,-.395,.22,.21,.23,0x887863)
    }
    // A-frame legs and split planks behind tightly bound straw bosses.
    const lane=2.67*s
    for(let i=-5;i<=5;i++)
      box(lane+.169*i,1.33,-.286,.164,2.38,.096,i%2?oak:dark)
    for(const y of [.34,2.33])box(lane,y,-.20,1.93,.115,.095,oak)
    for(const side of [-1,1]){
      box(lane+side*.4,.954,.58,.095,1.95,.11,oak,'wood',0,side*.26)
      box(lane+side*.31,.817,.96,.092,1.77,.09,oak,'wood',-.46)
    }
    box(lane,.77,.57,1.22,.11,.14,dark)
    disc(lane,1.31,.69,.65,.25,straw,'reed')
    for(let k=0;k<6;k++){
      const r=.48+.029*k
      add(new T.TorusGeometry(r,.016,5,40),lane,1.31,.816,k%2?straw:0x98652d,'reed')
    }
    for(const [i,pigment] of [linen,0x332a23,linen,0x9d3021,0xe3aa34].entries())
      disc(lane,1.31,.821+.005*i,.47-.094*i,.008,pigment,'clay')
    for(const z of [.3,1.72,3.16]){
      box(s*3.94,.52,z,.135,1.04,.135,oak)
      box(s*3.94,1.04,z,.165,.06,.165,dark)
    }
    for(const y of [.36,.84])box(s*3.94,y,1.73,.085,.12,3,oak)
    // Shooting marks and an unobstructed central approach.
    for(let i=0;i<5;i++)box(lane,.026,2.65+.175*i,1.73,.052,.17,oak)
    stripe(lane,.056,2.71,1.67,.01,.054)
    box(1.22*s,2.05,-.275,.39,1.06,.04,linen)
    stripe(1.22*s,2.08,-.24,.32,.94,.04)
  }
  for(const z of [-3.02,-.48])box(0,2.69,z,7.92,.17,.22,dark)
  box(0,2.45,-.354,2.08,.18,.21,oak)
  stripe(0,2.64,-.319,7.81,.095,.044)
  // Overlapping courses with a shallow ridge above the store.
  const pitch=[.54,.44,.32,.20][style],span=1.86
  const ridge=2.79+span*Math.tan(pitch)
  for(const s of [-1,1]){
    for(let row=0;row<8;row++){
      const z=span*(row+.5)/8
      box(0,ridge-z*Math.tan(pitch),-1.6+s*z,8.29,.116,span/8/Math.cos(pitch)+.031,
        roof,style===0?'reed':'clay',s*pitch)
    }
    for(let i=-6;i<=6;i++)
      box(i*.664,ridge-.126-span*.5*Math.tan(pitch),-1.6+s*span*.5,
        .104,.16,span/Math.cos(pitch),oak,'wood',s*pitch)
    for(let i=0;i<14;i++){
      const h=(1-(i+.5)/14)*span*Math.tan(pitch)+.06
      for(const end of [-1,1])box(end*3.77,2.7+h/2,-1.6+s*(i+.5)*span/14,.13,h,span/14,oak)
    }
  }
  box(0,ridge+.05,-1.6,8.38,.15,.19,dark)
  return assemble()
}

export function archeryModel(team,epoch=3){
  const style=epochStyle(epoch)
  if(!templates.has(style))templates.set(style,build(style))
  const root=templates.get(style).clone()
  if(!dyes.has(team)){
    const mat=finish('wood').clone()
    mat.color.set(team)
    dyes.set(team,mat)
  }
  root.getObjectByName('archery-team').material=dyes.get(team)
  return root
}
