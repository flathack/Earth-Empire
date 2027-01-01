import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {finish} from './house.js'
import {scenery,sceneryMesh} from './scenery.js'

const {sin,cos,PI}=Math
const v=(x,y,z)=>new T.Vector3(x,y,z)
const pitch=0x422c20, oak=0x98633c, worn=0xc39a68, hemp=0xb99868

// A double-ended lapstrake fishing boat, built in local metres around its
// waterline. The planking follows the same section curve as the ribs.
function section(t,u,side,offset=0){
  const fullness=Math.cos(t*PI/2)**.78
  const beam=.035+.575*fullness*sin(u*1.38)
  const sheer=.16*t*t+.052*t
  return v(t*(1.9+.12*u),-.24+.59*u+sheer,side*(beam+offset))
}
function parts(){
  const geometries=[]
  function add(g,color){
    const c=new T.Color(color)
    const rgb=new Float32Array(g.attributes.position.count*3)
    for(let i=0;i<rgb.length;i+=3)c.toArray(rgb,i)
    g.setAttribute('color',new T.BufferAttribute(rgb,3))
    geometries.push(g.index?g.toNonIndexed():g)
  }
  function tube(points,radius,color,segments=12){
    const curve=new T.CatmullRomCurve3(points)
    add(new T.TubeGeometry(curve,segments,radius,7),color)
  }
  function board(x,y,z,w,h,d,color,angle=0){
    add(new T.BoxGeometry(w,h,d).rotateY(angle).translate(x,y,z),color)
  }
  function mesh(name){
    const m=new T.Mesh(mergeGeometries(geometries),finish('wood'))
    m.name=name
    m.castShadow=m.receiveShadow=true
    return m
  }
  return {add,tube,board,mesh}
}
export function hull(){
  const {add,tube,board,mesh}=parts()
  for(const side of [-1,1]){
    for(let row=0;row<6;row++){
      const points=[],uv=[],faces=[]
      for(let j=0;j<=32;j++){
        const t=j/16-1
        const base=2*j
        for(const k of [0,1]){
          const u=(row+k)/6
          const p=section(t,u,side,k?0:.026)
          p.y-=k?0:.014
          points.push(...p.toArray())
          uv.push(row*.132+k*.115,j/14)
        }
        if(j)faces.push(base-2,base-1,base,base,base-1,base+1)
      }
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(points,3))
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
      g.setIndex(faces)
      g.computeVertexNormals()
      add(g,[pitch,pitch,0x704126,0x905837,0x835032,0xad7949][row])
    }
    const edge=u=>Array.from({length:25},(_,i)=>section(i/12-1,u,side))
    tube(edge(1),.038,worn,36)
    tube(edge(.67),.017,pitch,36)
    tube([section(side,0,0),section(side,.58,0),section(side,1,0).add(v(side*.04,.12,0))],.059,oak)
    for(const t of [-.78,-.56,-.35,-.12,.12,.35,.56,.78]){
      tube(Array.from({length:6},(_,i)=>section(t,i/5,side,-.037)),.026,oak)
    }
  }
  for(let i=-2;i<=2;i++)board(0,.026,i*.094,2.52-.21*Math.abs(i),.04,.09,i%2?oak:0xa1744c)
  for(const t of [-.56,0,.56]){
    const p=section(t,.85,1)
    board(p.x,p.y,0,.226,.045,p.z*2,worn)
    for(const side of [-1,1])board(p.x,p.y-.047,side*(p.z-.055),.29,.062,.066,pitch)
  }
  for(const side of [-1,1]){
    const z=side*.16
    tube([v(-1.26,.372,z),v(-.2,.34,z),v(.75,.35,z)],.025,worn)
    add(new T.SphereGeometry(1,14,8).scale(.32,.021,.081).translate(.99,.356,z),oak)
  }
  const cord=[]
  for(let i=0;i<100;i++){
    const a=i*.34,r=.068+.00088*i
    cord.push(v(-.53+cos(a)*r,.062+.003*sin(2*a),sin(a)*r))
  }
  tube(cord,.01,hemp,110)
  return mesh('fishing-skiff')
}

export function skiff(scene){
  const x=-11.2,z=2.52,imported=scenery('moored-skiff')
  if(imported){
    const [boat,mooring]=['body','poller'].map(name=>sceneryMesh(imported.get(name)))
    boat.name='fishing-skiff'
    mooring.name='mooring'
    mooring.position.copy(imported.get('poller').position).add(v(x,-.32,z))
    scene.add(boat,mooring)
    return swaying(boat,x,z)
  }
  const boat=hull()
  const mooring=parts()
  const post=v(x+2.25,.25,z+.72)
  mooring.add(new T.CylinderGeometry(.062,.092,1.72,10).translate(post.x,-.4,post.z),oak)
  for(let i=0;i<4;i++)mooring.add(new T.TorusGeometry(.074,.012,6,16).rotateX(PI/2).translate(post.x,.21+i*.024,post.z),hemp)
  mooring.tube([post,v(x+2.16,.114,z+.39),v(x+2.04,.245,z)],.015,hemp)
  scene.add(boat,mooring.mesh('mooring'))
  return swaying(boat,x,z)
}
function swaying(boat,x,z){
  function sway(t){
    boat.position.set(x,-.32+.014*sin(1.37*t),z+.025*sin(.83*t))
    boat.rotation.set(.021*cos(t*1.22),.012*sin(t*.83),.006*sin(t*1.13))
  }
  sway(0)
  return sway
}
