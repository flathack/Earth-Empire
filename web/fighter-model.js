import * as T from 'three'
import {workshop} from './fishing.js'

const {PI,sin,cos}=Math
const templates=new Map(),liveries=new Map()
// Continental airframes (aviation === 4, 100 x 8 m runway) scale each tier to
// realistic human proportions (0.65-0.78 m canopy width, 8.76-11.69 m span)
// while sharing the compact PBR geometries.
const continentalScale=[2.9,3.2,3.4,3.5,3.5,3.5]
const black=0x20272a,steel=0x626f72,cream=0xeee7d2,brass=0xeaa83b
const enamel=new T.MeshStandardMaterial({vertexColors:true,metalness:.38,roughness:.48})
const glass=new T.MeshStandardMaterial({vertexColors:true,metalness:.24,roughness:.14})
const trim=new T.MeshStandardMaterial({roughness:.39,metalness:.24})

// Recessed seams, flush rivets and slight variation in the rolled skin.
let panels
function skin(){
  if(panels)return panels
  const n=128,rgb=new Uint8Array(n*n*4),relief=new Uint8Array(n*n*4)
  function depth(x,y){
    const u=x&63,v=y&127
    return !u||!v?-.31:u===3&&!(v%8)?.23:0
  }
  for(let i=0;i<n*n;i++){
    const u=i%n,v=i>>7,k=218+depth(u,v)*100+sin(i*137.1)*7+(u<64?6:0)
    rgb.set([k,k,k,255],4*i)
    const x=depth(u-1,v)-depth(u+1,v),y=depth(u,v-1)-depth(u,v+1)
    const f=127/Math.hypot(x,y,1)
    relief.set([128+x*f,128+y*f,128+f,255],4*i)
  }
  function map(bytes){
    const t=new T.DataTexture(bytes,n,n)
    t.wrapS=t.wrapT=T.RepeatWrapping
    t.generateMipmaps=true
    t.minFilter=T.LinearMipmapLinearFilter
    t.magFilter=T.LinearFilter
    t.anisotropy=4
    t.needsUpdate=true
    return t
  }
  panels=new T.MeshStandardMaterial({vertexColors:true,map:map(rgb),normalMap:map(relief),
    metalness:.34,roughness:.47})
  return panels
}

// Join successive closed sections. Duplicate the UV seam but weld its
// normals so the highlight stays continuous around the leading edge.
function loft(rows,point,reverse=false){
  const pos=[],uv=[],index=[],steps=20
  rows.forEach((row,i)=>{
    for(let j=0;j<=steps;j++){
      const a=j*2*PI/steps
      pos.push(...point(row,cos(a),sin(a)))
      uv.push(j/steps*2,row[0]*2)
      if(!i||!j)continue
      const d=i*(steps+1)+j,b=d-steps-1
      index.push(b-1,b,d,d,d-1,b-1)
    }
  })
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(reverse?index.reverse():index)
  g.computeVertexNormals()
  const n=g.attributes.normal,v=new T.Vector3(),w=new T.Vector3()
  for(let i=0;i<n.count;i+=steps+1){
    v.fromBufferAttribute(n,i).add(w.fromBufferAttribute(n,i+steps)).normalize()
    n.setXYZ(i,v.x,v.y,v.z)
    n.setXYZ(i+steps,v.x,v.y,v.z)
  }
  return g
}

// Span, trailing edge, leading edge, dihedral rise, half thickness.
const wings=[
  [[0,-.02,.47,0,.032],[1.16,-.04,.45,.04,.027],[1.39,-.02,.42,.055,.023],[1.48,.06,.36,.06,.013],[1.51,.19,.19,.06,0]],
  [[0,-.4,.51,0,.062],[.56,-.34,.5,.04,.05],[1,-.22,.47,.09,.04],[1.31,-.07,.42,.12,.028],[1.46,.06,.36,.14,.02],[1.5,.16,.3,.15,.014],[1.51,.24,.24,.15,0]],
  [[0,-.39,.46,0,.058],[.42,-.33,.46,.03,.044],[.43,-.33,.39,.03,.043],[1.38,-.16,.19,.11,.022],[1.44,-.13,.14,.12,.019],[1.46,.03,.03,.12,0]],
  [[0,-.89,.8,0,.074],[.43,-.85,.56,0,.067],[1.32,-.79,-.47,.012,.018],[1.33,-.63,-.63,.012,0]],
  [[0,-1.06,1.08,0,.09],[.45,-1,.59,.024,.072],[1.54,-.74,-.45,.08,.019],[1.56,-.59,-.59,.08,0]],
  [[0,-1.19,1.25,0,.1],[.55,-1.04,.73,.02,.08],[.91,-.9,.05,.05,.045],[1.66,-1.14,-.94,.18,.018],[1.67,-1,-1,.18,0]]
]

