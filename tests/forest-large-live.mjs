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
const mapSize=Number(process.env.FOREST_SIZE??5)
assert.ok([5,6,7].includes(mapSize))
const game=createGame(2,{profile:'AoC',startEpoch:6,mapType:'generated',terrainKind:1,mapSize,seed})
game.players[0].resigned=true
const state=playerView(game,0,updateVision(game)[0])
const width=worldSize(game.settings)
assert.equal(width,[448,768,1024][mapSize-5])
const trees=state.entities.filter(e=>e.type==='tree').length
assert.ok(trees>400)
const soil=!!process.env.SOIL
const dir='build/forest-'+(process.env.FOREST_RUN||'current')
await mkdir(dir,{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const profile=process.env.FOREST_PROFILE==='1'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing',...(profile?['--enable-webgl-developer-extensions']:[])]:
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
  await page.evaluate(async ({state,profile})=>{
    const {Scene,Frustum,Matrix4}=await import('three')
    const {view}=await import('/view.js')
    const {moraleZones}=await import('/morale.js')
    const canvas=document.querySelector('#world')
    let gl,timer,active=false,start,query
    const timings=[],queries=[]
    function measure(phase,renderer){
      if(!active)return
      if(phase==='camera'){
        start=performance.now()
        gl=renderer.getContext()
        timer??=gl.getExtension('EXT_disjoint_timer_query_webgl2')
        if(timer){
          query=gl.createQuery()
          gl.beginQuery(timer.TIME_ELAPSED_EXT,query)
        }
      }else if(phase==='end'){
        if(timer){
          gl.endQuery(timer.TIME_ELAPSED_EXT)
          queries.push(query)
        }
        timings.push(performance.now()-start)
      }
    }
    const client=await view(canvas,document.querySelector('#map'),undefined,profile?measure:undefined)
    const after=Scene.prototype.onAfterRender
    let scene,eye
    Scene.prototype.onAfterRender=function(renderer,s,camera){
      after.call(this,renderer,s,camera)
      if(!renderer.getRenderTarget()&&camera.isPerspectiveCamera){scene=this;eye=camera}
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
      const ids=new Set(),restore=[],positions=new Map()
      const expected=new Set(),submitted=new Set()
      const frustum=new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse))
      function submit(id,part){
        const key=id+':'+part
        if(submitted.has(key))throw Error('Duplicate tree part '+key)
        submitted.add(key)
        ids.add(id)
      }
      const key=m=>[12,13,14].map(i=>Math.fround(m.elements[i])).join(',')
      let triangles=0,draws=0,instances=0
      function watch(mesh,root){
        if(!mesh.isMesh)return
        const hook=mesh.onBeforeRender
        mesh.onBeforeRender=function(renderer,s,camera,geometry,...args){
          hook.call(this,renderer,s,camera,geometry,...args)
          if(renderer.getRenderTarget()||!camera.isPerspectiveCamera)return
          if(root)submit(root.userData.id,mesh.name)
          else{
            const m=mesh.matrixWorld.clone()
            for(let i=0;i<mesh.count;i++){
              mesh.getMatrixAt(i,m)
              submit(positions.get(key(m)),mesh.name.slice('forest-'.length))
            }
            instances+=mesh.count
          }
          triangles+=(geometry.index??geometry.attributes.position).count/3*(root?1:mesh.count)
          draws++
        }
        restore.push(()=>{mesh.onBeforeRender=hook})
      }
      for(const root of roots){
        positions.set(key(root.matrixWorld),root.userData.id)
        for(const child of root.children.slice(0,-1))child.traverseVisible(mesh=>{
          if(mesh.isMesh&&root.visible&&frustum.intersectsObject(mesh))expected.add(root.userData.id+':'+mesh.name)
          watch(mesh,root)
        })
      }
      for(const mesh of scene.children)if(mesh.isInstancedMesh&&mesh.name.startsWith('forest-'))watch(mesh)
      await next()
      for(const reset of restore)reset()
      if(ids.has(undefined))throw Error('Tree instance without a matching entity')
      if(submitted.size!==expected.size||[...expected].some(k=>!submitted.has(k)))throw Error('Tree parts changed after batching')
      active=profile
      let frames=0
      const frame=()=>frames++
      const start=performance.now()
      canvas.addEventListener('earth-render',frame)
      await new Promise(resolve=>setTimeout(resolve,3000))
      canvas.removeEventListener('earth-render',frame)
      const fps=frames*1000/(performance.now()-start)
      active=false
      const summary=values=>{
        if(!values.length)return null
        values.sort((a,b)=>a-b)
        return [.5,.95].map(q=>Number(values[Math.floor(q*values.length)].toFixed(2)))
      }
      const stats={}
      if(profile){
        for(let i=0;i<8;i++)await next()
        const gpu=[]
        const valid=timer&&!gl.getParameter(timer.GPU_DISJOINT_EXT)
        for(const q of queries){
          if(valid&&gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE))
            gpu.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6)
          gl.deleteQuery(q)
        }
        Object.assign(stats,{frames:timings.length,cpuMs:summary(timings),gpuFrames:gpu.length,gpuMs:summary(gpu)})
        queries.length=timings.length=0
      }
      return {...stats,loaded:roots.length,drawn:ids.size,draws,instances,triangles,fps:Number(fps.toFixed(1))}
    }
  },{state,profile})
  assert.deepEqual(await page.locator("#world").boundingBox(),{x:0,y:0,width:1920,height:1080})
  const grove=state.entities.filter(e=>e.type==='tree').slice(0,12)
  const center=axis=>grove.reduce((sum,e)=>sum+e[axis],0)/grove.length
  const xy=seed===42&&mapSize===5?[-156,0]:[center('x'),center('z')]
  const views=soil?[['detail',-150,156,12],['field',-150,156,96],['overview',0,0,width]]:
    [['grove',...xy,24],['overview',0,0,width]]
  for(const [name,x,z,distance] of views){
    const sample=await page.evaluate(args=>window.measure(...args),[x,z,distance])
    console.log(browser.version(),name,{seed,width,trees,...sample})
    assert.equal(sample.loaded,trees)
    assert.ok(sample.fps>0)
    if(!soil||name==='overview')assert.ok(sample.drawn>=(name==='grove'?10:200))
    if(name==='overview'){
      assert.ok(sample.instances>=sample.drawn)
      assert.ok(sample.draws<=40)
    }
    if(soil){
      const png=await page.screenshot({path:dir+'/'+name+'.png'})
      if(name!=='field')await checkSoil(page,png,name)
    }
    else await page.screenshot({path:dir+'/large-'+name+'.jpg',quality:94})
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
