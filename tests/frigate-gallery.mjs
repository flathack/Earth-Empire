import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {createGame} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'
import {kernel} from '../web/kernel.js'
import {frigates} from '../web/navy.js'

// Isolate hull swaps from the match clock, using the normal scene and visibility.
const ferry=!!process.env.FERRY
const hulls=ferry?Array.from({length:kernel.ferry_count()},(_,i)=>({hp:kernel.ferry_hp(i)})):frigates
const game=createGame(2,{profile:'AoC',startEpoch:13,revealMap:true})
const id=game.nextId++
game.entities.push({type:'boat',id,owner:0,x:-16,z:0,hp:hulls[0].hp,maxHp:hulls[0].hp,
  ...(ferry?{transport:true,passengers:[]}:{warRaft:true,cooldown:0}),facing:1.93})
const state=playerView(game,0,updateVision(game,[],true)[0])
const wreck=!!process.env.WRECK
const dir=ferry?'build/ferry-gallery':wreck?'build/wreck-gallery':'build/frigate-gallery'
await mkdir(dir,{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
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
    let scene
    Scene.prototype.onAfterRender=function(renderer,s,camera){
      after.call(this,renderer,s,camera)
      if(!renderer.getRenderTarget()&&camera.isPerspectiveCamera)scene=this
    }
    client.playbackTime(state.tick,0)
    client.sync(state,[],moraleZones(state.entities,state.settings.moraleMode))
    const next=()=>new Promise(resolve=>canvas.addEventListener('earth-render',resolve,{once:true}))
    const zoom=async distance=>{
      canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:1000*Math.log(distance/client.listener().distance)}))
      await next()
      await new Promise(resolve=>setTimeout(resolve,300))
    }
    window.ferryDetail=async({id,distance})=>{
      await zoom(distance)
      const root=scene.children.find(n=>n.userData.id===id)
      return root.getObjectByName('ferry-detail').visible
    }
    window.fps=async()=>{
      let frames=0
      const count=()=>frames++
      canvas.addEventListener('earth-render',count)
      const start=performance.now()
      await new Promise(resolve=>setTimeout(resolve,3000))
      canvas.removeEventListener('earth-render',count)
      return frames*1000/(performance.now()-start)
    }
    window.hull=async({id,level,hp,wreck,ferry})=>{
      const ship=state.entities.find(e=>e.id===id)
      const key=ferry?'ferryLevel':'frigateLevel'
      Object.assign(ship,{[key]:level,hp,maxHp:hp})
      state.players[0][key]=level
      client.center.set(ship.x,0,ship.z)
      canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:1000*Math.log(9/client.listener().distance)}))
      client.sync(state,[],moraleZones(state.entities,state.settings.moraleMode))
      await next()
      if(wreck){
        const sunk={...state,tick:state.tick+1,entities:state.entities.filter(e=>e.id!==id)}
        client.playbackTime(sunk.tick,0)
        client.sync(sunk,[],moraleZones(sunk.entities,sunk.settings.moraleMode))
        await next()
        client.playbackTime(sunk.tick+35,0)
        await next()
        await new Promise(resolve=>setTimeout(resolve,300))
        return scene.children.filter(n=>n.userData.wreck===id).map(n=>n.name)
      }
      await new Promise(resolve=>setTimeout(resolve,500))
      return scene.children.filter(n=>n.userData.id===id).map(n=>n.children[0].name)
    }
  },state)
  for(const [level,{hp}] of hulls.entries()){
    const roots=await page.evaluate(args=>window.hull(args),{id,level,hp,wreck,ferry})
    if(ferry)assert.deepEqual(roots,[(wreck?'transport-wreck-':'transport-')+level])
    else assert.deepEqual(roots,wreck?[level?'frigate-wreck-'+level:'war-raft-wreck']:[level?'frigate-'+level:'war-raft'])
    await page.screenshot({path:dir+(ferry&&wreck?'/wreck-':'/hull-')+level+'.jpg',quality:94})
    if(ferry&&!wreck&&level){
      for(const distance of [56,9]){
        const visible=await page.evaluate(args=>window.ferryDetail(args),{id,distance})
        assert.equal(visible,!process.env.LITE&&distance===9)
      }
    }
  }
  if(ferry&&!wreck){
    const fps=await page.evaluate(()=>window.fps())
    assert.ok(fps>0)
    console.log(browser.version(),dir,'1920x1080','FPS',fps.toFixed(1))
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