function build(n){
  const w=workshop(),jet=n>=3,bi=n===0
  const coat=[0x74704d,0x59644d,0xb6bdbb,0x7d919e,0x495969,0x343f49][n]
  const nose=[.77,.99,1.08,1.65,1.73,1.8][n]
  const tail=[-1.08,-1.24,-1.34,-1.51,-1.56,-1.64][n]
  function rod(a,b,r,color=steel){w.spar(a,b,r,color,enamel)}
  function oval(x,y,z,rx,ry,rz,color,mat=enamel){
    w.add(new T.SphereGeometry(1,20,12).scale(rx,ry,rz).translate(x,y,z),color,mat)
  }
  function tube(x,y,z,r,length,color,mat=enamel){
    w.add(new T.CylinderGeometry(r,r,length,20).rotateX(PI/2).translate(x,y,z),color,mat)
  }
  function foil(rows,side,y,angle=0,x=0,color=coat,mat=skin()){
    const g=loft(rows,([r,back,front,h,t],c,s)=>
      [side*r,h+t*s*(1+.36*c),back+(front-back)*(1+c)*.5],side>0)
    w.add(g.rotateZ(side*angle).translate(x,y,0),color,mat)
  }
  const body=jet?
    [[tail,0,0],[tail+.18,.135,.07],[-.65,.24,.15],[.19,.25,.19],[.78,.175,.17],[1.12,.116,.113],[nose,0,0]]:
    [[tail,0,0],[tail+.14,.042,.08],[-.45,.104,.14],[.04,.144,.173],[nose-.19,.146,.16],[nose,.116,.12],[nose,0,0]]
  w.add(loft(body,([z,x,y],c,s)=>[x*c,y*s,z]),coat,skin())
  const cockpit=jet?.65:bi?-.15:n===1?-.13:.01
  const length=jet?.41:bi?.146:.24
  oval(0,.141,cockpit,.125,.146,length+.023,black)
  oval(0,.163,cockpit,.112,.14,length,bi?0x573727:0x53839a,glass)
  for(const p of [-.47,.45]){
    const f=Math.sqrt(1-p*p)
    w.add(new T.TorusGeometry(1,.052,6,24).scale(.113*f,.141*f,.115)
      .translate(0,.163,cockpit+p*length),steel,enamel)
  }
  for(const s of [-1,1]){
    const base=jet?0:-.107
    foil(wings[n],s,base)
    if(bi){
      foil(wings[0],s,.32)
      for(const z of [.04,.38]){
        for(const x of [.33,1.07])rod([s*(x-.1),-.09,z],[s*x,.36,z],.014,0x75502e)
        for(const [x,b] of [[.23,1.07],[.97,.33]])rod([s*x,-.09,z],[s*b,.36,z],.004,black)
      }
    }
    // Painted recognition roundels sit just above the skin at each station.
    const [x,z,y]=[[1.24,.2,.39],[1.13,.18,.037],[1.08,.04,.01],[.9,-.47,.051],[1,-.35,.103],[1.06,-.6,.123]][n]
    for(const [r,dy,color,mat] of [[.119,0,cream,enamel],[.096,.003,cream,trim],[.038,.006,cream,enamel]]){
      const disk=new T.CylinderGeometry(r,r,.006,24).rotateZ(s*(bi?.04:jet?.03:.086))
      w.add(disk.translate(x*s,y+dy,z),color,mat)
    }
    if(n!==5)foil([[0,tail,tail+.5,0,.034],[jet?.7:.51,tail+.036,tail+(jet?.25:.26),.035,.015],
      [jet?.73:.55,tail+.14,tail+.14,.04,0]],s,.035)
    if(s===1||jet){
      const a=jet?[0,0,0,.16,.45,.86][n]:0
      const offset=jet?s*.316:0
      foil([[0,tail,tail+.65,0,.036],[.36,tail+.04,tail+.34,0,.02],[.45,tail+.08,tail+.28,0,.016]],
        s,.023,PI/2-a,offset)
      foil([[.45,tail+.08,tail+.28,0,.016],[.516,tail+.09,tail+.24,0,.013],[.523,tail+.16,tail+.16,0,0]],
        s,.023,PI/2-a,offset,cream,trim)
    }
    if(jet){
      const x=s*.29,back=tail+.085
      w.add(loft([[back,.12],[back+.24,.161],[-.42,.176],[.25,.148],[.49,.128],[.49,0]],
        ([z,r],c,b)=>[x+r*c,r*b-.048,z]),coat,skin())
      for(const [z,r,l,color] of [[back,.124,.14,steel],[back-.073,.099,.009,black],
        [back-.08,.052,.009,n===5?0x4ab4d6:0xce7944],[.492,.108,.008,black]]){
        tube(x,-.048,z,r,l,color)
      }
      for(let j=-2;j<=2;j++)rod([x+.027*j,-.124,.499],[x+.027*j,.028,.499],.004)
      if(n===4)foil([[0,.37,.87,0,.026],[.55,.29,.45,.06,.013],[.56,.36,.36,.06,0]],s,.049)
    }else if(!bi){
      for(let i=0;i<6;i++)tube(.148*s,.046,nose-.18-i*.052,.017,.065,0x59483c)
      for(const x of [.58,.72])tube(x*s,-.056,n===1?.49:.35,.017,.143,black)
    }
  }
  if(jet){
    oval(0,0,nose-.27,.076,.073,.288,black)
    tube(0,0,1.25,.097,.083,cream,trim)
  }else{
    tube(0,0,nose-.06,bi?.181:.148,.131,cream,trim)
    if(bi){
      tube(0,0,nose+.008,.152,.014,black)
      for(let i=0;i<9;i++){
        const a=i*PI*2/9
        rod([0,0,nose+.018],[.127*cos(a),.127*sin(a),nose+.018],.022)
      }
    }else{
      oval(0,-.135,n===2?-.31:.29,.123,.093,.26,steel)
      rod([0,.146,cockpit-.24],[0,.38,cockpit-.28],.009)
      rod([0,.38,cockpit-.28],[0,.48,tail+.155],.003,black)
    }
    oval(0,0,nose+.045,.094,.094,.144,bi?brass:cream,bi?enamel:trim)
  }
  const root=w.finishBatch()
  root.name='fighter-'+n
  if(!jet){
    const rotor=workshop()
    for(let i=0;i<n+2;i++){
      const a=2*PI*i/(n+2)
      for(const [y,l,color] of [[.247,.228,bi?0x794229:black],[.446,.035,brass]])
        rotor.add(new T.SphereGeometry(1,12,8).scale(.039,l,.012).rotateY(.31).translate(0,y,0).rotateZ(a),color,enamel)
    }
    const hub=rotor.finishBatch()
    hub.name='propeller'
    hub.position.z=nose+.07
    root.add(hub)
  }
  return root
}

