import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {finish} from './house.js'
import {epochStyle} from './epoch-style.js'

// A freestanding octagonal sanctuary with a stepped plinth, eight columns,
// glazed roof, open lantern and two banners framing the entrance.
const models=new Map()
const styles=[
  {stone:0xc4ad8e,limestone:0xe1ccaa,slate:0x465766,bronze:0xb57b37,roofA:0x266964,roofB:0x327673,dark:0x523626},
  {stone:0xa8a391,limestone:0xd6cdb8,slate:0x4b5155,bronze:0x7a6b4d,roofA:0x3d444a,roofB:0x515960,dark:0x45362c},
  {stone:0xa85f45,limestone:0xd4c0a6,slate:0x555c5f,bronze:0x4d565b,roofA:0x59696c,roofB:0x76878a,dark:0x382a24},
  {stone:0x8d9798,limestone:0xd8dedc,slate:0x3f4a50,bronze:0x95a2a8,roofA:0x426a7a,roofB:0x6592a1,dark:0x2f3a3f},
]
function sanctuary(team,style=0){
  const palette=styles[style]
  const {stone,limestone,slate,bronze,roofA,roofB,dark}=palette
  const root=new T.Group(),parts={clay:[],wood:[],reed:[]}
  function add(kind,geo,color,x,y,z){
    geo.translate(x,y,z)
    const {position,uv,normal}=geo.attributes,colors=[]
    const c=new T.Color(color)
    for(let i=0;i<position.count;i++){
      const h=position.getY(i)
      const u=position.getX(i),v=position.getZ(i)
      uv.setXY(i,Math.abs(normal.getX(i))>.7?v:u,Math.abs(normal.getY(i))>.7?v:h)
      const f=(.74+.26*T.MathUtils.smoothstep(h,0,.68))*(.9+.1*normal.getY(i))
      colors.push(c.r*f,c.g*f,c.b*f)
    }
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    parts[kind].push(geo.toNonIndexed())
  }
  function tier(y,h,base,top,color,x=0,z=0,n=8){
    add('clay',new T.CylinderGeometry(top,base,h,n).rotateY(Math.PI/n),color,x,y+h/2,z)
  }
  tier(-.08,.24,1.9,1.9,slate)
  tier(.16,.15,1.74,1.74,stone)
  tier(.31,.14,1.6,1.6,limestone)
  tier(.45,1.5,.87,.87,stone)
  add('wood',new T.BoxGeometry(.61,1.2,.12),dark,0,1.05,.81)
  for(const s of [-1,1]){
    add('reed',new T.BoxGeometry(.27,.78,.027),team,s*.54,1.42,1.29)
    add('wood',new T.BoxGeometry(.3,.045,.045),bronze,s*.54,1.04,1.29)
  }
  for(let i=0;i<8;i++){
    const a=(i+.5)*Math.PI/4,x=1.32*Math.sin(a),z=1.32*Math.cos(a)
    tier(.45,.14,.19,.16,slate,x,z)
    tier(.59,1.23,.12,.099,limestone,x,z,12)
    tier(1.82,.14,.13,.19,bronze,x,z)
    tier(2.69,.36,.046,.046,stone,x*.21,z*.21)
  }
  tier(1.96,.14,1.68,1.68,stone)
  tier(2.10,.08,1.84,1.84,bronze)
  for(let i=0;i<6;i++)tier(2.18+i*.093,.099,1.86-i*.23,1.59-i*.23,i%2?roofA:roofB)
  tier(3.05,.08,.51,.51,bronze)
  if(style===0){
    tier(3.13,.37,.53,.065,roofA)
    tier(3.50,.24,.057,.006,bronze)
  }else if(style===1){
    // Medieval stone buttresses and a tall slate spire.
    for(let i=0;i<8;i++){
      const a=(i+.5)*Math.PI/4,x=1.76*Math.sin(a),z=1.76*Math.cos(a)
      add('clay',new T.BoxGeometry(.18,1.48,.26).rotateY(a),stone,x,1.22,z)
      add('clay',new T.BoxGeometry(.24,.14,.32).rotateY(a),stone,x,1.98,z)
    }
    tier(3.13,.22,.5,.36,slate)
    tier(3.35,.94,.36,.018,roofA)
    tier(4.29,.18,.035,.004,bronze)
    add('wood',new T.SphereGeometry(.05,10,7),bronze,0,4.49,0)
  }else if(style===2){
    // Industrial brick bell tower with iron details and a metal cap.
    add('clay',new T.BoxGeometry(.62,3.5,.62),stone,0,2.2,-1.55)
    add('clay',new T.BoxGeometry(.72,.16,.72),slate,0,4.03,-1.55)
    for(const y of [1.4,2.12,2.84]){
      add('wood',new T.BoxGeometry(.68,.055,.68),bronze,0,y,-1.55)
    }
    for(const y of [2.3,2.98,3.62]){
      add('clay',new T.BoxGeometry(.2,.32,.04),dark,0,y,-1.22)
      add('clay',new T.BoxGeometry(.04,.32,.2),dark,.33,y,-1.55)
    }
    tier(4.11,.38,.44,.12,roofA,0,-1.55,4)
    tier(4.49,.22,.028,.006,bronze,0,-1.55)
    tier(3.13,.42,.55,.47,slate)
    tier(3.55,.16,.55,.36,roofB)
  }else{
    // Modern lighthouse-like lantern with glass drum, flat rim and antenna.
    tier(3.13,.3,.52,.5,roofA)
    tier(3.43,.07,.62,.62,limestone)
    tier(3.5,.05,.66,.66,slate)
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4,x=.47*Math.sin(a),z=.47*Math.cos(a)
      add('clay',new T.BoxGeometry(.1,.26,.04).rotateY(a),slate,x,3.27,z)
    }
    tier(3.55,.8,.028,.012,bronze,0,0,8)
    for(const y of [3.82,4.06])add('wood',new T.BoxGeometry(.4,.034,.034),bronze,0,y,0)
    add('wood',new T.SphereGeometry(.055,10,7),bronze,0,4.37,0)
  }
  for(const [kind,batch] of Object.entries(parts)){
    const mesh=new T.Mesh(mergeGeometries(batch),finish(kind))
    mesh.castShadow=mesh.receiveShadow=true
    mesh.name='temple-'+kind
    root.add(mesh)
  }
  return root
}
export function templeModel(team,epoch=3){
  const style=epochStyle(epoch),key=team+'-'+style
  if(!models.has(key))models.set(key,sanctuary(team,style))
  return models.get(key).clone()
}
