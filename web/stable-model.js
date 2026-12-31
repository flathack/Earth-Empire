import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {epochStyle} from './epoch-style.js'
import {finish} from './house.js'
import {kernel} from './kernel.js'
import {stableHorse} from './mounts.js'
import {levelsFor} from './mount-shapes.js'

// Two bays open onto a fenced apron. The projecting heads are deliberately
// outside the roof shadow so the occupants remain legible from above.
const palettes=[
  [0xc79b6a,0x885631,0xbe9652,.62],
  [0xd4c19b,0x70462c,0xa44527,.84],
  [0xab634d,0x553826,0x515e69,.55],
  [0xd7d1bb,0x644d39,0x717777,.48],
]
const materials={
  iron:new T.MeshStandardMaterial({roughness:.48,metalness:.57,vertexColors:true}),
  horses:new T.MeshStandardMaterial({roughness:.8,vertexColors:true,side:T.DoubleSide}),
}
const templates=new Map(),liveries=new Map(),pairs=new WeakMap()
const horseBuffers=[]
const eaveLift=.54
function occupants(far){
  const level=far?2:1
  if(horseBuffers[level])return horseBuffers[level]
  const parts=[]
  for(const s of [-1,1]){
    const horse=stableHorse(0x754630)
    horse.position.set(.602*s,.145,s<0?-.04:.062)
    horse.rotation.y=s<0?.12:.08
    horse.scale.setScalar(s<0?.94:1)
    horse.updateMatrixWorld()
    horse.traverse(m=>{
      if(!m.isMesh||far&&m.userData.fine)return
      const g=(levelsFor(m.geometry)?.[level]??m.geometry).clone().applyMatrix4(m.matrixWorld)
      const c=m.material.color.clone()
      if(s>0&&c.getHex()===0x6d4d35)c.set(0xa2623b)
      const {position:p}=g.attributes,colors=new Float32Array(p.count*3)
      for(let i=0;i<p.count;i++){
        c.toArray(colors,3*i)
        const light=.55+.45*T.MathUtils.smoothstep(p.getZ(i),-.68,.88)
        for(let j=0;j<3;j++)colors[3*i+j]*=light
      }
      g.setAttribute('color',new T.BufferAttribute(colors,3))
      parts.push(g.index?g.toNonIndexed():g)
    })
  }
  return horseBuffers[level]=mergeGeometries(parts)
}

