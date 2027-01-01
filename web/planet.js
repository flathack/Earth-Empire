import {settlementWear,wearShader} from './settlement-wear.js'
import {terrainBand} from './globe-band.js'
import {blueprint} from './globe-blueprint.js'
import {surfaceModels} from "./globe-models.js"
import {globeVision} from './globe-vision.js'
import {globeContacts} from './globe-contacts.js'
import {gameKey,keyCode,readControls} from './controls.js'
import {setupMatch} from "./planet-match.js"
const solo=location.hash==='#solo'
const hosting=solo||location.hash==='#host'
const joinKey=location.hash.match(/^#join=([A-Za-z0-9_-]{32})$/)?.[1]
const matchRoom=location.hash.match(/^#match=([A-Za-z0-9_-]{1,48})$/)?.[1]
import {openDistrict} from './district.js'
import * as T from 'three'
import {kernel as k,floatView} from './kernel.js'

// Reveal only once dependencies including the WASM kernel are ready.
document.documentElement.hidden=false
const $=id=>document.getElementById(id)
const invitation=location.hash.match(/^#watch=([a-zA-Z0-9_-]{32})-([0-7])$/)
const query=new URLSearchParams(location.search),en=query.get('lang')==='en'
const t=(de,english)=>en?english:de
document.documentElement.lang=t('de','en')
const format=new Intl.NumberFormat(t('de-DE','en-US'),{maximumFractionDigits:2})
const m=n=>format.format(n)+' m'
const prompt=t('Wähle einen Startpunkt an Land.','Choose a starting point on land.')
for(const [id,value] of Object.entries({
  title:t('Planetenatlas','Planet atlas'),lang:t('EN','DE'),
  intro:t('Geländevorschau · Noch keine Spielpartie. Zwei Orte anklicken, um den direkten Landweg zu prüfen.',
    'Terrain preview · Not a match yet. Select two locations to check a direct land route.'),
  bodyLabel:t('Himmelskörper','Celestial body'),radiusLabel:t('Radius','Radius'),seedLabel:t('Startwert','Seed'),
  plan:t('Baufläche planen','Plan construction'),seatsLabel:t('Spieler','Players'),camp:t('Startplätze erkunden','Explore starting sites'),
  apply:t('Gelände anzeigen','Show terrain'),circ:t('Umfang','Circumference'),area:t('Oberfläche','Surface area'),
  back:t('← Kartenatlas','← Map atlas'),reset:t('Zurücksetzen','Reset'),
  hint:t('Ziehen zum Drehen · Mausrad oder zwei Finger zum Zoomen','Drag to rotate · Scroll or pinch to zoom')
}))$(id).textContent=value
document.title='Earth Empire · '+$('title').textContent
for(let i=1;i<=8;i++)$('seats').add(new Option(i,i))
$('seats').value=query.get('seats')??2
if(!$('seats').value)$('seats').value=2
const names=t(['Heimatplanet','Mond','Zweiter Planet'],['Home planet','Moon','Second planet'])
const radii=[2048,384,12000]
names.forEach((name,i)=>$('body').add(new Option(name,i)))
for(const value of [384,1024,2048,4096,12000])$('radius').add(new Option(m(value),value))
$('body').value=query.get('body')??0
if(!$('body').value)$('body').value=0
$('radius').value=query.get('radius')??radii[+$('body').value]
if(!$('radius').value)$('radius').value=radii[+$('body').value]
$('seed').value=query.get('seed')??42
if(!$('seed').validity.valid)$('seed').value=42
$('body').onchange=()=>{$('radius').value=radii[+$('body').value]}
const canvas=$('world')
canvas.setAttribute('aria-label',$('title').textContent)
const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
// A CPU rasterizer can queue seconds of globe draws while the network
// continues to deliver input. Keep CSS coordinates and picking unchanged.
const context=renderer.getContext()
const info=context.getExtension('WEBGL_debug_renderer_info')
const software=!!info&&/swiftshader|llvmpipe|softpipe|software rasterizer/i.test(context.getParameter(info.UNMASKED_RENDERER_WEBGL))
const density=Math.min(2,devicePixelRatio)
renderer.setPixelRatio(density)
const scene=new T.Scene(),camera=new T.PerspectiveCamera(38,1,.01,20)
const w=1536,h=w/2,data=new Uint8Array(w*h*4)
const relief=new T.DataTexture(data,w,h)
relief.wrapS=T.RepeatWrapping
relief.magFilter=relief.minFilter=T.LinearFilter
const wear=settlementWear()
const sphere=new T.Mesh(new T.SphereGeometry(1,192,128),new T.ShaderMaterial({
  uniforms:{...wear.uniforms,relief:{value:relief},grass:{value:null},stone:{value:null},metres:{value:0},moon:{value:false}},
  vertexShader:`
    varying vec2 coord;
    varying vec3 local,normalEye,eye;
    void main(){
      coord=uv;
      local=position;
      normalEye=normalMatrix*normal;
      vec4 view=modelViewMatrix*vec4(position,1.);
      eye=-view.xyz;
      gl_Position=projectionMatrix*view;
    }`,
  fragmentShader:wearShader+`
    uniform sampler2D relief,grass,stone,vision;
    uniform vec2 viewport;
    uniform float metres;
    uniform bool moon;
    // World-space projections keep ground detail anchored across the poles
    // and the atlas longitude seam, even when the camera rolls.
    vec3 surfaceColor(sampler2D scan,vec3 p,vec3 weight){
      return texture2D(scan,p.yz).rgb*weight.x+texture2D(scan,p.xz).rgb*weight.y+
        texture2D(scan,p.xy).rgb*weight.z;
    }
    varying vec2 coord;
    varying vec3 local,normalEye,eye;
    float heightAt(vec2 uv){
      vec2 rg=texture2D(relief,uv).rg;
      return dot(rg,vec2(256.,1.))/257.-.5;
    }
    void main(){
      float level=heightAt(coord);
      vec3 n=normalize(normalEye),v=normalize(eye);
      vec3 light=normalize(vec3(-.72,.45,.76));
      float lat=abs(local.y);
      float depth=max(0.,-level);
      vec3 ocean=mix(vec3(.045,.43,.42),vec3(.009,.11,.21),smoothstep(.0,.06,depth));
      ocean=mix(ocean,vec3(.004,.023,.064),smoothstep(.03,.24,depth));
      float arid=smoothstep(.15,.43,lat)*(1.-smoothstep(.44,.67,lat));
      vec3 land=mix(vec3(.035,.118,.043),vec3(.32,.23,.095),arid);
      land=mix(vec3(.62,.49,.25),land,smoothstep(.0,.012,level));
      land=mix(land,vec3(.22,.22,.115),smoothstep(.035,.13,level));
      land=mix(land,vec3(.21,.17,.13),smoothstep(.10,.19,level));
      land=mix(land,vec3(.84,.9,.91),smoothstep(.18,.23,level+pow(lat,6.)*.29));
      if(metres>0.){
        vec3 up=normalize(local);
        vec3 p=up*metres;
        vec3 weight=pow(abs(up),vec3(6.));
        weight/=dot(weight,vec3(1.));
        float nearView=1.-smoothstep(130.,540.,length(eye)*metres);
        vec3 detail=surfaceColor(grass,p/13.,weight);
        vec3 gravel=surfaceColor(stone,p/9.,weight);
        float blend=.5+.24*sin(dot(p,vec3(.11,.04,.16)))+.26*cos(dot(p,vec3(.05,-.21,.07)));
        vec3 meadow=detail*vec3(.86,1.12,.78);
        vec3 ground=mix(meadow,gravel,.08+.42*smoothstep(.55,.95,blend));
        if(moon)ground=gravel*vec3(.79,.82,.96);
        vec3 wear=settlementMask(p);
        vec3 chips=surfaceColor(stone,p/3.2,weight);
        float scuff=dot(detail,vec3(.8,1.3,.7))-.31+.18*sin(dot(p,vec3(2.4,1.1,3.8)));
        vec3 yard=trodden(ground,wear,chips,gravel,scuff);
        ground=moon?mix(ground,yard.bgr*.7,.65):yard;
        land=mix(land,ground,nearView);
      }
      vec3 c=mix(ocean,land,smoothstep(-.001,.001,level));
      vec3 du=dFdx(-eye),dv=dFdy(-eye);
      vec3 slope=cross(dv,n)*dFdx(level)+cross(n,du)*dFdy(level);
      vec3 rock=normalize(n-.46*slope/max(.0000001,dot(du,cross(dv,n))));
      float dry=smoothstep(-.004,.003,level);
      float shine=pow(max(0.,dot(reflect(-light,n),v)),55.)*(1.-dry);
      float sun=max(0.,dot(light,mix(n,rock,dry)));
      float rim=pow(1.-clamp(dot(n,v),0.,1.),3.);
      c*=.23+1.23*sun;
      c+=vec3(.34,.42,.45)*shine+vec3(.07,.22,.38)*rim;
      if(metres>0.){
        vec3 full=c;
        float sight=texture2D(vision,gl_FragCoord.xy/viewport).r;
        vec3 hidden=vec3(.002,.006,.010)+vec3(.012,.026,.034)*rim;
        vec3 memory=mix(vec3(dot(c,vec3(.21,.72,.07))),c,.35)*.38;
        c=mix(hidden,memory,smoothstep(.0,.35,sight));
        c=mix(c,full,smoothstep(.35,1.,sight));
      }
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`
}))
scene.add(sphere)
const marks=new T.Group()
sphere.add(marks)
let id,radius,seed,start,seats,site
const models=surfaceModels(renderer,scene,camera,sphere,software,submit,wear)
const placement=blueprint(sphere,models,canvas,projectCursor,submit)
const contacts=globeContacts($('contacts'),sphere,camera,models)
const vision=globeVision(renderer,camera,sphere)
// Camera gestures, visibility changes and animation all submit through
// one queue. Retain the newest scene while a software frame is in flight.
let pending=0,fence,submittedAt,dirtyVision=false
function renderWorld(){
  renderer.render(scene,camera)
  // Contact labels can switch bodies before the software queue paints.
  if(canvas.dataset.renderedBody!==String(id))canvas.dataset.renderedBody=id
}
function flush(){
  pending=0
  if(fence){
    if(context.clientWaitSync(fence,0,0)===context.TIMEOUT_EXPIRED){
      pending=requestAnimationFrame(flush)
      return
    }
    context.deleteSync(fence)
    fence=null
    // A slow software frame can monopolise the compositor. Leave a paint
    // opportunity for HUD changes and input before starting another draw.
    const elapsed=performance.now()-submittedAt
    if(elapsed>100){
      pending=setTimeout(()=>{pending=requestAnimationFrame(flush)},Math.min(250,elapsed/2))
      return
    }
  }
  submittedAt=performance.now()
  if(dirtyVision)vision.render()
  dirtyVision=false
  renderWorld()
  fence=context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE,0)
}
function submit(){
  if(!software||$('match').hidden)return renderWorld()
  if(!pending)pending=requestAnimationFrame(flush)
}
const draw=()=>{
  if(id===undefined)return
  const altitude=camera.position.z-1
  const tilt=$('match').hidden?0:.88*(1-T.MathUtils.smoothstep(altitude*radius,24,105))
  camera.position.y=-altitude*Math.tan(tilt)
  camera.lookAt(0,0,1)
  camera.near=$('match').hidden?.01:.001
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  if(software)terrainBand(sphere.geometry,camera.position.clone().applyQuaternion(sphere.quaternion.clone().invert()))
  if(software&&!$('match').hidden)dirtyVision=true
  else vision.render()
  contacts.update()
  placement.refresh()
  submit()
}
const surface=new T.Sphere(new T.Vector3(),1)
const closeZoom=(metres=80)=>1+metres/(radius*2*Math.tan(camera.fov*Math.PI/360))
$('overview').textContent=t('Übersicht','Overview')
$('centreUnit').textContent=t('Zur Auswahl','Centre selection')
$('overview').onclick=()=>{camera.position.z=3.72;draw()}
function resize(){
  const {clientWidth:x,clientHeight:y}=canvas
  const ratio=software&&!$('match').hidden?Math.min(density,640/Math.max(1,x,y)):density
  if(ratio!==renderer.getPixelRatio())renderer.setPixelRatio(ratio)
  renderer.setSize(x,y,false)
  camera.aspect=x/y
  camera.updateProjectionMatrix()
  draw()
}
function clear(){
  for(const item of [...marks.children]){
    item.geometry.dispose()
    item.material.dispose()
    item.removeFromParent()
  }
  start=null
}
function reset(){
  $('plan').hidden=true
  site=0
  clear()
  camera.position.z=3.72
  sphere.rotation.set(.16,-.48,0)
  $('result').textContent=prompt
  if($('match').hidden)resize()
}
$('reset').onclick=reset
function apply(){
  id=+$('body').value
  radius=+$('radius').value
  seed=+$('seed').value
  seats=+$('seats').value
  const atlas=new URLSearchParams(location.search)
  atlas.set('seats',seats)
  atlas.delete('body');atlas.delete('radius');atlas.set('seed',seed)
  const back=new URLSearchParams(atlas)
  back.set('atlas','1')
  $('back').href='/atlas.html?'+back
  atlas.set('body',id);atlas.set('radius',radius)
  history.replaceState(null,'','?'+atlas+(location.hash.startsWith('#match=')?location.hash:''))
  atlas.set('lang',t('en','de'))
  $('lang').href='?'+atlas
  $('length').textContent=m(2*Math.PI*radius)
  $('surface').textContent=format.format(4*Math.PI*radius*radius/1e6)+' km²'
  // Match Three's sphere UV convention. Only the visual texture is
  // quantised. Picks and movement query the continuous Rust surface.
  const scale=65535/(.14*Math.min(radius,2048))
  const sin=[],cos=[]
  for(let i=0;i<w;i++){
    const a=2*Math.PI*(i+.5)/w
    sin.push(Math.sin(a));cos.push(-Math.cos(a))
  }
  for(let j=0;j<h;j++){
    const b=Math.PI*(1-(j+.5)/h),r=Math.sin(b),y=Math.cos(b)
    for(let i=0;i<w;i++){
      const n=Math.round(32767.5+k.globe_height(id,radius,seed,r*cos[i],y,r*sin[i])*scale)
      const pixel=4*(j*w+i)
      data[pixel]=n>>8;data[pixel+1]=n&255
    }
  }
  relief.needsUpdate=true
  reset()
}
document.querySelector('form').onsubmit=e=>{e.preventDefault();apply()}
function marker(point,color,size=.012){
  const pin=new T.Mesh(new T.SphereGeometry(size,16,12),new T.MeshBasicMaterial({color}))
  pin.position.copy(point).multiplyScalar(1.005)
  marks.add(pin)
}
$('camp').onclick=()=>{
  clear()
  const ptr=k.globe_camps(id,radius,seed,seats)
  if(!ptr){
    $('result').textContent=t('Zu wenig Land. Ändere den Startwert.','Insufficient land. Change the seed.')
    draw()
    return
  }
  const rows=floatView(ptr,seats*175).slice()
  for(let i=0;i<seats;i++){
    const up=new T.Vector3().fromArray(rows,i*175)
    if(i!==site)marker(up,0xffdb70)
  }
  const base=site*175,pose=rows.slice(base,base+6),half=rows[base+6]
  const up=new T.Vector3().fromArray(pose),north=new T.Vector3().fromArray(pose,3)
  sphere.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(
    new T.Vector3().crossVectors(north,up),north,up)).invert()
  camera.position.z=1.78
  const path=[]
  for(let j=0;j<=64;j++){
    const a=2*Math.PI*j/64,x=Math.cos(a),z=Math.sin(a)
    const length=half/Math.max(Math.abs(x),Math.abs(z))
    const p=floatView(k.globe_step(id,radius,...pose,Math.atan2(x,z),length),7)
    path.push(new T.Vector3().fromArray(p).multiplyScalar(1.002))
  }
  marks.add(new T.Line(new T.BufferGeometry().setFromPoints(path),new T.LineBasicMaterial({color:0xffab29})))
  marker(up,0xffdb70,Math.min(.005,half/radius/4))
  $('result').textContent=t('Startplatz ','Starting site ')+(site+1)+' / '+seats+
    t(' · Trockene Fläche ',' · Dry area ')+m(half*2)+' × '+m(half*2)
  const seat=site
  $('plan').hidden=false
  $('plan').onclick=()=>openDistrict({id,radius,seed,seat},pose,half,t,null,chooseDestination)
  site=(site+1)%seats
  draw()
}
const destination=$('destination'),figure=canvas.parentElement,main=figure.parentElement
let sendDestination
function chooseDestination(worker,send){
  const ptr=k.globe_camps(id,radius,seed,seats)
  const base=((site+seats-1)%seats)*175
  const pose=floatView(ptr,seats*175).slice(base,base+6)
  const [x,z]=worker.at
  const up=worker.journey?.up??floatView(k.globe_step(id,radius,...pose,Math.atan2(x,z),Math.hypot(x,z)),3).slice()
  const pin=new T.Mesh(new T.SphereGeometry(.006,12,8),new T.MeshBasicMaterial({color:0x61ffdc}))
  pin.position.fromArray(up).multiplyScalar(1.005)
  marks.add(pin)
  sendDestination=send
  $('destinationTitle').textContent=t('Fernziel wählen','Choose destination')
  $('destinationHelp').textContent=t('Türkis zeigt den Bürger. Klicke auf Land, um ihn dorthin zu schicken.','The citizen is marked in turquoise. Click land to move there.')
  $('cancelDestination').textContent=t('Abbrechen','Cancel')
  $('cancelDestination').onclick=()=>destination.close()
  destination.append(figure)
  destination.onclose=()=>{
    sendDestination=null
    pin.removeFromParent()
    pin.geometry.dispose()
    pin.material.dispose()
    main.append(figure)
    resize()
  }
  destination.showModal()
  resize()
  canvas.focus()
}
const ray=new T.Raycaster()
function projectCursor(x,y){
  const rect=canvas.getBoundingClientRect()
  ray.setFromCamera(new T.Vector2(2*(x-rect.left)/rect.width-1,1-2*(y-rect.top)/rect.height),camera)
  const hit=ray.ray.intersectSphere(surface,new T.Vector3())
  if(!hit)return
  const inverse=sphere.quaternion.clone().invert()
  const up=hit.applyQuaternion(inverse).normalize()
  const forward=new T.Vector3(0,1,0).applyQuaternion(inverse).projectOnPlane(up).normalize()
  return {x:x-rect.left,y:y-rect.top,up:up.toArray(),forward:forward.toArray()}
}
function pick(x,y,extend=false,button='tap'){
  const cursor=projectCursor(x,y)
  if(!$('match').hidden){
    if(!cursor)return
    contacts.pick(cursor.x,cursor.y,cursor.up,cursor.forward,ray,extend,button)
    return
  }
  const hit=ray.intersectObject(sphere,false)[0]
  if(!hit)return
  const point=sphere.worldToLocal(hit.point).normalize()
  const height=k.globe_height(id,radius,seed,...point)
  if(destination.open){
    if(height<=0){$('destinationHelp').textContent=t('Wasser. Wähle ein Landziel.','Water. Choose land.');return}
    sendDestination(point.toArray())
    destination.close()
    return
  }
  if(!start){
    clear()
    if(height<=0){
      $('result').textContent=t('Wassertiefe ','Water depth ')+m(-height)+' · '+prompt
    }else{
      start=point
      marker(point,0xffdb70)
      $('result').textContent=t('Höhe ','Altitude ')+m(height)+t(' · Ziel wählen.',' · Choose destination.')
    }
  }else{
    const tangent=point.clone().addScaledVector(start,-start.dot(point))
    if(tangent.lengthSq()<1e-20)return
    tangent.normalize()
    const pose=[...start,...tangent]
    const distance=floatView(k.globe_approach(id,radius,...pose,id,...point,0),7)[6]
    const travel=floatView(k.globe_walk(id,radius,seed,...pose,distance),8)
    const length=travel[6],status=travel[7]
    const end=new T.Vector3().fromArray(travel)
    const path=[]
    for(let i=0;i<=128;i++){
      const p=floatView(k.globe_step(id,radius,...pose,0,length*i/128),7)
      path.push(new T.Vector3().fromArray(p).multiplyScalar(1.003))
    }
    marks.add(new T.Line(new T.BufferGeometry().setFromPoints(path),new T.LineBasicMaterial({color:0xffed96})))
    marker(end,status?0xff8557:0xadffcc)
    const label=t(['Ziel erreicht','Küste erreicht','Teilstrecke'],['Destination reached','Reached coast','Partial route'])
    $('result').textContent=label[status]+' · '+m(length)+t(' von ',' of ')+m(distance)
    start=null
  }
  draw()
}
const pointers=new Map()
let click,box
function zoom(scale){
  if(id===undefined)return
  camera.position.z=$('match').hidden?T.MathUtils.clamp(camera.position.z*scale,1.26,5):
    T.MathUtils.clamp(1+(camera.position.z-1)*scale,1+12/radius,5)
  draw()
}
let handlePan
function rotate(x,y){
  sphere.rotateOnWorldAxis(new T.Vector3(0,1,0),x)
  sphere.rotateOnWorldAxis(new T.Vector3(1,0,0),y)
  draw()
  handlePan?.()
}
const {bindings}=readControls()
const held=new Set()
const axis=(a,b)=>Number(held.has(bindings[a]))-Number(held.has(bindings[b]))
let panFrame,lastPan
function pan(now){
  panFrame=null
  if(!held.size||$('match').hidden||document.querySelector('dialog[open]'))return
  const dt=Math.min(.08,(now-lastPan)/1000)
  lastPan=now
  const speed=(camera.position.z-1)*dt*.65
  sphere.rotateOnWorldAxis(new T.Vector3(0,0,1),axis('turnRight','turnLeft')*dt*1.6)
  rotate(axis('left','right')*speed,axis('up','down')*speed)
  panFrame=requestAnimationFrame(pan)
}
window.addEventListener('keydown',e=>{
  if($('match').hidden||!radius||document.querySelector('dialog[open]'))return
  const key=gameKey(e)
  if(!key||!['up','down','left','right','turnLeft','turnRight'].some(action=>bindings[action]===key))return
  e.preventDefault()
  held.add(key)
  if(!panFrame){
    lastPan=performance.now()
    panFrame=requestAnimationFrame(pan)
  }
},true)
window.addEventListener('keyup',e=>held.delete(keyCode(e)),true)
for(const event of ['blur','focusin','visibilitychange'])window.addEventListener(event,()=>held.clear(),true)
canvas.oncontextmenu=e=>e.preventDefault()
canvas.ondblclick=e=>{
  if(!$('match').hidden&&e.button===0)pick(e.clientX,e.clientY,false,'same')
}
canvas.onpointerdown=e=>{
  canvas.focus({preventScroll:true})
  canvas.setPointerCapture(e.pointerId)
  pointers.set(e.pointerId,new T.Vector2(e.clientX,e.clientY))
  click=pointers.size===1?pointers.get(e.pointerId).clone():null
  box?.cancel()
  box=click&&e.button===0&&e.pointerType!=='touch'?contacts.beginBox(click,e.ctrlKey):null
}
canvas.onpointermove=e=>{
  const last=pointers.get(e.pointerId)
  if(!last)return
  const now=new T.Vector2(e.clientX,e.clientY)
  if(click&&click.distanceTo(now)>4)click=null
  if(pointers.size===2){
    const other=[...pointers.values()].find(p=>p!==last)
    zoom(last.distanceTo(other)/Math.max(1,now.distanceTo(other)))
  }else if(!click&&box){
    box.move(now)
  }else if(!click&&($('match').hidden||e.pointerType==='touch'||e.buttons===4)){
    const factor=(camera.position.z-1)/canvas.clientHeight
    rotate((now.x-last.x)*factor,(now.y-last.y)*factor)
  }
  last.copy(now)
}
canvas.onpointerup=e=>{
  if(!pointers.has(e.pointerId))return
  const end=new T.Vector2(e.clientX,e.clientY)
  if(box&&(!click||click.distanceTo(end)>4))box.move(end,true)
  else if(click&&click.distanceTo(end)<=4&&e.button!==1){
    box?.cancel()
    pick(e.clientX,e.clientY,e.ctrlKey?'add':e.shiftKey,e.pointerType==='touch'?'tap':e.button)
  }
  box=null
  pointers.delete(e.pointerId)
  click=null
}
function cancelGesture(){
  box?.cancel()
  box=click=null
  pointers.clear()
}
canvas.onpointercancel=cancelGesture
canvas.onlostpointercapture=e=>{if(pointers.has(e.pointerId))cancelGesture()}
window.addEventListener('blur',cancelGesture)
window.addEventListener('keydown',e=>{
  if(box&&e.key==='Escape'){
    cancelGesture()
    e.preventDefault()
    e.stopPropagation()
  }
},true)
canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(.001*e.deltaY))}
canvas.onkeydown=e=>{
  // With Num Lock off, group keys also report ArrowLeft etc. Let the match handle them.
  if(!$('match').hidden&&/^Numpad[0-9]$/.test(e.code))return
  const step=Math.min(.12,(camera.position.z-1)*.12)
  const moves={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]}
  if(e.defaultPrevented)return
  if(moves[e.key])rotate(...moves[e.key])
  else if(e.key==='+'||e.key==='-')zoom(e.key==='+'?.9:1.1)
  else if(e.key==='Enter')pick(...['left','top'].map((side,i)=>canvas.getBoundingClientRect()[side]+(i?canvas.clientHeight:canvas.clientWidth)/2))
  else return
  e.preventDefault()
}
new ResizeObserver(resize).observe(canvas)
setupMatch({placement,bindings,software,solo,t,names,joinKey,matchRoom,hosting,contacts,showVision(state){if(vision.sync(state))draw()},
onPan(handler){handlePan=handler},
view(){
  const inverse=sphere.quaternion.clone().invert()
  const metres=(camera.position.z-1)*radius*2*Math.tan(camera.fov*Math.PI/360)
  return {up:new T.Vector3(0,0,1).applyQuaternion(inverse),north:new T.Vector3(0,1,0).applyQuaternion(inverse),metres}
},
focus(body,worldSeed,point,forward,metres){
  $('body').value=body.id
  $('radius').value=body.radius
  $('seed').value=worldSeed
  $('seats').value=2
  if(id!==body.id||radius!==body.radius||seed!==worldSeed)apply()
  const uniforms=sphere.material.uniforms
  if(!uniforms.grass.value){
    const loader=new T.TextureLoader()
    for(const [key,file] of [['grass','grass_ground'],['stone','river_small_rocks']]){
      const texture=loader.load('/terrain/'+file+'_diff_1k.jpg',draw)
      texture.colorSpace=T.SRGBColorSpace
      texture.wrapS=texture.wrapT=T.RepeatWrapping
      uniforms[key].value=texture
    }
  }
  uniforms.metres.value=body.radius
  uniforms.moon.value=body.id===1
  clear()
  const up=new T.Vector3(...point)
  const north=new T.Vector3(...forward).projectOnPlane(up).normalize()
  sphere.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(
    new T.Vector3().crossVectors(north,up),north,up)).invert()
  camera.position.z=closeZoom(metres)
  $('globeTools').hidden=false
  $('hint').textContent=t('Links auswählen · Rechts befehlen · Mitteltaste ziehen zum Schwenken · Mausrad zum Zoomen',
    'Left to select · Right to order · Middle drag to pan · Scroll to zoom')
  resize()
}})

// A join URL can contain a different seed or body. Wait for the first
// authoritative focus before sampling the globe or drawing any terrain.
if($('match').hidden)apply()
else if(joinKey||hosting)history.replaceState(null,'',location.pathname+location.search)

if(invitation&&Number(invitation[2])<seats){
  site=Number(invitation[2])
  $('camp').click()
  if(!$('plan').hidden){
    const ptr=k.globe_camps(id,radius,seed,seats)
    const seat=Number(invitation[2]),base=seat*175
    const rows=floatView(ptr,seats*175)
    openDistrict({id,radius,seed,seat},rows.slice(base,base+6),rows[base+6],t,invitation[1])
  }
}
