import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

const {cos,sin,PI}=Math
const TAU=2*PI
const oak=0x785035, bark=0x533521, brass=0xe7bc65, sandstone=0xcab491
const templates=new WeakMap()

// One draw per added material, regardless of the number of planks, stones
// and woven details. Reuse the lodge's procedural timber surface.
function craft(material){
  const pieces=[]
  function part(geometry,color,x,y,z,rotation=[0,0,0]){
    const g=geometry.index ? geometry.toNonIndexed() : geometry
    g.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(...rotation,'YXZ')))
    g.translate(x,y,z)
    const rgb=[],c=new T.Color(color)
    const {position,uv}=g.attributes
    for(let i=0;i<position.count;i++){
      const shade=.91+.09*sin(i*1.3+x+z)
      rgb.push(c.r*shade,c.g*shade,c.b*shade)
      uv.setXY(i,uv.getX(i)*.67+x,uv.getY(i)*.67+y)
    }
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    pieces.push(g)
  }
  function box(x,y,z,w,h,d,color,angle=0){
    part(new T.BoxGeometry(w,h,d),color,x,y,z,[0,angle,0])
  }
  function drum(x,y,z,rt,rb,h,color,n=12){
    part(new T.CylinderGeometry(rt,rb,h,n),color,x,y,z)
  }
  function beam(a,b,r,color){
    const from=new T.Vector3(...a),to=new T.Vector3(...b)
    const d=to.clone().sub(from)
    const g=new T.CylinderGeometry(r*.91,r,d.length(),8)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.normalize()))
    part(g,color,...from.lerp(to,.5).toArray())
  }
  function banner(x,y,z,w,h,team,side=1){
    const cloth=new T.PlaneGeometry(w,h,12,4)
    const p=cloth.attributes.position
    for(let i=0;i<p.count;i++){
      const u=p.getX(i)/w,v=.5-p.getY(i)/h
      p.setY(i,p.getY(i)-v**6*(.5-Math.abs(u))*w*.49)
      p.setZ(i,.013*sin(16*u+v)+.009*v*v)
    }
    cloth.computeVertexNormals()
    part(cloth,team,x,y,z,[0,side===1?0:PI,0])
    for(const dy of [-.42,.39])box(x,y+h*dy,z+.027*side,w,.029,.012,brass)
    part(new T.BoxGeometry(w*.43,w*.43,.018),brass,x,y,z+.031*side,[0,0,PI/4])
    part(new T.BoxGeometry(w*.23,w*.23,.013),team,x,y,z+.048*side,[0,0,PI/4])
    beam([x-w*.61,y+h*.51,z],[x+w*.61,y+h*.51,z],.029,oak)
  }
  function finish(){
    const mesh=new T.Mesh(mergeGeometries(pieces),material)
    mesh.castShadow=mesh.receiveShadow=true
    return mesh
  }
  return {part,box,drum,beam,banner,finish}
}

function yard(tools,team){
  const {part,box,drum,beam,banner}=tools
  // Branch fence around the yard with an open approach to the entrance.
  const posts=[]
  for(let i=0;i<=26;i++){
    const a=.72+i*(TAU-1.44)/26,x=2.41*sin(a),z=2.41*cos(a)
    drum(x,.302,z,.047,.061,.67+.092*sin(i*17),oak,8)
    posts.push([x,z])
    if(i===0)continue
    const [px,pz]=posts[i-1]
    for(const y of [.23,.446])beam([px,y,pz],[x,y+.018*sin(i),z],.037,bark)
  }
  // Pole-mounted awning, hand-cut rack and split timber.
  for(const z of [-1.23,.17]){
    for(const x of [1.01,1.91])drum(x,.66,z,.047,.057,1.36,oak,8)
    beam([.99,1.34,z],[1.97,1.11,z],.044,oak)
    beam([1.51,1.21,z],[1.91,.73,z],.035,bark)
  }
  for(let i=0;i<9;i++){
    const z=-1.24+i*.177
    part(new T.BoxGeometry(1.09,.041,.176),i%4?0xc2a674:team,1.47,1.272,z,[0,0,-.249])
  }
  for(let j=0;j<3;j++)for(let i=0;i<4-j;i++){
    const x=1.28+.17*i+j*.085,y=.091+.146*j,z=.287+.036*sin(i*3+j)
    beam([x,y,-1.13],[x,y,z],.089,i%2?bark:oak)
    beam([x,y,z],[x,y,z+.008],.071,0xcca370)
  }
  // Coopers’ barrels and the meeting standard.
  for(const [x,z,r] of [[-.95,1.12,.224],[-1.42,.98,.18],[-1.31,1.5,.205],[1.2,1.25,.182]]){
    drum(x,r*.58,z,r,r*.86,r*1.16,oak)
    drum(x,r*1.73,z,r*.86,r,r*1.16,0x9d6943)
    drum(x,r*2.35,z,r*.82,r*.85,r*.105,0xbd8b52)
    for(const h of [.31,1.16,2.01]){
      const radius=r*(h===1.16?1.034:.936)
      drum(x,h*r,z,radius,radius,.034,0x49453a)
    }
  }
  const x=-1.58,z=1.71
  drum(x,1.26,z,.045,.072,2.57,bark)
  drum(x,2.619,z,.006,.088,.212,brass)
  beam([x,2.322,z],[x+.77,2.322,z],.034,oak)
  banner(x+.382,1.841,z,.559,.94,team)
}