function build(style,far){
  const [lime,oak,tile,rise]=palettes[style]
  for(const name of ['clay','wood','reed'])materials[name]??=finish(name)
  const stone=0x9d8a73,iron=0x493f36,brass=0xc39349,straw=0xc99541
  const root=new T.Group(),parts=new Map()
  let phase=0,seed=2741
  function add(g,x,y,z,color,kind){
    const c=new T.Color(color).multiplyScalar(.82+.32*((seed=seed*16807%2147483647)/2147483647))
    const {position:p,normal:n}=g.attributes,rgb=new Float32Array(p.count*3)
    for(let i=0;i<p.count;i++){
      const light=(.63+.37*T.MathUtils.smoothstep(y+p.getY(i),0,1.3))*(.86+.14*n.getY(i))
      rgb.set([c.r*light,c.g*light,c.b*light],3*i)
    }
    g.setAttribute('color',new T.BufferAttribute(rgb,3))
    g.translate(x,y,z)
    // Extend only the upper posts and rear panels. The trough, half doors,
    // horse meshes and roof pitch keep their dimensions in both LODs.
    for(let i=0;i<p.count;i++){
      const h=p.getY(i)
      p.setY(i,h+eaveLift*T.MathUtils.clamp((h-1.3)/.5,0,1))
    }
    if(phase===1&&y>1.3)g.computeVertexNormals()
    const key=phase+':'+kind
    if(!parts.has(key))parts.set(key,[])
    parts.get(key).push(g.index?g.toNonIndexed():g)
  }
  function board(x,y,z,w,h,d,color=oak,kind='wood',pitch=0){
    const g=new T.BoxGeometry(w,h,d)
    const {position:p,uv,normal:n}=g.attributes
    for(let i=0;i<p.count;i++){
      const a=p.getX(i),b=p.getY(i),c=p.getZ(i)
      const u=Math.abs(n.getX(i))>.7?c:a,v=Math.abs(n.getY(i))>.7?c:b
      const across=kind==='wood'&&w>Math.max(h,d)
      uv.setXY(i,across?v:u,across?u:v)
    }
    add(g.rotateX(pitch),x,y,z,color,kind)
  }
  function rail(a,b,r,color=oak,kind='wood'){
    const p=new T.Vector3(...a),q=new T.Vector3(...b),v=q.clone().sub(p)
    const g=new T.CylinderGeometry(r,r,v.length(),far?5:9)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.normalize()))
    add(g,...p.lerp(q,.5).toArray(),color,kind)
  }
  // Stone sill and rammed earth, straw beds, apron paving.
  board(0,.01,0,2.54,.26,2.65,0x84613f,'clay')
  for(const s of [-1,1]){
    board(.62*s,.14,-.28,1.15,.016,1.78,straw,'reed')
    if(!far)for(let i=0;i<5;i++)board(s*(.16+.245*i),.145,1.03,.236,.028,.53,stone,'clay')
  }
  phase=1
  board(0,1.29,-1.21,2.52,2.32,.11,lime,'clay')
  for(const x of [-1.22,0,1.22]){
    for(const z of [-1.2,.22,1.29]){
      const h=z>1?1.12:2.41
      board(x,.14+h/2,z,.113,h,.113)
      board(x,.3,z,.151,.32,.151,stone,'clay')
      if(!far)board(x,h+.033,z,.126,.05,.126,iron,'iron')
    }
    board(x,.62,-.43,.09,.96,1.46,lime,'clay')
    for(const y of [.48,.84,1.2])board(x,y,.23,.071,.085,2.29)
    board(x,2.4,-.46,.125,.155,1.65)
    if(!far){
      for(let i=0;i<7;i++)board(x,1.8,-1.03+i*.169,.047,1.15,.051)
      rail([x,1.83,.22],[x,2.33,-.29],.042)
    }
  }
  for(const s of [-1,1]){
    // Planked half doors and diagonal straps, iron pintles and tether loops.
    for(const y of [.3,.97])board(s*.61,y,1.29,1.14,.083,.061)
    if(!far){
      for(let i=0;i<7;i++)board(s*(.15+.154*i),.6,1.24,.146,.78,.062,0xa66e3c)
      rail([.12*s,.31,1.346],[1.08*s,.95,1.346],.046)
      for(const y of [.3,.97])board(.976*s,y,1.332,.42,.064,.023,iron,'iron')
      add(new T.TorusGeometry(.065,.012,6,16),s*1.22,1.095,1.355,brass,'iron')
      // Curved leather halter hanging from the tie post.
      add(new T.TorusGeometry(.13,.015,6,18).scale(.7,1.6,1),s*1.22,.93,1.372,0x402519,'wood')
    }else board(.61*s,.6,1.24,1.06,.78,.055,0xa66e3c)
  }
  board(0,2.455,.245,2.64,.173,.16)
  board(0,2.48,-1.22,2.64,.14,.16)
  // Low water trough in front of the centre post.
  board(0,.315,1.54,1.03,.32,.32,stone,'clay')
  board(0,.478,1.54,.94,.012,.22,0x38504a,'iron')
  for(const z of [1.4,1.68])board(0,.49,z,1.04,.073,.06,stone,'clay')

  phase=2
  const run=.89,ridge=2.57+rise,d=Math.hypot(run,rise),angle=Math.atan2(rise,run)
  const roof=style===0?'reed':'clay'
  for(const s of [-1,1]){
    board(0,2.57+rise/2,-.48+s*run/2,2.78,.11,d,tile,roof,s*angle)
    if(!far){
      for(let row=0;row<6;row++){
        const count=style===0?19:12+row%2,t=(row+.5)/6
        for(let i=0;i<count;i++)board(2.78*((i+.5)/count-.5),ridge+.072-t*rise,-.48+s*run*t,
          2.78/count-.004,.075,d/6+.052,tile,roof,s*(angle-.11))
      }
      for(const x of [-1.22,0,1.22])board(x,2.47+rise/2,-.48+s*run/2,.095,.105,d,oak,'wood',s*angle)
    }
    for(let i=0;i<5;i++){
      const height=rise*(i+1)/6
      board(1.22*s,2.49+height/2,-1.2+(i+.5)*.144,.07,height+.08,.142)
      board(1.22*s,2.49+height/2,.24-(i+.5)*.144,.07,height+.08,.142)
    }
  }
  rail([-1.405,ridge+.103,-.48],[1.405,ridge+.103,-.48],.108,tile,roof)
  // Dyed valance and brass horseshoe on the front beam.
  board(0,2.4,.389,2.56,.158,.028,0xffffff,'cloth')
  board(0,2.305,.429,.462,.467,.043,0xffffff,'cloth')
  add(new T.TorusGeometry(.143,.036,far?4:8,far?10:21,4.32).rotateZ(2.55),0,2.32,.481,brass,'iron')
  for(const [key,geometries] of parts){
    const [stage,name]=key.split(':')
    const m=new T.Mesh(mergeGeometries(geometries),name==='cloth'?materials.wood:materials[name])
    m.name=name
    m.userData.phase=Number(stage)
    root.add(m)
  }
  const horses=new T.Mesh(occupants(far),materials.horses)
  horses.name='horses'
  horses.userData.phase=3
  root.add(horses)
  for(const m of root.children)m.castShadow=m.receiveShadow=true
  return root
}

export function stableModel(team,epoch=3){
  const style=epochStyle(epoch)
  if(!templates.has(style)){
    const near=build(style,false),far=build(style,true)
    for(const mesh of near.children){
      const other=far.children.find(m=>m.name===mesh.name&&m.userData.phase===mesh.userData.phase)
      const pair=[mesh.geometry,other?.geometry]
      for(const g of pair)if(g)pairs.set(g,pair)
    }
    templates.set(style,near)
  }
  if(!liveries.has(team)){
    const cloth=materials.wood.clone()
    cloth.color.set(team)
    liveries.set(team,cloth)
  }
  const model=templates.get(style).clone()
  model.getObjectByName('cloth').material=liveries.get(team)
  model.userData.far=false
  model.userData.barHeight=4.4
  return model
}

export function stableProgress(node,fraction){
  node.userData.progress=fraction
  for(const m of node.children){
    const phase=m.userData.phase
    if(phase===undefined)continue
    // Bring horses into completed stalls only, never squash them into the floor.
    if(phase===3){m.visible=fraction>=1;continue}
    const k=T.MathUtils.smoothstep(fraction,[0,.12,.76][phase],[.12,.76,1][phase])
    m.position.y=[0,.14,2.49+eaveLift][phase]*(1-k)
    m.scale.y=k
    m.visible=k>0&&!m.userData.omitted
  }
}

export function stableDetail(node,distance,lite=false){
  const far=!!kernel.workshop_far(distance,lite,node.userData.far)
  if(far===node.userData.far)return
  node.userData.far=far
  for(const m of node.children){
    const pair=pairs.get(m.geometry)
    if(!pair)continue
    m.userData.omitted=far&&!pair[1]
    m.geometry=far&&pair[1]?pair[1]:pair[0]
  }
  stableProgress(node,node.userData.progress??1)
}
