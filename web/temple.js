import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {finish} from './house.js'

// A freestanding octagonal sanctuary with a stepped plinth, eight columns,
// glazed roof, open lantern and two banners framing the entrance.
const models=new Map()
function sanctuary(team){
  const root=new T.Group(),parts={clay:[],wood:[],reed:[]}
  const stone=0xc4ad8e,limestone=0xe1ccaa,slate=0x465766,bronze=0xb57b37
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
  add('wood',new T.BoxGeometry(.61,1.2,.12),0x523626,0,1.05,.81)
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
  for(let i=0;i<6;i++)tier(2.18+i*.093,.099,1.86-i*.23,1.59-i*.23,i%2?0x266964:0x327673)
  tier(3.05,.08,.51,.51,bronze)
  tier(3.13,.37,.53,.065,0x29605c)
  tier(3.50,.24,.057,.006,bronze)
  for(const [kind,batch] of Object.entries(parts)){
    const mesh=new T.Mesh(mergeGeometries(batch),finish(kind))
    mesh.castShadow=mesh.receiveShadow=true
    mesh.name='temple-'+kind
    root.add(mesh)
  }
  return root
}
export function templeModel(team){
  if(!models.has(team))models.set(team,sanctuary(team))
  return models.get(team).clone()
}
