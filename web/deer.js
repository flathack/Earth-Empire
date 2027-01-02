import * as T from 'three'
import {scenery} from './scenery.js'

// Local +Z is the nose. Build each articulated part as one indexed mesh.
// Instances share the coat, individually coloured surfaces and all geometry.
const {sin,cos,PI}=Math
const rigs=new WeakMap()
const parts=new Map()
const chestnut=0xa46138,russet=0xb57145,umber=0x613d2b,cream=0xe6cc9f,
  belly=0xc39c73,hooves=0x372b24,velvet=0x835b37,ivory=0xe0c49a

function fur(){
  const n=256,pixels=new Uint8Array(n*n*4)
  let seed=217
  // Short overlapping fibres follow the longitudinal UVs of each section.
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const coat=new Float32Array(n*n).fill(201)
  for(let i=0;i<18000;i++){
    const x=random()*n,y=random()*n,lean=random()-.5,shade=random()*76-32
    for(let j=0;j<9;j++){
      const offset=((Math.floor(y+j)%n)*n)+Math.floor(x+lean*j+n)%n
      coat[offset]+=shade*sin(PI*j/9)
    }
  }
  for(let i=0;i<coat.length;i++){
    const light=Math.min(255,Math.max(100,coat[i]))
    pixels.set([light,light,light,255],i*4)
  }
  const map=new T.DataTexture(pixels,n,n)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  return new T.MeshStandardMaterial({map,vertexColors:true,roughness:.88,bumpMap:map,bumpScale:.0005})
}