export function fighterScale(level,continental=false){
  const n=Number.isInteger(level)&&wings[level]?level:0
  return continental?continentalScale[n]:1
}

export function fighterModel(level,team,continental=false){
  const n=Number.isInteger(level)&&wings[level]?level:0
  if(!templates.has(n))templates.set(n,build(n))
  if(!liveries.has(team))liveries.set(team,new T.MeshStandardMaterial({color:team,metalness:.24,roughness:.39}))
  const root=templates.get(n).clone()
  root.traverse(part=>{if(part.material===trim)part.material=liveries.get(team)})
  const scale=fighterScale(n,continental)
  if(continental){
    root.scale.setScalar(scale)
    root.userData.continental=true
    root.userData.scale=scale
  }
  return root
}

// A soft edge for both smoke and the flash at the reported target.
function plume(){
  const n=32,data=new Uint8Array(n*n*4)
  for(let i=0;i<n*n;i++){
    const r=Math.hypot(i%n-15.5,(i>>5)-15.5)/16
    data.set([255,255,255,255*Math.max(0,1-r*r)**2],i*4)
  }
  const map=new T.DataTexture(data,n,n)
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}

// Aircraft are contacts, never part of the ground picking/selection tree.
// Their IDs are local to the owning wing, and can collide with ground IDs.
export function fighterLayer(height,colors,maxHp,units){
  const root=new T.Group(),contacts=new Map()
  root.name='aircraft'
  const map=plume()
  const smoke=Array.from({length:6},(_,i)=>new T.SpriteMaterial({
    map,color:0x28272a,opacity:.73-i*.112,depthWrite:false
  }))
  const spark=new T.SpriteMaterial({map,color:0xffbb53,blending:T.AdditiveBlending,depthWrite:false})
  const tracer=new T.MeshBasicMaterial({color:0xffedac})
  const line=new T.CylinderGeometry(.012,.021,1,6).rotateX(PI/2).translate(0,0,.5)
  function create(e,continental){
    const group=new T.Group(),model=fighterModel(e.level,colors[e.owner],continental)
    units?.attachFighter(model,e.level,colors[e.owner])
    const trail=new T.Group(),hit=new T.Sprite(spark),beam=new T.Mesh(line,tracer)
    trail.name='smoke'
    hit.name='impact'
    beam.name='tracer'
    for(const material of smoke)trail.add(new T.Sprite(material))
    group.add(model,trail,hit,beam)
    root.add(group)
    return {group,model,rotor:model.getObjectByName('propeller'),trail,hit,beam,
      hp:maxHp(e.level),continental,scale:fighterScale(e.level,continental)}
  }
  function sync(aircraft=[],tick,continuous=false,continental=false){
    for(const contact of contacts.values())contact.seen=false
    for(const e of aircraft){
      const key=e.owner+':'+e.id
      let c=contacts.get(key)
      if(!c||c.e.level!==e.level||c.continental!==continental){
        if(c)root.remove(c.group)
        c=create(e,continental)
        contacts.set(key,c)
      }
      c.seen=true
      if(c.tick!==tick){
        c.prev=continuous&&c.e?c.e:e
        c.tick=tick
        if(!continuous)c.shot=null
      }
      c.e=e
      c.trail.visible=e.hp<c.hp*.6
      if(e.shot)c.shot={...e.shot,tick}
    }
    for(const [key,c] of contacts)if(!c.seen){
      root.remove(c.group)
      contacts.delete(key)
    }
  }
  function animate(visualTick,camera,lite){
    for(const c of contacts.values()){
      const {e,prev,model,trail,hit,beam,shot,continental,scale}=c
      const t=visualTick*.1,phase=t*2+e.id+e.owner*1.73
      const f=T.MathUtils.clamp(visualTick-c.tick,0,1)
      const x=T.MathUtils.lerp(prev.x,e.x,f),z=T.MathUtils.lerp(prev.z,e.z,f)
      const delta=e.facing-prev.facing,turn=Math.atan2(sin(delta),cos(delta))
      const yaw=prev.facing+turn*f
      const altitude=continental?7.6:3.6,fx=1+(scale-1)*.45
      model.position.set(x,height(x,z)+altitude+.12*sin(phase),z)
      model.rotation.set(.019*cos(phase),yaw,.043*sin(phase)-.44*Math.tanh(turn*3)*sin(PI*f),'YXZ')
      if(units&&camera)units.detail(model,camera.position.distanceTo(model.position),lite,e)
      const rotor=units?.rotor(model)??c.rotor
      if(rotor)rotor.rotation.z=t*47
      if(trail.visible)trail.children.forEach((p,i)=>{
        const age=(i+t*9%1)/smoke.length,d=(1+age*2.7)*scale
        p.position.set(x-sin(yaw)*d,model.position.y+.4*age*scale+.08*sin(i+phase),z-cos(yaw)*d)
        p.scale.setScalar((.43+age*.83)*fx)
      })
      const age=shot?(visualTick-shot.tick)/2:1
      hit.visible=beam.visible=age>=0&&age<1
      if(hit.visible){
        hit.position.set(shot.x,height(shot.x,shot.z)+altitude,shot.z)
        hit.scale.setScalar(1.48*fx*(1-age))
        beam.position.copy(model.position)
        beam.lookAt(hit.position)
        const beamWidth=(1-age)*(1+(scale-1)*.35)
        beam.scale.set(beamWidth,beamWidth,beam.position.distanceTo(hit.position))
      }
    }
  }
  return {root,sync,animate}
}
