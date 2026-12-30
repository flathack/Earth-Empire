import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {createGame} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'
import {frigates} from '../web/navy.js'

// Isolate hull swaps from the match clock, using the normal scene and visibility.
const game=createGame(2,{profile:'AoC',startEpoch:13,revealMap:true})
const id=game.nextId++
game.entities.push({type:'boat',id,owner:0,x:-16,z:0,hp:220,maxHp:220,warRaft:true,cooldown:0,facing:1.93})
const state=playerView(game,0,updateVision(game,[],true)[0])
const wreck=!!process.env.WRECK
const dir=wreck?'build/wreck-gallery':'build/frigate-gallery'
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
    window.hull=async({id,level,hp,wreck})=>{
      const ship=state.entities.find(e=>e.id===id)
      Object.assign(ship,{frigateLevel:level,hp,maxHp:hp})
      state.players[0].frigateLevel=level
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
  for(const [level,{hp}] of frigates.entries()){
    const roots=await page.evaluate(args=>window.hull(args),{id,level,hp,wreck})
    assert.deepEqual(roots,wreck?[level?'frigate-wreck-'+level:'war-raft-wreck']:[level?'frigate-'+level:'war-raft'])
    await page.screenshot({path:dir+'/hull-'+level+'.jpg',quality:94})
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
