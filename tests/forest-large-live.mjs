import {checkSoil} from './soil-contrast.mjs'
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {createGame} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'
import {worldSize} from '../web/terrain-rules.js'

// Use the same public observer snapshot for every renderer. Starting a match
// as an active player would restrict the test to the first twelve trees.
const seed=Number(process.env.FOREST_SEED??42)
const game=createGame(2,{profile:'AoC',startEpoch:6,mapType:'generated',terrainKind:1,mapSize:5,seed})
game.players[0].resigned=true
const state=playerView(game,0,updateVision(game)[0])
const width=worldSize(game.settings)
assert.equal(width,448)
const trees=state.entities.filter(e=>e.type==='tree').length
assert.ok(trees>400)
const soil=!!process.env.SOIL
const dir='build/forest-'+(process.env.FOREST_RUN||'current')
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
  await page.route('**/forest.html?frameProbe=1*',route=>route.fulfill({contentType:'text/html',body:`<!doctype html>
    <script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>
    <style>body{margin:0}#world{display:block;width:100vw;height:100vh}#map{display:none}</style>
    <canvas id="world"></canvas><canvas id="map" width="172" height="172"></canvas>`}))
  await page.goto(origin+'/forest.html?frameProbe=1'+(process.env.LITE?'&lite':''))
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
    window.measure=async(x,z,distance)=>{
      client.center.set(x,0,z)
      canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:1000*Math.log(distance/client.listener().distance)}))
      await next()
      await new Promise(resolve=>setTimeout(resolve,1500))
      const roots=scene.children.filter(n=>n.userData.type==='tree')
      // Instrument just one frame before timing. Count actual colour-pass
      // submissions, excluding shadows, reflections and selection rings.
      const ids=new Set(),restore=[]
      let triangles=0,draws=0
      for(const root of roots)for(const child of root.children.slice(0,-1))child.traverseVisible(mesh=>{
        if(!mesh.isMesh)return
        const hook=mesh.onBeforeRender
        mesh.onBeforeRender=function(renderer,s,camera,geometry,...args){
          hook.call(this,renderer,s,camera,geometry,...args)
          if(renderer.getRenderTarget()||!camera.isPerspectiveCamera)return
          ids.add(root.userData.id)
          triangles+=(geometry.index??geometry.attributes.position).count/3
          draws++
        }
        restore.push(()=>{mesh.onBeforeRender=hook})
      })
      await next()
      for(const reset of restore)reset()
      let frames=0
      const frame=()=>frames++
      const start=performance.now()
      canvas.addEventListener('earth-render',frame)
      await new Promise(resolve=>setTimeout(resolve,3000))
      canvas.removeEventListener('earth-render',frame)
      const fps=frames*1000/(performance.now()-start)
      return {loaded:roots.length,drawn:ids.size,draws,triangles,fps:Number(fps.toFixed(1))}
    }
  },state)
  assert.deepEqual(await page.locator("#world").boundingBox(),{x:0,y:0,width:1920,height:1080})
  const grove=state.entities.filter(e=>e.type==='tree').slice(0,12)
  const center=axis=>grove.reduce((sum,e)=>sum+e[axis],0)/grove.length
  const xy=seed===42?[-156,0]:[center('x'),center('z')]
  const views=soil?[['detail',-150,156,12],['field',-150,156,96],['overview',0,0,448]]:
    [['grove',...xy,24],['overview',0,0,448]]
  for(const [name,x,z,distance] of views){
    const sample=await page.evaluate(args=>window.measure(...args),[x,z,distance])
    console.log(browser.version(),name,{seed,width,trees,...sample})
    assert.equal(sample.loaded,trees)
    assert.ok(sample.fps>0)
    if(!soil||name==='overview')assert.ok(sample.drawn>=(name==='grove'?10:200))
    if(soil){
      const png=await page.screenshot({path:dir+'/'+name+'.png'})
      if(name!=='field')await checkSoil(page,png,name)
    }
    else await page.screenshot({path:dir+'/large-'+name+'.jpg',quality:94})
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