function citadel(tools,team){
  const {part,box,drum,beam,banner}=tools
  // Raised courses, dressed-stone steps and a central runner.
  for(let i=0;i<3;i++){
    const span=3.79-.19*i,y=.066+i*.154
    box(0,y,-.132,span,.158,span+.18,i===2?sandstone:0x9b896f)
    for(const sign of [-1,1])for(let j=0;j<8;j++){
      const x=span*((j+.5)/8-.5),color=(i+j)%3?0xb7a286:0xbdaa8a
      box(x,y,-.132+sign*(span*.5+.106),span/8-.012,.15,.058,color)
      box(sign*(span*.5+.023),y,-.132+x,.052,.145,span/8-.012,color)
    }
  }
  for(let i=0;i<4;i++){
    const h=.11*(i+1),z=2.64-.198*i
    box(0,h*.5,z,1.46-i*.084,h,.213,sandstone)
    box(0,h+.009,z,.625,.018,.209,team)
    box(0,h+.022,z+.085,.632,.013,.022,brass)
  }
  for(const side of [-1,1]){
    // Twin octagonal gate towers with an open timber lookout level.
    const x=side*1.589,z=1.118
    drum(x,.57,z,.493,.553,.52,0xcdbb9c,8)
    drum(x,1.559,z,.413,.48,1.72,sandstone,8)
    for(let i=0;i<6;i++)drum(x,.795+.285*i,z,.49-.0095*i,.49-.0095*i,.033,0x8e785b,8)
    drum(x,2.466,z,.54,.445,.209,oak,8)
    drum(x,2.577,z,.546,.542,.055,brass,8)
    for(let j=0;j<8;j++){
      const a=j*PI/4,px=x+sin(a)*.422,pz=z+cos(a)*.422
      drum(px,2.99,pz,.049,.052,.865,bark,8)
      beam([x+sin(a-.59)*.438,2.64,z+cos(a-.59)*.438],[px,3.027,pz],.027,oak)
      drum(px,3.365,pz,.071,.061,.109,brass,8)
    }
    drum(x,3.453,z,.622,.565,.1,bark,8)
    for(let i=0;i<5;i++){
      const r=.649-.117*i
      drum(x,3.56+.129*i,z,r-.14,r,.162,i%2?0x466062:0x3d5354,8)
    }
    drum(x,4.234,z,.02,.111,.319,brass,8)
    for(let i=0;i<8;i++){
      const a=i*PI/4
      beam([x+.655*sin(a),3.49,z+.655*cos(a)],[x,4.17,z],.018,0xa88c55)
    }
    banner(x,1.735,z+.495,.602,1.39,team)
    // Gold trim on the ridge, flanking supports and covered doors.
    for(const facing of [-1,1]){
      const gable=-.15+facing*1.724
      beam([side*1.57,2.288,gable],[0,4.991,gable],.067,brass)
      banner(side*1.055,1.661,gable,.422,1.281,team,facing)
      for(let j=0;j<4;j++){
        const px=side*(.056+j*.099)
        box(px,1.44,-.15+1.535*facing,.092,1.78,.057,j%2?oak:bark)
      }
      for(const y of [.729,1.432,2.187])box(.226*side,y,-.15+1.578*facing,.41,.049,.052,0xb0925a)
    }
  }
  // Embossed sun discs on both gables.
  for(const d of [-1,1]){
    const z=-.15+d*1.752
    part(new T.CylinderGeometry(.427,.427,.08,32),team,0,3.137,z,[PI/2,0,0])
    part(new T.TorusGeometry(.396,.029,6,36),brass,0,3.137,z+d*.05)
    for(let i=0;i<12;i++){
      const a=TAU*i/12
      part(new T.ConeGeometry(.049,.231,5),brass,.227*sin(a),3.137+.227*cos(a),z+d*.065,[0,0,-a])
    }
    part(new T.SphereGeometry(.138,12,8),brass,0,3.137,z+d*.063)
  }
}

export function civicModel(stage,house,team){
  if(stage!=='settlement'&&stage!=='capital')throw new RangeError('Unknown civic stage')
  if(!templates.has(house))templates.set(house,new Map())
  const cache=templates.get(house),key=stage+'-'+team
  if(!cache.has(key)){
    const root=new T.Group(),hall=new T.Group(),lodge=house.clone()
    const tools=craft(lodge.getObjectByName('Timber').material)
    if(stage==='capital'){
      lodge.scale.set(.556,.798,.502)
      lodge.position.set(0,.438,-.15)
      citadel(tools,team)
    }else{
      lodge.scale.set(.383,.515,.36)
      lodge.position.set(-.159,0,-.423)
      yard(tools,team)
      for(const s of [-1,1])for(const d of [-1,1])
        tools.banner(-.159+s*.728,.79,-.423+d*1.242,.265,.839,team,d)
    }
    hall.add(lodge)
    root.add(hall,tools.finish())
    cache.set(key,root)
  }
  return cache.get(key).clone()
}
