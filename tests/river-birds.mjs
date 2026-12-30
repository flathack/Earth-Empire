import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {createGame} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'
import {frigates} from '../web/navy.js'

// Keep terrain, the moored skiff and one ship as scale references.
const hp=frigates[7].hp
const game=createGame(2,{profile:'AoC',startEpoch:13,revealMap:true})
const id=game.nextId++
game.entities.push({type:'boat',id,owner:0,x:-16,z:0,hp,maxHp:hp,
  warRaft:true,cooldown:0,frigateLevel:7,facing:1.93})
const state=playerView(game,0,updateVision(game,[],true)[0])
const dir=process.env.LITE?'build/birds-lite':'build/birds'
state.entities=state.entities.filter(e=>e.id===id)
await mkdir(dir,{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('requestfailed',r=>console.error(r.url(),r.failure()))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.route('**/gallery.html?frameProbe=1*',route=>route.fulfill({contentType:'text/html',body:`<!doctype html>
    <script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>
    <style>body{margin:0}#world{display:block;width:100vw;height:100vh}#map{display:none}</style>
    <canvas id="world"></canvas><canvas id="map" width="172" height="172"></canvas>`}))
  await page.goto(origin+'/gallery.html?frameProbe=1'+(process.env.LITE?'&lite':''))
  await page.evaluate(async state=>{
    const {Scene}=await import('three')
    const {view}=await import('/view.js')
    const {moraleZones}=await import('/morale.js')
    const canvas=document.querySelector('#world')
    const client=await view(canvas,document.querySelector('#map'))
    const after=Scene.prototype.onAfterRender
    let scene,eye
    Scene.prototype.onAfterRender=function(renderer,s,camera){
      after.call(this,renderer,s,camera)
      if(!renderer.getRenderTarget()&&camera.isPerspectiveCamera){scene=this;eye=camera}
    }
    client.playbackTime(state.tick,0)
    client.sync(state,[],moraleZones(state.entities,state.settings.moraleMode))
    const next=()=>new Promise(resolve=>canvas.addEventListener('earth-render',resolve,{once:true}))
    const zoom=async distance=>{
      canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:1000*Math.log(distance/client.listener().distance)}))
      await next()
      await new Promise(resolve=>setTimeout(resolve,1100))
    }
    window.frame=async({distance,yaw,tick,shore})=>{
      client.playbackTime(tick,0)
      client.facePlainsTown({x:Math.sin(yaw-Math.PI+.48),z:Math.cos(yaw-Math.PI+.48)})
      if(shore)client.center.set(shore,0,1.3)
      else{
        const a=tick*.0164
        const reach=(7.4+1.3*Math.sin(3*a))/Math.tan(.25+distance/65)
        client.center.set(-5+20*Math.sin(a)-reach*Math.sin(yaw),0,1+14*Math.cos(a)-reach*Math.cos(yaw))
      }
      await zoom(distance)
      const bird=scene.getObjectByName('red-kite')
      const uv=bird.position.clone().project(eye)
      if(!bird.children.every(w=>w.material.opacity===bird.material.opacity))throw Error('wing fade mismatch')
      if(!['mallard-drake','mallard-hen'].every(n=>scene.getObjectByName(n).scale.x===.25))throw Error('duck scale mismatch')
      return {offset:Math.hypot(uv.x,uv.y),distance:bird.position.distanceTo(eye.position),
        visible:bird.visible,alpha:bird.material.opacity}
    }
    window.measure=async()=>{
      const times=[]
      const record=()=>times.push(performance.now())
      canvas.addEventListener('earth-render',record)
      await new Promise(resolve=>setTimeout(resolve,3000))
      canvas.removeEventListener('earth-render',record)
      const dt=times.slice(1).map((t,i)=>t-times[i]).sort((a,b)=>a-b)
      return [1000*dt.length/(times.at(-1)-times[0]),dt[Math.floor(dt.length*.95)]]
    }
  },state)
  for(const [name,distance,yaw,tick,shore] of [
    ['bank',8,-.38,93,-11],['deck',9,-.38,0,-16],['river',22,-.38,0,-14],
    ['east',18,Math.PI/2,0],['south',18,0,0],['turn',17,Math.PI,240],
    ['fade',22,0,0],['overview',32,0,0]
  ]){
    const shot=await page.evaluate(opts=>window.frame(opts),{distance,yaw,tick,shore})
    console.log(name,shot)
    if(!shore)assert.ok(shot.offset<.03)
    if(name==='fade')assert.ok(shot.visible&&shot.alpha>0&&shot.alpha<1)
    else if(shore||name==='overview')assert.ok(shot.visible&&shot.alpha===1)
    else assert.ok(!shot.visible&&shot.alpha===0)
    await page.screenshot({path:dir+'/'+name+'.jpg',quality:94})
    if(['south','overview'].includes(name))console.log(name,browser.version(),await page.evaluate(()=>window.measure()))
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
