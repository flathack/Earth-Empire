import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {kernel as k,floatView} from './kernel.js'
import {planetCover} from './planet-cover.js'
import {groundRing} from './ground-ring.js'
import {travelLand} from './travel-land.js'
import {prepareDistrictLand} from './landscape.js'
import {models,colors} from './models.js'
import {detail,pose} from './people.js'
import {treeDetail} from './tree-model.js'
import {airfieldModel} from './airfield.js'
import {releaseRig} from './rig.js'
import {finish} from './house.js'
import {supports} from './foundation.js'

let assets,renderer
const {sin,cos,hypot,PI}=Math

// Preserve the simulation's local metre coordinates. Vertical displacement
// is the projection onto the radial axis through the centre of the camp.
function elevation({id,radius,seed},frame){
  const origin=k.globe_height(id,radius,seed,...frame.slice(0,3))
  const level=(x,z)=>radius*(cos(hypot(x,z)/radius)-1)-origin
  const ground=(x,z)=>{
    const d=hypot(x,z)
    const up=floatView(k.globe_step(id,radius,...frame,Math.atan2(x,z),d),7)
    const h=k.globe_height(id,radius,seed,up[0],up[1],up[2])
    return (radius+h)*cos(d/radius)-radius-origin
  }
  ground.shore=(x,z,y=ground(x,z))=>(y-level(x,z))/cos(hypot(x,z)/radius)
  ground.level=level
  return ground
}

function foundation(node,type,x,z,yaw,height){
  const hall=type==='town'||type==='barracks',strip=type==='airfield'
  const side=hall?4.32:strip?k.airfield_radius():2.64
  const depth=hall?3.54:side
  const ground=(u,v)=>height(x+u*cos(yaw)+v*sin(yaw),z+v*cos(yaw)-u*sin(yaw))
  let bottom=Infinity,level=-Infinity
  function include(u,v){
    const y=ground(u,v)
    level=Math.max(level,y+.055)
    bottom=Math.min(bottom,y-.2)
  }
  for(let i=0;i<=20;i++)for(let j=0;j<=20;j++)include(side*(i/10-1),depth*(j/10-1))
  if(strip){
    const length=k.runway_dimension(4,0),width=k.runway_dimension(4,1),mid=k.runway_dimension(4,2)
    for(let i=0;i<=length;i++)for(let j=0;j<=width;j++)include(i-length/2,j+mid-width/2)
  }
  const base=supports(type,null,4,0,hall?2:1)
  node.add(base)
  base.place(null,node,{x,z},{x,z,ground,level,bottom,side,angle:yaw})
}

