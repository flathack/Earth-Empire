import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {epochStyle} from './epoch-style.js'
import {styledLodge} from './lodges.js'

const {cos,sin,PI}=Math
const TAU=2*PI
const oak=0x785035, bark=0x533521, brass=0xe7bc65, sandstone=0xcab491
const templates=new WeakMap()
const styles=[
  {oak:0x785035,bark:0x533521,brass:0xe7bc65,sandstone:0xcab491,stoneDark:0x9b896f,stoneMid:0xb7a286,stoneLight:0xbdaa8a,baseLight:0xcdbb9c,roofA:0x466062,roofB:0x3d5354,woodLight:0xc2a674,woodLight2:0xcca370,woodDark:0x49453a,brassWood:0xa88c55,trimWood:0xb0925a},
  {oak:0x5f4a38,bark:0x42342a,brass:0x9a8a60,sandstone:0xc0b8a6,stoneDark:0x938d80,stoneMid:0xaaa493,stoneLight:0xc2bcaa,baseLight:0xbab4a3,roofA:0x4b555a,roofB:0x3b4348,woodLight:0xb7ab90,woodLight2:0xc7bca0,woodDark:0x3f3932,brassWood:0x8e8468,trimWood:0x9c9176},
  {oak:0x554235,bark:0x3c2d25,brass:0x687276,sandstone:0xb0684d,stoneDark:0x8c503b,stoneMid:0xb16a4f,stoneLight:0xc37b5d,baseLight:0xc98a6d,roofA:0x4f5b5f,roofB:0x6a7679,woodLight:0x9d8d77,woodLight2:0xb19f86,woodDark:0x34383a,brassWood:0x697276,trimWood:0x7d7669},
  {oak:0x677073,bark:0x454e51,brass:0x9aa6ac,sandstone:0xd2d7d4,stoneDark:0x98a2a2,stoneMid:0xafb7b5,stoneLight:0xcbd1cf,baseLight:0xc1c8c6,roofA:0x4d7180,roofB:0x6d96a4,woodLight:0xbdc7c6,woodLight2:0xd0d8d6,woodDark:0x3e4b50,brassWood:0x929ea3,trimWood:0xaab4b7},
]
function recolor(color,style){
  const p=styles[style]
  switch(color){
    case 0x785035: return p.oak
    case 0x533521: return p.bark
    case 0xe7bc65: return p.brass
    case 0xcab491: return p.sandstone
    case 0x9b896f: return p.stoneDark
    case 0xb7a286: return p.stoneMid
    case 0xbdaa8a: return p.stoneLight
    case 0xcdbb9c: return p.baseLight
    case 0x466062: return p.roofA
    case 0x3d5354: return p.roofB
    case 0xc2a674: return p.woodLight
    case 0xcca370: return p.woodLight2
    case 0x49453a: return p.woodDark
    case 0xa88c55: return p.brassWood
    case 0xb0925a: return p.trimWood
    case 0x9d6943: return p.oak
    case 0xbd8b52: return p.woodLight
    case 0x8e785b: return p.stoneDark
    default: return color
  }
}

// One draw per added material, regardless of the number of planks, stones
// and woven details. Reuse the lodge's procedural timber surface.
function craft(material,style=0){
  const pieces=[]
  function part(geometry,color,x,y,z,rotation=[0,0,0]){
    const g=geometry.index ? geometry.toNonIndexed() : geometry
    g.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(...rotation,'YXZ')))
    g.translate(x,y,z)
    const rgb=[],c=new T.Color(recolor(color,style))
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

function yard(tools,team,style=0){
  const p=styles[style]
  const {part,box,drum,beam,banner}=tools
  const {oak,bark,brass}=p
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
  if(style===1){
    // Medieval stone watchtower and gate pillars around the yard.
    const tx=1.58,tz=-1.35
    box(tx,1.65,tz,.88,3.3,.88,p.stoneMid)
    box(tx,3.36,tz,1.02,.16,1.02,p.stoneLight)
    for(const dx of [-1,1])for(const dz of [-1,1])box(tx+dx*.36,3.57,tz+dz*.36,.3,.32,.3,p.stoneMid)
    box(tx,2.58,tz+.455,.16,.46,.035,0x24201b)
    banner(tx,2.0,tz+.48,.34,.78,team)
    for(const sx of [-1,1]){
      box(sx*1.62,.78,1.9,.46,1.56,.46,p.stoneDark)
      box(sx*1.62,1.62,1.9,.58,.14,.58,p.stoneLight)
      banner(sx*1.62,1.22,2.15,.24,.55,team)
    }
  }else if(style===2){
    // Industrial brick boiler house, chimney and two gas lamps.
    const bx=1.9,bz=-.35
    box(bx,.85,bz,.9,1.7,1.35,p.sandstone)
    box(bx,1.76,bz,1.02,.13,1.47,p.roofB)
    box(bx,1.42,bz+.69,.42,.62,.035,p.roofB)
    banner(bx,1.14,bz+.715,.4,.38,team)
    const cx=1.55,cz=-1.45,ch=4.5
    drum(cx,ch/2,cz,.21,.25,ch,p.sandstone,8)
    for(const y of [2.5,3.3,4.05])drum(cx,y,cz,.27,.27,.07,p.roofB,8)
    drum(cx,ch+.07,cz,.29,.29,.14,p.brass,8)
    drum(cx,ch+.18,cz,.17,.17,.08,p.roofB,8)
    for(const sx of [-1.15,1.15]){
      beam([sx,.02,1.82],[sx,1.72,1.82],.028,p.roofB)
      box(sx,1.86,1.82,.22,.28,.22,0xf1d27a)
      box(sx,1.99,1.82,.27,.06,.27,p.roofB)
    }
  }else if(style===3){
    // Modern glass market kiosk with solar roof, concrete planters and mast.
    const kx=-1.82,kz=.72
    box(kx,1.0,kz,.84,2.0,1.0,p.stoneLight)
    box(kx,2.06,kz,1.0,.14,1.16,p.stoneDark)
    box(kx,2.16,kz,.84,.055,.96,0x1f394b)
    box(kx,1.15,kz+.505,.72,1.3,.045,0x1f394b)
    for(const dx of [-.24,0,.24])box(kx+dx,1.15,kz+.53,.035,1.3,.03,p.stoneDark)
    box(kx,1.86,kz+.53,.72,.16,.035,team)
    beam([1.58,.02,-1.35],[1.58,4.0,-1.35],.04,p.stoneDark)
    for(const y of [3.25,3.65])beam([1.18,y,-1.35],[1.98,y,-1.35],.025,p.brass)
    drum(1.58,4.06,-1.35,.04,.04,.12,p.brass,8)
    for(const sx of [-1.05,1.05]){
      box(sx,.24,2.04,.52,.44,.42,p.stoneMid)
      box(sx,.47,2.04,.46,.05,.36,0x5f8044)
    }
  }
}

