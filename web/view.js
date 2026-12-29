import {pose} from './people.js'
import {wildlife} from './wildlife.js'
import {fog} from './fog.js'
import * as T from 'three'
import {landscape} from './landscape.js'
import {models,colors} from './models.js'

export async function view(canvas,map){
  const lite=new URLSearchParams(location.search).has('lite')
  const renderer=new T.WebGLRenderer({canvas,antialias:!lite})
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.15
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.1,360)
  scene.background=new T.Color(0xdce6e6)
  scene.fog=new T.FogExp2(0xdce6e6,.009)
  const sun=new T.DirectionalLight(0xffe6bd,3.2)
  sun.castShadow=true
  sun.shadow.mapSize.setScalar(lite?512:2048)
  Object.assign(sun.shadow.camera,{left:-37,right:37,top:37,bottom:-37,near:1,far:150})
  sun.shadow.normalBias=.035
  sun.shadow.bias=-.0002
  scene.add(sun,sun.target,new T.HemisphereLight(0xf1f6ff,0xa69578,1.45))
  const water=landscape(scene),animals=wildlife(scene),model=await models()
  const mask=fog()
  mask.apply(scene)
  const nodes=new Map(),center=new T.Vector3(),keys=new Set()
  let yaw=-.38,distance=38,game,selected=[]
  const ring=new T.Mesh(new T.RingGeometry(.92,1,48),new T.MeshBasicMaterial({color:0xffe09b,side:T.DoubleSide}))
  ring.rotation.x=-Math.PI/2;ring.position.y=.08
  function sync(state,ids){
    game=state;selected=ids
    mask.update(game.vision)
    const live=new Set()
    for(const e of state.entities){
      live.add(e.id)
      if(!nodes.has(e.id)){
        const node=model(e)
        node.position.set(e.x,0,e.z)
        node.userData.id=e.id
        const mark=ring.clone()
        mark.scale.setScalar(e.type==='town'?4:e.type==='barracks'?3:e.owner<0?1.5:.68)
        node.add(mark);mask.apply(node);scene.add(node);nodes.set(e.id,node)
      }
      const node=nodes.get(e.id)
      node.children.at(-1).visible=ids.includes(e.id)
      if(e.buildLeft!=null){
        const hall=node.children[0]
        hall.position.y=e.buildLeft?-.64*3.4*e.buildLeft/e.buildTotal:0
        hall.getObjectByName("Reed").visible=!e.buildLeft||e.buildLeft<e.buildTotal*.3
        node.children[1].visible=!e.buildLeft
      }
    }
    for(const [id,n] of nodes)if(!live.has(id)){scene.remove(n);nodes.delete(id)}
  }
  const ray=new T.Raycaster(),plane=new T.Plane(new T.Vector3(0,1,0),0)
  function pick(x,y){
    ray.setFromCamera(new T.Vector2(x/innerWidth*2-1,1-y/innerHeight*2),camera)
    const point=ray.ray.intersectPlane(plane,new T.Vector3())
    let hit=ray.intersectObjects([...nodes.values()],true).find(h=>h.object.visible)?.object
    while(hit&&!hit.userData.id)hit=hit.parent
    return {x:point?.x,z:point?.z,id:hit?.userData.id}
  }
  function rectangle(x,y,u,v,player){
    return game.entities.filter(e=>{
      if(e.owner!==player||!('order'in e))return false
      const p=new T.Vector3(e.x,1,e.z).project(camera)
      const a=(1+p.x)*innerWidth/2,b=(1-p.y)*innerHeight/2
      return (x-a)*(u-a)<=0&&(y-b)*(v-b)<=0
    }).map(e=>e.id)
  }
  const ctx=map.getContext('2d')
  function minimap(){
    ctx.fillStyle='#484b33';ctx.fillRect(0,0,172,172)
    ctx.fillStyle='#497174';ctx.fillRect(0,79,172,14)
    ctx.fillStyle='#aa9366';ctx.fillRect(78,79,16,14)
    for(const e of game.entities){
      ctx.fillStyle=selected.includes(e.id)?'white':e.owner<0?'#aaa57b':'#'+colors[e.owner].toString(16).padStart(6,'0')
      const w=e.type==='town'?7:e.owner<0?3:4
      ctx.fillRect(86+e.x*1.72-w/2,86+e.z*1.72-w/2,w,w)
    }
    ctx.drawImage(mask.chart,0,0,172,172)
    ctx.strokeStyle='#fff9'
    ctx.strokeRect(86+center.x*1.72-distance*.8,86+center.z*1.72-distance*.6,distance*1.6,distance*1.2)
  }
  map.onclick=e=>center.set((e.offsetX/map.clientWidth-.5)*100,0,(e.offsetY/map.clientHeight-.5)*100)
  canvas.onwheel=e=>{distance=T.MathUtils.clamp(distance*Math.exp(e.deltaY*.001),7,100)}
  window.onkeydown=e=>{if(!document.querySelector('dialog[open]'))keys.add(e.code)}
  window.onkeyup=e=>keys.delete(e.code)
  window.onblur=()=>keys.clear()
  function resize(){
    camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()
    renderer.setPixelRatio(lite?.65:1);renderer.setSize(innerWidth,innerHeight,false)
  }
  resize();window.onresize=resize
  let last=performance.now()
  renderer.setAnimationLoop(ms=>{
    const dt=Math.min(.1,(ms-last)/1000);last=ms
    const axis=(a,b)=>Number(keys.has(a))-Number(keys.has(b))
    yaw+=axis('KeyE','KeyQ')*dt*1.6
    const s=Math.sin(yaw),c=Math.cos(yaw),x=axis('KeyD','KeyA'),z=axis('KeyS','KeyW')
    center.x=T.MathUtils.clamp(center.x+(c*x+s*z)*dt*distance*.65,-50,50)
    center.z=T.MathUtils.clamp(center.z+(c*z-s*x)*dt*distance*.65,-50,50)
    const pitch=.25+Math.min(distance/65,.84)
    camera.position.set(s*Math.cos(pitch),Math.sin(pitch),c*Math.cos(pitch)).multiplyScalar(distance).add(center)
    camera.lookAt(center)
    sun.position.set(-34,46,22).add(center);sun.target.position.copy(center)
    if(game){
      for(const e of game.entities){
        const node=nodes.get(e.id)
        if(!['soldier','villager'].includes(e.type))continue
        const dx=e.x-node.position.x,dz=e.z-node.position.z,moving=Math.hypot(dx,dz)>.02
        if(moving)node.rotation.y=Math.atan2(dx,dz)
        const f=1-Math.exp(-dt*23)
        node.position.x+=dx*f;node.position.z+=dz*f
        if(!moving&&e.order?.target){
          const target=nodes.get(e.order.target)
          if(target)node.rotation.y=Math.atan2(target.position.x-e.x,target.position.z-e.z)
        }
        pose(node,e,ms,moving)
      }
      minimap()
    }
    water(ms*.001);animals(ms*.001);renderer.render(scene,camera)
  })
  return {sync,pick,rectangle,center}
}
