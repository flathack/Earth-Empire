import * as T from 'three'
import {kernel} from './kernel.js'
import {workshop} from './fishing.js'

const {PI,sin,cos}=Math
const paint=new Map(),templates=new Map()
const steel=new T.MeshStandardMaterial({vertexColors:true,metalness:.43,roughness:.48})
const stripe=new T.MeshStandardMaterial({roughness:.56})
const foam=new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.6,depthWrite:false})
const dark=0x202c33,edge=0x84949b,bronze=0xaf864d,white=0xe0e4d7
const half=[1.49,1.65,1.79],beam=[.232,.294,.335]
const tier=n=>Number.isInteger(n)&&n>=0&&n<3?n:0

// +Z is the bow. Station pairs are distance and radius as fractions of
// half-length and half-beam. The late hull has a separate pump jet duct.
function build(n,ocean){
  const rig=new T.Group(),body=workshop(),fine=workshop(),scope=workshop(),screw=workshop()
  const l=half[n],b=beam[n],coat=[0x69787c,0x43525a,0x334049][n]
  const length=ocean?kernel.hunter_bow(n):l
  const sx=ocean?[.915,.785,1.10][n]/b:1,sz=length/l
  const profile=[
    [[-.97,0],[-.89,.32],[-.71,.69],[-.42,.97],[-.25,1],[.34,1],[.62,.83],[.84,.5],[1,0]],
    [[-.97,0],[-.89,.28],[-.62,.71],[-.38,.95],[-.13,1],[.61,1],[.79,.94],[.9,.75],[.97,.45],[1,0]],
    [[-.96,0],[-.91,.37],[-.78,.53],[-.54,.86],[-.29,1],[.65,1],[.81,.94],[.93,.7],[.98,.42],[1,0]]
  ][n]
  const shell=new T.LatheGeometry(profile.map(([z,r])=>new T.Vector2(r*b,z*l)),24)
    .rotateX(PI/2).scale(1,.86,1)
  body.add(shell,coat,steel)
  function oval(w,x,y,z,rx,ry,rz,color,mat=steel){
    w.add(new T.CylinderGeometry(rx,rx,ry,18).scale(1,1,rz/rx).translate(x,y,z),color,mat)
  }
  function bar(a,c,r,color=edge){fine.spar(a,c,r,color,steel)}
  // Swept control surfaces, cruciform on early boats, X-tail on the last.
  for(let i=0;i<4;i++){
    const g=new T.BoxGeometry(.044,ocean?.38:.43,.32),p=g.attributes.position
    for(let k=0;k<p.count;k++)if(p.getY(k)>0)p.setZ(k,p.getZ(k)*.49-.107)
    g.computeVertexNormals()
    body.add(g.translate(0,.224,0).rotateZ(i*PI/2+(n===2?PI/4:0)).translate(0,0,-.725*l),coat,steel)
  }
  const top=[.53,.67,.59][n],z=[0,.265,.4][n]
  const sail=new T.CylinderGeometry(.098,.141,top-.12,22).scale(1,1,n===2?2.45:1.9)
  const p=sail.attributes.position
  for(let i=0;i<p.count;i++)p.setZ(i,p.getZ(i)+p.getY(i)*(n===2?-.43:-.13))
  sail.computeVertexNormals()
  body.add(sail.translate(0,(top+.12)/2,z),coat,steel)
  const cap=z-(top-.12)*(n===2?.215:.065),depth=n===2?.245:.19
  oval(body,0,top-.035,cap,.11,.08,depth,white,stripe)
  oval(body,0,top+.013,cap,.109,.022,depth,dark)
  if(ocean){
    // Dimensions below are metres. Counter the axis scales for round details.
    const hatch=cap+.08
    oval(body,0,top+.025,hatch,.33/sx,.038,.33/sz,edge)
    oval(fine,0,top+.05,hatch,.28/sx,.014,.28/sz,dark)
    fine.add(new T.TorusGeometry(.144,.014,6,24).rotateX(PI/2).scale(1/sx,1/sx,1/sz)
      .translate(0,top+.069,hatch),bronze,steel)
    for(let i=0;i<3;i++){
      const a=i*PI/3,x=.14*cos(a)/sx,d=.14*sin(a)/sz
      bar([-x,top+.069,hatch-d],[x,top+.069,hatch+d],.004,edge)
    }
    for(const side of [-1,1]){
      const x=side*b*.45,y=b*.79
      for(let j=0;j<7;j++){
        const at=(-.42+j*.145)*l
        bar([x,y,at],[x,y+.044,at],.005)
        if(j)bar([x,y+.044,at-.145*l],[x,y+.044,at],.004)
      }
      for(let j=0;j<24;j++){
        const at=(-.58+j*.048)*l
        fine.add(new T.SphereGeometry(.006,6,4).translate(side*b*.84,b*.464,at),edge,steel)
      }
    }
  }else oval(fine,0,top+.03,cap+.07,.056,.018,.056,edge)
  for(const s of [-1,1]){
    for(let i=0;i<4;i++)
      fine.add(new T.BoxGeometry(.009,.026,.036).translate(s*.11,top-.039,cap+i*.042-.063),dark,steel)
    // Flood slots and deck-edge safety markings.
    for(let i=0;i<15;i++){
      const u=i*.075-.49
      fine.add(new T.BoxGeometry(.012,.019,.066).rotateZ(-s*.58)
        .translate(s*b*.69,b*.61,u*l),dark,steel)
    }
    bar([s*.056,top,cap-.069],[s*.056,top+.16,cap-.069],.009)
    if(n===0){
      for(let i=0;i<8;i++){
        const a=i*.26-.94
        bar([s*.102,.187,a],[s*.102,.318,a],.006)
      }
      bar([s*.102,.318,-.94],[s*.102,.318,.88],.006)
      bar([0,top+.07,cap],[0,.193,s*1.27],.004,dark)
    }else{
      const y=n===1?.488:.102
      body.add(new T.BoxGeometry(.46,.036,.172).rotateY(s*.24)
        .translate(s*.233,y,n===1?z:l*.598),coat,steel)
    }
  }
  if(n===0){
    oval(body,0,.171,0,.16,.07,1.376,dark)
    oval(fine,0,.21,0,.151,.014,1.344,0x967555)
    oval(body,0,.273,.59,.056,.144,.069,coat)
    bar([0,.345,.51],[0,.378,.963],.018,dark)
    bar([-.073,.343,.605],[.073,.343,.605],.042)
  }else{
    body.add(new T.SphereGeometry(1,24,12).scale(b*.92,b*.79,l*.224).translate(0,0,l*.782),dark,steel)
    for(let i=0;i<3;i++){
      const at=-.227-i*.225
      oval(fine,0,b*.851,at,.087,.022,.087,edge)
      oval(fine,0,b*.851+.015,at,.071,.016,.071,dark)
      bar([-.047,b*.851+.026,at],[.047,b*.851+.026,at],.006,white)
    }
  }
  scope.spar([0,0,0],[0,.246,0],.014,n?edge:bronze,steel)
  scope.spar([0,.243,-.013],[0,.243,.058],.018,dark,steel)
  for(let i=0;i<5+n;i++){
    screw.add(new T.SphereGeometry(1,10,6).scale(.039,.088,.011)
      .rotateY(.6).translate(.025,.079,0).rotateZ(i*2*PI/(5+n)),bronze,steel)
  }
  if(n===2)body.add(new T.CylinderGeometry(.193,.185,.217,24,1,true)
    .rotateX(PI/2).translate(0,0,-l*.932),dark,steel)
  const detail=fine.finishBatch(),mast=scope.finishBatch(),rotor=screw.finishBatch()
  mast.position.set(0,top,cap-.026)
  rotor.position.z=-l*.956
  detail.add(mast,rotor)
  detail.name='hunter-detail'
  rig.add(body.finishBatch(),detail)
  rig.name='hunter-'+n
  rig.scale.set(sx,sx,sz)
  rig.position.y=-.32
  rig.userData.hunterLevel=n
  const trail=workshop()
  for(let i=0;i<44;i++){
    const t=i/44
    trail.add(new T.SphereGeometry(1,6,4).scale(.033+t*.023,.01,.054)
      .translate((i%2?1:-1)*(.063+t*.37+.053*sin(i*8)),0,-t*1.39),0xcae8e5,foam)
  }
  const wake=trail.finishBatch().children[0]
  wake.position.set(0,-.292,-length*.83)
  wake.castShadow=wake.receiveShadow=wake.visible=false
  const root=new T.Group()
  root.add(rig,wake)
  if(ocean)Object.assign(root.userData,{ocean:true,bow:length})
  return root
}