export async function districtView(canvas,config,frame,half,objects,onTree,onGround,onSelect){
  assets??=Promise.all([models(),prepareDistrictLand()]).catch(error=>{assets=null;throw error})
  const [model,land]=await assets
  if(!renderer){
    renderer=new T.WebGLRenderer({canvas,antialias:true})
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=T.PCFShadowMap
    renderer.toneMapping=T.ACESFilmicToneMapping
    renderer.toneMappingExposure=1.1
  }
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.12,360)
  const controls=new OrbitControls(camera,canvas)
  controls.mouseButtons={LEFT:T.MOUSE.ROTATE,MIDDLE:T.MOUSE.PAN,RIGHT:null}
  controls.minDistance=3.5
  controls.maxDistance=Math.min(half*1.25,92)
  controls.maxPolarAngle=PI*.466
  controls.screenSpacePanning=false
  controls.enableDamping=true
  controls.dampingFactor=.14
  const sun=new T.DirectionalLight(0xffe6bc,3.05)
  sun.position.set(-26,38,-21)
  sun.castShadow=true
  sun.shadow.mapSize.setScalar(2048)
  Object.assign(sun.shadow.camera,{left:-25,right:25,top:25,bottom:-25,near:1,far:115})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias=.023
  sun.shadow.bias=-.00015
  scene.background=new T.Color(0xdce9ed)
  scene.fog=new T.FogExp2(0xdce9ed,.012)
  scene.add(sun,sun.target,new T.HemisphereLight(0xf1f6ff,0xa69578,1.35))
  const base=elevation(config,frame)
  const animate=land(scene,Math.max(half,128)*2,config.seed,base)
  const travel=travelLand(scene,config,frame,animate.terrain.material)
  const ground=(x,z)=>travel.land.visible?travel.ground(x,z):animate.groundAt(x,z)
  const trees=[],actors=[],sites=[],pickables=[],buildings=[]
  function add(type,id,x,z,yaw=0){
    const e={id,type,owner:config.seat,housing:type==='house'?1:2}
    const node=type==='airfield'?airfieldModel(colors[config.seat],12,true,4):model(e,undefined,3)
    node.position.set(x,ground(x,z),z)
    node.rotation.y=yaw
    if(['town','barracks','house','airfield'].includes(type)){
      foundation(node,type,x,z,yaw,ground)
      const normal=floatView(k.globe_step(config.id,config.radius,...frame,Math.atan2(x,z),hypot(x,z)),3).slice()
      buildings.push({node,home:node.position.clone(),normal})
    }
    if(type==='villager'||type==='soldier')actors.push({node,e})
    if(type==='tree')trees.push(node)
    pickables.push(node)
    scene.add(node)
    return node
  }
  const types=['town','barracks','villager','villager','villager','villager','soldier','soldier','berries','stone','iron','gold']
  objects.forEach(([x,z],i)=>add(types[i]??'tree',i+1,x,z,i<2?PI:i<8?PI+.4*sin(i*3):0))
  const gl=renderer.getContext()
  const cover=planetCover(scene,config,animate,travel,base,trees,gl.getParameter(gl.SAMPLES)>1)
  let construction=[]
  // Bones are hidden in the skinned rig. Copy the animated torso transform
  // to a visible sibling so the load follows the stride.
  const bundle=new T.Group()
  const timber=finish('wood').clone(),binding=new T.MeshStandardMaterial({color:0xc2a675})
  timber.color.setHex(0x754320)
  timber.vertexColors=false
  for(let i=0;i<5;i++){
    const stick=new T.Mesh(new T.CylinderGeometry(.043,.052,.7+.04*(i%3),12),timber)
    stick.rotation.z=PI/2+.03*sin(i)
    stick.position.set(.03*sin(i*3),i*.088,.015*cos(i))
    stick.castShadow=true
    bundle.add(stick)
  }
  for(const x of [-.21,.21]){
    const band=new T.Mesh(new T.TorusGeometry(.098,.012,6,24),binding)
    band.rotation.y=PI/2
    band.scale.y=2.45
    band.position.set(x,.176,0)
    bundle.add(band)
  }
  bundle.position.set(0,.085,-.235)
  const crew=actors.slice(0,4)
  for(const [index,actor] of crew.entries()){
    actor.carrier=new T.Group()
    actor.bundle=index?bundle.clone():bundle
    actor.bundle.visible=false
    actor.carrier.add(actor.bundle)
    actor.node.add(actor.carrier)
  }
  const band=new T.RingGeometry(.48,.54,48).rotateX(-PI/2)
  const marker=color=>new T.Mesh(band,new T.MeshBasicMaterial({color,side:T.DoubleSide}))
  const ring=marker(0xffdd85),endpoint=marker(0x75e4c4)
  scene.add(ring,endpoint)
  let selected=0
  let renderedAt
  function remote(value){
    for(const child of scene.children){
      if(child===cover.root||child===crew[selected].node||child.isLight||child===sun.target||child===travel.land)continue
      child.visible=!value
    }
    for(const {node,home,normal} of buildings){
      if(!value){node.position.copy(home);node.visible=true;continue}
      const [x,z]=travel.project(normal)
      node.visible=hypot(x,z)<130
      if(node.visible)node.position.set(x,travel.ground(x,z)+home.y-animate.groundAt(home.x,home.z),z)
    }
    travel.land.visible=value
  }
  let worker,raf,following=false,visible=false
  const target=new T.Vector3(),delta=new T.Vector3()
  function update(state,plots,workers=[state],index=0){
    const switched=selected!==index
    selected=index
    const wasRemote=travel.land.visible
    const added=sites.length!==plots.length
    construction=plots
    travel.land.visible=false
    for(let i=sites.length;i<plots.length;i++){
      const {at:[x,z],yaw,airfield}=plots[i]
      sites.push(add(airfield?'airfield':'house',100+i,x,z,airfield?yaw:yaw+PI))
    }
    travel.land.visible=wasRemote
    if(!state)return
    const far=!!state.journey&&hypot(...state.at)>(wasRemote?70:85)
    if(switched)travel.reset()
    if(!far){
      if(wasRemote||!state.journey||hypot(...state.at)<76)travel.reset()
      else travel.prepare(state.journey.up)
    }
    const local=far?travel.locate(state.journey.up):{at:state.at,changed:wasRemote}
    renderedAt=local.at
    if(local.changed||far&&added)remote(far)
    if(!worker||!visible||local.changed||switched){
      // Project both ends of a moving step in the same frame so a
      // window change never consumes one animation or camera step.
      const citizen=crew[selected]
      const prev=!switched&&citizen.state?.journey&&visible
      const [x,z]=prev?(far?travel.project(citizen.state.journey.up):citizen.state.at):renderedAt
      citizen.node.position.set(x,ground(x,z),z)
    }
    for(const [i,w] of workers.entries()){
      const actor=crew[i]
      // Never project a remote traveller into the camp's flat height grid.
      const at=i===selected?renderedAt:far&&w.journey?travel.project(w.journey.up):w.at
      const shown=i===selected||(far?!!w.journey&&hypot(...at)<=85:!w.journey||hypot(...at)<=85)
      const reappeared=shown&&!actor.node.visible
      actor.node.visible=shown
      if(!actor.state||w.tick!==actor.state.tick||local.changed||reappeared||switched&&i===selected){
        const now=performance.now()
        actor.duration=actor.state?T.MathUtils.clamp(now-actor.started,75,260):100
        actor.started=now
        if(shown&&i!==selected&&(!visible||!actor.state||local.changed||reappeared))actor.node.position.set(at[0],ground(...at),at[1])
        actor.from=[actor.node.position.x,actor.node.position.z]
      }
      actor.state=w
      actor.to=at
    }
    worker=state
    trees.forEach((tree,i)=>{tree.visible=!far&&state.stock[i]>0})
  }
  function focus(x,z,dx,dy,dz){
    controls.target.set(x,ground(x,z)+1,z)
    camera.position.copy(controls.target).add(delta.set(dx,dy,dz))
    controls.update()
  }
  function reset(){
    following=false
    focus(0,0,-13,16,-24)
  }
  reset()
  let autoOrbit=false
  controls.addEventListener('start',()=>{autoOrbit=false})
  function follow(){
    following=true
    autoOrbit=true
    const p=crew[selected].node.position
    focus(p.x,p.z,5.6,2.4,-3.6)
  }
  function resize(){
    if(!visible)return
    const {clientWidth:w,clientHeight:h}=canvas
    if(!w||!h)return
    renderer.setPixelRatio(Math.min(1.5,devicePixelRatio))
    renderer.setSize(w,h,false)
    camera.aspect=w/h
    camera.updateProjectionMatrix()
  }
  const observer=new ResizeObserver(resize)
  observer.observe(canvas)
  const ray=new T.Raycaster()
  let pressed
  function press(event){pressed=[event.clientX,event.clientY]}
  function pick(event){
    const select=event.type==='click'
    if(select&&(!pressed||hypot(event.clientX-pressed[0],event.clientY-pressed[1])>4))return
    event.preventDefault()
    const rect=canvas.getBoundingClientRect()
    ray.setFromCamera(new T.Vector2((event.clientX-rect.left)*2/rect.width-1,1-(event.clientY-rect.top)*2/rect.height),camera)
    const hit=ray.intersectObjects(pickables.filter(n=>n.visible),true).find(h=>{
      for(let node=h.object;node;node=node.parent)if(!node.visible)return false
      // Ignore the fully clipped core when picking through a resource tree.
      if(following&&trees.includes(h.object.parent)){
        const q=delta.copy(h.point).applyMatrix4(camera.matrixWorldInverse)
        const depth=cover.followDepth.value
        if(-q.z<depth){
          q.multiplyScalar(depth/-q.z)
          if(hypot(q.x,q.y-T.MathUtils.clamp(q.y,-.68,.54))<=.57)return false
        }
      }
      return true
    })
    if(travel.land.visible)return
    if(!hit){
      if(select)return
      const terrain=ray.intersectObject(animate.terrain,false)[0]
      if(terrain)onGround(terrain.point.x,terrain.point.z)
      return
    }
    let node=hit.object
    while(node.parent!==scene)node=node.parent
    if(select){
      const i=crew.findIndex(a=>a.node===node)
      if(i>=0)onSelect(i)
      return
    }
    const index=trees.indexOf(node)
    if(index>=0&&node.visible)onTree(index)
  }
  canvas.addEventListener('pointerdown',press)
  canvas.addEventListener('click',pick)
  canvas.addEventListener('contextmenu',pick)
  function key(e){
    if(e.key==='Home')reset()
    else if(e.key.toLowerCase()==='g'){
      following=false
      focus(5,9,5,14,9)
    }
    else if(e.key.toLowerCase()==='f')follow()
    else return
    e.preventDefault()
  }
  canvas.addEventListener('keydown',key)
  function draw(now){
    if(!visible)return
    for(const actor of crew){
      const {state,node,from,to,started,duration}=actor
      if(!state||!node.visible)continue
      const p=node.position
      const alpha=T.MathUtils.clamp((now-started)/duration,0,1)
      const [x,z]=to,dx=x-from[0],dz=z-from[1]
      p.x=from[0]+alpha*dx;p.z=from[1]+alpha*dz
      p.y=ground(p.x,p.z)
      actor.moving=dx*dx+dz*dz>1e-8&&['Walking','Returning','Outbound','Departing','Exploring','Homeward','Travelling','Recalling'].includes(state.phase)
      if(actor.moving)node.rotation.y=Math.atan2(dx,dz)
      if(state.phase==='Cutting'){
        const t=trees[state.tree].position
        node.rotation.y=Math.atan2(t.x-p.x,t.z-p.z)
      }
      actor.bundle.visible=state.load>0&&['Returning','Walking','Blocked','Idle'].includes(state.phase)
      actor.e.order=state.phase==='Cutting'?{type:'gather'}:actor.moving?{type:'move'}:null
      actor.e.resource='wood'
    }
    const p=crew[selected].node.position
    ring.geometry=groundRing(ring,band,p.x,p.z,1,ground,travel.land.visible?travel.loads:0)
    ring.position.copy(p).y+=.046
    ring.visible=true
    const order=crew[selected].state
    endpoint.visible=!!order?.walk&&!travel.land.visible
    if(endpoint.visible){
      const [x,z]=order.walk
      endpoint.geometry=groundRing(endpoint,band,x,z,1,ground)
      endpoint.position.set(x,ground(x,z)+.06,z)
      endpoint.material.color.setHex(order.phase==='Blocked'?0xff8b67:0x75e4c4)
    }
    if(following)target.copy(p).y+=1
    else{
      const {x,z}=controls.target
      const limit=Math.max(half-1,100)
      target.set(T.MathUtils.clamp(x,-limit,limit),0,T.MathUtils.clamp(z,-limit,limit))
      target.y=ground(target.x,target.z)+1
    }
    delta.subVectors(target,controls.target)
    camera.position.add(delta)
    controls.target.copy(target)
    if(following&&autoOrbit){
      // Stay outside the halls when crossing behind the barracks.
      const turn=T.MathUtils.smoothstep(p.x,1,13)
      const bearing=worker.journey?1.18:p.z>0?1.18+.42*turn:2.96-1.36*turn
      delta.set(5.8*sin(bearing),2.2,5.8*cos(bearing)).add(target)
      camera.position.lerp(delta,.075)
    }
    controls.update()
    camera.position.y=Math.max(camera.position.y,ground(camera.position.x,camera.position.z)+.9)
    sun.target.position.copy(p)
    sun.position.copy(p).add(delta.set(-26,38,-21))
    for(const {node,e,moving,carrier} of actors){
      detail(node,camera.position.distanceTo(node.position))
      pose(node,e,now,!!moving,ground)
      if(carrier){
        carrier.position.copy(node.children[2].position)
        carrier.quaternion.copy(node.children[2].quaternion)
      }
    }
    for(const node of trees)treeDetail(node,camera.position.distanceTo(node.position),false)
    cover.update([p.x,p.z],construction,now*.001)
    animate(now*.001)
    cover.followDepth.value=following?camera.position.distanceTo(controls.target):0
    renderer.render(scene,camera)
    canvas.dataset.grass=cover.grass.count
    canvas.dataset.rocks=cover.rocks.count
    canvas.dataset.grove=cover.woods.reduce((n,[trunk])=>n+trunk.count,0)
    canvas.dataset.halls=buildings.filter(b=>b.node.visible).length
    canvas.dataset.loads=travel.loads
    canvas.dataset.remote=String(travel.land.visible)
    canvas.dataset.following=String(following)
    canvas.dataset.latitude=worker?.patrol?.latitude??''
    canvas.dataset.tick=worker?.tick??0
    canvas.dataset.sector=worker?.location.sector.join('/')??''
    canvas.dataset.phase=crew[selected].state?.phase??'Idle'
    canvas.dataset.carriers=crew.filter(a=>a.bundle.visible).length
    canvas.dataset.citizen=selected+1
    canvas.dataset.buildings=sites.length
    canvas.dataset.trees=trees.filter(t=>t.visible).length
    canvas.dataset.load=crew[selected].bundle.visible?crew[selected].state.load:0
    raf=requestAnimationFrame(draw)
  }
  function show(value){
    visible=value
    cancelAnimationFrame(raf)
    if(value){resize();canvas.focus();raf=requestAnimationFrame(draw)}
  }
  function dispose(){
    show(false)
    observer.disconnect()
    controls.dispose()
    cover.dispose()
    travel.dispose()
    canvas.removeEventListener('pointerdown',press)
    canvas.removeEventListener('click',pick)
    canvas.removeEventListener('contextmenu',pick)
    band.dispose()
    ring.userData.groundRing?.dispose()
    ring.material.dispose()
    endpoint.userData.groundRing?.dispose()
    endpoint.material.dispose()
    canvas.removeEventListener('keydown',key)
    sun.shadow.dispose()
    for(const {node} of actors)releaseRig(node)
    for(const child of bundle.children)child.geometry.dispose()
    timber.dispose()
    binding.dispose()
    // Model templates and texture maps are shared across visits.
    scene.traverse(node=>{
      if(node.isInstancedMesh)node.dispose()
      if(node.material?.userData.opaqueGround||node.parent===scene&&node.isInstancedMesh){
        node.geometry.dispose()
        node.material.dispose()
      }
    })
    for(const key of ['carriers','citizen','grass','rocks','grove','halls','loads','remote','following','latitude','tick','sector','phase','buildings','trees','load'])delete canvas.dataset[key]
    renderer.renderLists.dispose()
    scene.clear()
  }
  return {update,show,reset,follow,dispose}
}