function geometry(build){
  const pos=[],tints=[],uv=[],indices=[]
  // Sections are [z, y, lateral radius, dorsoventral radius, colour, x].
  function sweep(rows,sides=12,pattern){
    const points=rows.map(([z,y,,,,x=0])=>new T.Vector3(x,y,z))
    let u=new T.Vector3(1,0,0),length=0
    rows.forEach(([, ,width,depth,tint],i)=>{
      const p=points[i],last=points[i-1]??p,next=points[i+1]??p
      const axis=next.clone().sub(last).normalize()
      if(Math.abs(axis.dot(u))>.97)u.set(0,0,1)
      const v=new T.Vector3().crossVectors(axis,u).normalize()
      u.crossVectors(v,axis).normalize()
      length+=last.distanceTo(p)
      for(let j=0;j<sides;j++){
        const a=2*PI*j/sides,x=cos(a),y=sin(a)
        const q=p.clone().addScaledVector(u,x*width).addScaledVector(v,y*depth)
        const color=new T.Color(tint)
        if(pattern)pattern(color,y,i)
        color.multiplyScalar(.96+.035*cos(7*i+11*j))
        pos.push(q.x,q.y,q.z)
        tints.push(color.r,color.g,color.b)
        uv.push(j/sides,length*.68)
        if(i>0){
          const from=pos.length/3-1-sides,to=from+(j+1===sides?1-sides:1)
          indices.push(from,to,from+sides,to,to+sides,from+sides)
        }
      }
    })
  }
  build(sweep)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(tints,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

let material
function part(parent,name,build,x=0,y=0,z=0,piece){
  const imported=scenery('deer')?.get(piece)?.levels[1]
  if(!imported&&!parts.has(name))parts.set(name,geometry(build))
  const node=new T.Mesh(imported?.geometry??parts.get(name),imported?.material??(material??=fur()))
  node.name=name
  node.castShadow=node.receiveShadow=true
  node.position.set(x,y,z)
  parent.add(node)
  return node
}

function trunk(sweep){
  sweep([[-.75,.91,0,0,cream],[-.72,.92,.11,.15,cream],
    [-.645,.914,.19,.207,belly],[-.55,.913,.224,.24,russet],
    [-.44,.925,.218,.232,chestnut],[-.31,.92,.18,.203,russet],
    [-.175,.888,.195,.214,russet],[.01,.87,.217,.227,russet],
    [.15,.873,.22,.24,chestnut],[.285,.891,.217,.254,0x844a2b],
    [.4,.9,.214,.26,umber],[.487,.913,.199,.239,0x553321],
    [.567,.938,.16,.193,0x563320],[.655,.972,0,0,umber]],24,(c,y,i)=>{
      if(y>.83)c.lerp(new T.Color(umber),(y-.83)*3.1)
      if(y<-.57)c.lerp(new T.Color(i<10?cream:umber),(-y-.57)*1.95)
    })
  sweep([[-.66,1.05,0,0,umber],[-.723,1.02,.054,.04,chestnut],
    [-.776,.968,.05,.033,belly],[-.792,.9,.026,.015,cream],[-.787,.875,0,0,cream]])
}

function mane(sweep){
  sweep([[-.059,-.075,0,0,umber],[-.03,-.055,.153,.177,umber],[.029,.014,.175,.204,umber],
    [.113,.112,.16,.203,0x523323],[.201,.223,.139,.176,0x5c3a28],
    [.278,.325,.119,.14,umber],[.341,.42,.099,.108,0x845135],
    [.382,.488,.075,.079,umber],[.4,.51,0,0,umber]],20,
    (c,y,i)=>{if(i>4&&y<-.55)c.lerp(new T.Color(cream),-.8*y)})
}

function antlers(sweep,s){
  function tine(rows){
    sweep(rows.map(([x,y,z,r,c=velvet])=>[z,y,r,r,c,s*x]),8)
  }
  tine([[.052,.051,.003,.026],[.073,.124,-.012,.03],[.123,.191,-.043,.022],
    [.19,.287,-.109,.021],[.231,.354,-.186,.02],[.259,.443,-.289,.016],
    [.248,.528,-.35,.012,belly],[.219,.607,-.362,0,ivory]])
  tine([[.082,.141,-.021,.018],[.094,.177,.042,.016],[.101,.21,.122,.01,belly],
    [.093,.264,.17,0,ivory]])
  tine([[.145,.223,-.067,.017],[.166,.275,-.017,.014],[.178,.353,.011,.01,belly],
    [.17,.418,.061,0,ivory]])
  tine([[.226,.347,-.185,.015],[.24,.412,-.138,.013],[.245,.49,-.103,.008,belly],
    [.226,.565,-.065,0,ivory]])
  tine([[.254,.44,-.286,.014],[.275,.508,-.27,.011],[.291,.57,-.237,.008,belly],
    [.29,.628,-.199,0,ivory]])
  tine([[.244,.517,-.344,.011],[.297,.539,-.38,.009,belly],[.341,.58,-.407,0,ivory]])
}

function skull(sweep){
  sweep([[-.1,.023,0,0,umber],[-.065,.017,.089,.092,umber],
    [.012,.017,.114,.117,0x714127],[.068,.011,.113,.121,0x875338],
    [.121,-.016,.098,.104,0x935c39],[.178,-.051,.075,.091,0x825239],
    [.248,-.102,.062,.066,0x86563d],[.297,-.131,.064,.057,belly],
    [.327,-.143,.047,.045,0x392c25],[.345,-.15,0,0,hooves]],18,
    (c,y)=>{if(y<-.65)c.lerp(new T.Color(cream),-y*.93)})
  sweep([[.293,-.115,.049,.043,hooves],[.324,-.126,.061,.041,0x251e1a],
    [.35,-.145,.044,.032,0x181818],[.364,-.15,0,0,hooves]])
  for(const s of [-1,1]){
    antlers(sweep,s)
    const x=.104*s
    sweep([[.044,.027,0,0,umber,x],[.066,.038,.011,.008,0xb78658,x],[.09,.039,.012,.008,0xb78658,x],
      [.137,.025,0,0,belly,x]],10)
    sweep([[.057,.017,0,0,hooves,x],[.079,.012,.017,.017,0x170f0b,x],
      [.092,.012,.015,.016,0x1e150f,x],[.119,.002,0,0,hooves,x]],10)
    sweep([[.078,.017,0,0,cream,s*.12],[.083,.019,.003,.003,0xffffff,s*.12],
      [.086,.018,0,0,cream,s*.12]],6)
    sweep([[.29,-.162,0,0,hooves,s*.058],[.31,-.17,.003,.004,hooves,s*.057],
      [.346,-.177,0,0,hooves,s*.027]],6)
  }
}

function ear(sweep){
  sweep([[0,0,.02,.018,umber],[0,.05,.042,.026,russet],[0,.11,.05,.025,belly],
    [0,.163,.033,.014,umber],[0,.208,0,0,0x382519]],12,
    (c,y)=>{if(y>.36)c.lerp(new T.Color(cream),y)})
}

function thigh(sweep){
  sweep([[0,.19,0,0,chestnut],[-.014,.115,.091,.124,chestnut],
    [0,.02,.11,.148,russet],[.026,-.074,.108,.146,russet],
    [.068,-.168,.087,.124,chestnut],[.089,-.24,.065,.08,belly],
    [.042,-.335,.046,.069,chestnut],[-.005,-.438,.028,.048,umber],
    [0,-.498,.031,.034,chestnut],[0,-.538,0,0,umber]],14)
}
function forearm(sweep){
  sweep([[0,.162,0,0,umber],[.005,.051,.081,.099,umber],
    [-.021,-.085,.071,.091,0x734324],[-.042,-.177,.059,.075,0x874c29],
    [-.012,-.29,.038,.058,russet],[0,-.4,.024,.033,umber],
    [0,-.455,.029,.036,chestnut],[0,-.49,0,0,umber]])
}
function shin(sweep){
  sweep([[0,.04,0,0,umber],[0,0,.029,.035,chestnut],
    [0,-.094,.022,.026,0x945a38],[0,-.24,.019,.024,chestnut],
    [-.007,-.305,.026,.032,umber],[0,-.345,.026,.029,belly],
    [.007,-.38,.027,.035,umber],[.008,-.4,0,0,hooves]],10)
}
function hoof(sweep){
  for(const s of [-1,1])sweep([[0,.023,0,0,umber,s*.012],[.004,.003,.013,.028,hooves,s*.012],
    [.014,-.029,.017,.049,hooves,s*.016],[.018,-.046,.016,.051,0x2e2521,s*.017],
    [.02,-.05,0,0,hooves,s*.017]],8)
}

// Herds differ by climate: red deer, reindeer, gazelles and dark jungle deer.
const coats=[null,[[.62,1.5,2.9],1.12],[[1.35,1.95,2.1],.84],[[.66,.62,.66],1.06]]
const tinted=new Map()
function dyed(source,climate){
  const key=source.uuid+climate
  if(!tinted.has(key)){
    const material=source.clone()
    material.color.setRGB(...coats[climate][0]).multiply(source.color)
    tinted.set(key,material)
  }
  return tinted.get(key)
}

export function deer(dead=false,climate=0){
  const root=new T.Group()
  const body=part(root,'body',trunk,0,0,0,'body')
  const neck=part(body,'mane',mane,0,.966,.433,'hals')
  const head=part(neck,'skull',skull,0,.485,.382,'kopf')
  const ears=[],legs=[]
  for(const side of [-1,1]){
    ears.push(part(head,'ear',ear,.083*side,.025,-.054,side>0?'ohrr':'ohrl'))
    for(const back of [false,true]){
      const leg=(side>0?2:0)+Number(back)
      const arm=part(body,back?'thigh':'forearm',back?thigh:forearm,
        side*(back?.129:.126),back?.902:.881,back?-.49:.403,'bein'+leg)
      const shank=part(arm,'shin',shin,0,back?-.5:-.455,0,'schien'+leg)
      const foot=part(shank,'hoof',hoof,0,-.38,0,'huf'+leg)
      legs.push({arm,shank,foot,side,back})
    }
  }
  rigs.set(root,{body,neck,head,ears,legs,dead})
  if(dead){
    body.rotation.z=PI/2
    body.position.set(.785,.224,0)
    neck.rotation.x=.61
    head.rotation.set(-.32,-.38,-.36)
    ears[0].rotation.z=.34
    ears[1].rotation.z=-.8
    for(const {arm,shank,foot,side,back} of legs){
      // Rest the underside thigh against the ground alongside the ribcage.
      if(back&&side<0)arm.position.x=-.111
      arm.rotation.x=back?.44+side*.24:-.49+side*.23
      shank.rotation.x=back?-.74:1.55+side*.32
      foot.rotation.x=-.19
    }
  }else deerPose(root,0,false,0)
  if(coats[climate]){
    root.scale.setScalar(coats[climate][1])
    root.traverse(mesh=>{
      if(!mesh.isMesh)return
      mesh.userData.coat=source=>dyed(source,climate)
      mesh.material=dyed(mesh.material,climate)
    })
  }
  return root
}

// Keep the two authoritative samples separate from the rendered transform.
// A replay seek or return from fog must never be treated as a long stride.
export function deerSample(node,e,tick,continuous){
  const rig=rigs.get(node),prev=rig.sample
  if(prev?.tick===tick&&prev.x===e.x&&prev.z===e.z)return
  const link=prev&&continuous&&tick>prev.tick
  const x0=link?prev.x:e.x,z0=link?prev.z:e.z
  const length=Math.hypot(e.x-x0,e.z-z0)
  const walked=link?prev.walked+prev.length:0
  const angle=length?Math.atan2(e.x-x0,e.z-z0):e.facing??(link?prev.angle:node.rotation.y)
  const turning=link&&prev.angle!==angle
  rig.sample={x0,z0,x:e.x,z:e.z,tick,length,walked,angle,
    fromAngle:turning?node.rotation.y:link?prev.fromAngle:angle,
    turned:turning||!link?tick:prev.turned,
    changed:link&&!!length===!!prev.length?prev.changed:tick,
    duration:link?tick-prev.tick:1}
}

export function animateDeer(node,progress,height){
  const s=rigs.get(node).sample
  const f=T.MathUtils.clamp(progress,0,1)
  const x=T.MathUtils.lerp(s.x0,s.x,f),z=T.MathUtils.lerp(s.z0,s.z,f)
  node.position.set(x,height(x,z),z)
  const tick=s.tick-(1-f)*s.duration
  const ease=T.MathUtils.smoothstep(tick-s.changed+s.duration,0,3)
  const delta=s.angle-s.fromAngle
  node.rotation.y=s.fromAngle+Math.atan2(sin(delta),cos(delta))*T.MathUtils.smoothstep(tick-s.turned+s.duration,0,4)
  const weight=s.length?ease:s.walked?1-ease:0
  deerPose(node,tick*.1,weight,node.userData.id,s.walked+s.length*f,height)
}

// Four-beat walk. During stance each hoof moves backwards by exactly the
// distance the body advances. A cubic return keeps speed continuous at lift-off.
export function deerPose(node,time,moving,id=0,distance=time*.6,height){
  const rig=rigs.get(node)
  if(!rig||rig.dead)return
  const {body,neck,head,ears,legs}=rig
  const t=time+id*.579,walk=Number(moving)
  const cycle=distance/.6,phase=cycle*2*PI
  let rise=T.MathUtils.lerp(.003*sin(3*t),-.034+.006*cos(4*phase),walk)
  const c=cos(node.rotation.y),s=sin(node.rotation.y)
  for(const leg of legs){
    const {arm,back,side}=leg
    const step=(cycle+(side===1?.5:0)+(back?0:.25))%1
    const swing=Math.max(0,(step-.75)*4)
    const stride=.6*(.375-step+T.MathUtils.smoothstep(swing,0,1))
    leg.z=(back?-.085:.01)+T.MathUtils.lerp(.037*side,stride,walk)
    leg.lift=.092*walk*sin(PI*swing)**2
    const u=arm.position.x,v=arm.position.z+leg.z
    const ground=height?height(node.position.x+c*u+s*v,node.position.z-s*u+c*v)-node.position.y:0
    leg.level=ground+.06001+leg.lift
    const length=(back?.5:.455)+.38
    rise=Math.min(rise,leg.level+Math.sqrt(length*length-leg.z*leg.z)-arm.position.y)
  }
  body.position.y=rise
  let graze=T.MathUtils.smoothstep(sin(t*.61),.09,.69)
  if(height&&graze>0){
    // Leave room for the muzzle when the hillside rises ahead of the feet.
    const uphill=height(node.position.x+s*.85,node.position.z+c*.85)-node.position.y
    graze*=1-T.MathUtils.clamp((uphill+Math.max(0,-rise))*1.6,0,.7)
  }
  neck.rotation.x=T.MathUtils.lerp(.025+graze*2.03+.017*sin(t*4),.39+.045*sin(2*phase),walk)
  head.rotation.x=T.MathUtils.lerp(graze*1.02+.037*sin(2*t),.055,walk)-neck.rotation.x
  head.rotation.y=.097*sin(t*1.7)
  for(let i=0;i<ears.length;i++){
    const pinna=ears[i]
    pinna.rotation.z=(i?-1:1)*(.94+.13*sin(t*3+i))
    pinna.rotation.x=-.29+.17*cos(t*4+i)
  }
  for(const {arm,shank,foot,back,z,lift,level} of legs){
    const a=back?.5:.455,b=.38,y=arm.position.y+rise-level
    const bend=(back?-1:1)*Math.acos(T.MathUtils.clamp((y*y+z*z-a*a-b*b)/(2*a*b),-1,1))
    arm.rotation.x=-Math.atan2(z,y)-Math.atan2(b*sin(bend),a+b*cos(bend))
    shank.rotation.x=bend
    foot.rotation.x=-bend-arm.rotation.x-lift*2
  }
}

// Capture only the last visible pose. A first sighting of an already fallen
// animal (including a load or replay seek) keeps the static carcass model.
export function beginDeerFall(node,previous,tick){
  const rig=rigs.get(node),live=rigs.get(previous)
  if(!rig?.dead||!live||live.dead)return
  const tracks=[]
  function joint(target,source,start,end,fold){
    tracks.push({target,start,end,fold,initialX:source.rotation.x,finalX:target.rotation.x,from:source.quaternion.clone(),to:target.quaternion.clone(),
      origin:source.position.clone(),rest:target.position.clone()})
  }
  joint(rig.body,live.body,.18,.79)
  joint(rig.neck,live.neck,.08,.91)
  joint(rig.head,live.head,.24,1)
  rig.ears.forEach((ear,i)=>joint(ear,live.ears[i],.1,.68))
  rig.legs.forEach(({arm,shank,foot,back,side},i)=>{
    const source=live.legs[i],start=(back?.1:0)+(side>0?.035:0)
    joint(arm,source.arm,start,.86,back?.87:-1.08)
    joint(shank,source.shank,start,.91,back?-1.94:2.24)
    joint(foot,source.foot,start,.96,back?.8:-.93)
  })
  rig.fall={tick,tracks,offset:previous.position.clone().sub(node.position)
    .applyQuaternion(node.quaternion.clone().invert())}
  animateDeerFall(node,tick)
}

// Use simulation time rather than frame deltas so pauses hold every joint.
// Fold the legs before rolling over the ribs. During the roll the support
// point moves from the hooves to the flank and then the side of the head.
export function animateDeerFall(node,tick){
  const rig=rigs.get(node),fall=rig?.fall
  if(!fall)return
  const t=T.MathUtils.clamp((tick-fall.tick)/9,0,1)
  if(fall.time===t)return
  fall.time=t
  for(const {target,start,end,fold,initialX,finalX,from,to,origin,rest} of fall.tracks){
    const blend=T.MathUtils.smoothstep(t,start,end)
    target.position.lerpVectors(origin,rest,blend)
    if(fold!==undefined){
      const angle=t<.42?T.MathUtils.lerp(initialX,fold,T.MathUtils.smoothstep(t,start,.42)):
        T.MathUtils.lerp(fold,finalX,T.MathUtils.smoothstep(t,.42,end))
      target.rotation.set(angle,0,0)
    }else target.quaternion.slerpQuaternions(from,to,blend)
  }
  if(t===1){delete rig.fall;return}
  const {body}=rig
  const roll=T.MathUtils.smoothstep(t,.18,.79)
  body.position.x=.785*sin(roll*PI/2)
  body.position.addScaledVector(fall.offset,1-T.MathUtils.smoothstep(t,0,.24))
  if(t===0)return
  // Only articulated parts contribute, never the selection ring. Use the
  // vertices, since a rotated bounding box would make the animal levitate.
  body.updateWorldMatrix(true,true)
  let bottom=Infinity
  for(const {target} of fall.tracks){
    const p=target.geometry.attributes.position,m=target.matrixWorld.elements
    for(let i=0;i<p.count;i++)
      bottom=Math.min(bottom,m[1]*p.getX(i)+m[5]*p.getY(i)+m[9]*p.getZ(i)+m[13])
  }
  body.position.y+=(node.position.y-bottom)*T.MathUtils.smoothstep(t,0,.12)
}