function citadel(tools,team,style=0){
  const p=styles[style]
  const {part,box,drum,beam,banner}=tools
  const {oak,bark,brass,sandstone}=p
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
  if(style===1){
    // Medieval central stone keep with slate spire and battlements.
    const tx=0,tz=-1.72,th=6.2
    box(tx,th/2,tz,1.05,th,1.05,p.stoneMid)
    box(tx,th+.08,tz,1.2,.16,1.2,p.stoneLight)
    for(const dx of [-1,1])for(const dz of [-1,1])box(tx+dx*.43,th+.32,tz+dz*.43,.32,.32,.32,p.stoneMid)
    box(tx,5.1,tz+.53,.16,.5,.035,0x24201b)
    box(tx,4.2,tz+.53,.16,.5,.035,0x24201b)
    banner(tx,3.5,tz+.56,.42,.95,team)
    part(new T.ConeGeometry(.78,1.15,4),p.roofA,tx,th+.72,tz,[0,PI/4,0])
    part(new T.SphereGeometry(.08,10,7),p.brass,tx,th+1.34,tz)
  }else if(style===2){
    // Industrial brick smokestacks and iron roof vents.
    for(const side of [-1,1]){
      const x=side*1.72,z=-1.48,h=6.9
      drum(x,h/2,z,.22,.27,h,p.sandstone,8)
      for(const y of [3.6,4.7,5.8,6.6])drum(x,y,z,.29,.29,.075,p.roofB,8)
      drum(x,h+.09,z,.31,.31,.14,p.brass,8)
      drum(x,h+.2,z,.18,.18,.08,p.roofB,8)
      box(side*1.15,.78,2.35,.36,.55,.36,p.roofB)
      box(side*1.15,1.08,2.35,.42,.07,.42,p.brass)
    }
  }else if(style===3){
    // Modern glass wing with solar roof and antenna mast.
    const wx=2.18,wz=-.2
    box(wx,2.1,wz,1.25,4.2,2.45,p.stoneLight)
    box(wx,4.26,wz,1.4,.14,2.6,p.stoneDark)
    box(wx+.635,2.15,wz,.045,2.4,1.95,0x1f394b)
    box(wx,2.15,wz+1.235,1.0,2.4,.045,0x1f394b)
    for(const y of [1.2,2.2,3.2])box(wx,y,wz+1.265,1.06,.06,.03,p.stoneDark)
    for(const z of [-.5,.05,.6])box(wx+.665,2.15,wz+z,.03,2.4,.06,p.stoneDark)
    box(wx,2.9,wz+1.265,.94,.15,.035,team)
    for(const dz of [-.7,.7])box(wx,4.36,wz+dz,1.1,.06,1.15,0x1f394b)
    for(const dx of [-.35,0,.35])box(wx+dx,4.4,wz+.7,.04,.03,1.18,p.brass)
    beam([-1.55,3.4,-1.35],[-1.55,7.1,-1.35],.045,p.stoneDark)
    for(const y of [6.1,6.65])beam([-1.95,y,-1.35],[-1.15,y,-1.35],.028,p.brass)
    drum(-1.55,7.18,-1.35,.055,.055,.14,p.brass,8)
  }
}

export function civicModel(stage,house,team,epoch=3){
  if(stage!=='settlement'&&stage!=='capital')throw new RangeError('Unknown civic stage')
  if(!templates.has(house))templates.set(house,new Map())
  const style=epochStyle(epoch),cache=templates.get(house),key=stage+'-'+team+'-'+style
  if(!cache.has(key)){
    const root=new T.Group(),hall=new T.Group(),lodge=styledLodge(house,epoch)
    const tools=craft(lodge.getObjectByName('Timber').material,style)
    if(stage==='capital'){
      lodge.scale.set(.556,.798,.502)
      lodge.position.set(0,.438,-.15)
      citadel(tools,team,style)
    }else{
      lodge.scale.set(.383,.515,.36)
      lodge.position.set(-.159,0,-.423)
      yard(tools,team,style)
      for(const s of [-1,1])for(const d of [-1,1])
        tools.banner(-.159+s*.728,.79,-.423+d*1.242,.265,.839,team,d)
    }
    hall.add(lodge)
    root.add(hall,tools.finish())
    cache.set(key,root)
  }
  return cache.get(key).clone()
}