export function hunterModel(level,team,ocean=false){
  const n=tier(level),key=ocean?n+3:n
  if(!templates.has(key))templates.set(key,build(n,ocean))
  if(!paint.has(team)){
    const mat=stripe.clone()
    mat.color.set(team)
    paint.set(team,mat)
  }
  const root=templates.get(key).clone()
  root.traverse(part=>{if(part.material===stripe)part.material=paint.get(team)})
  root.children[1].raycast=()=>{}
  root.userData.hunter=true
  return root
}

export function hunterPose(node,e,seconds,distance,lite,moving){
  const [rig,wake]=node.children,detail=rig.children[1],t=seconds+e.id*.87
  rig.position.y=-.32+.015*sin(1.48*t)
  rig.rotation.set(.013*cos(1.27*t),0,.024*sin(1.56*t))
  detail.visible=!lite&&distance<=32
  if(detail.visible){
    detail.children.at(-2).rotation.y=sin(.94*t)*1.32
    detail.children.at(-1).rotation.z=seconds*(moving?19:1.2)
  }
  wake.visible=moving&&distance<=48
  if(wake.visible)wake.scale.set((.93+.12*cos(t*13))*rig.scale.x,1,(.95+.14*sin(t*9))*rig.scale.z)
}

export function hunterWreck(level,ocean=false){
  const n=tier(level),root=hunterModel(n,0x3c3934,ocean)
  root.name='hunter-wreck-'+n
  root.remove(root.children[1])
  root.children[0].children[1].visible=false
  root.userData.draftClass=8+n
  return root
}
