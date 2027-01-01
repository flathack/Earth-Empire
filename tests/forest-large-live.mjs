import {checkSoil} from './soil-contrast.mjs'
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {createGame} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'
import {terrainHeight,worldSize} from '../web/terrain-rules.js'

// Use the same public observer snapshot for every renderer. Starting a match
// as an active player would restrict the test to the first twelve trees.
const seed=Number(process.env.FOREST_SEED??42)
const mapSize=Number(process.env.FOREST_SIZE??5)
assert.ok([5,6,7,8,9].includes(mapSize))
const game=createGame(2,{profile:'AoC',startEpoch:6,mapType:'generated',terrainKind:1,mapSize,seed})
game.players[0].resigned=true
const state=playerView(game,0,updateVision(game)[0])
const width=worldSize(game.settings)
assert.equal(width,[448,768,1024,2048,3072][mapSize-5])
const trees=state.entities.filter(e=>e.type==='tree').length
assert.ok(trees>400)
const soil=!!process.env.SOIL
const dir='build/forest-'+(process.env.FOREST_RUN||'current')
await mkdir(dir,{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const profile=process.env.FOREST_PROFILE==='1'
const water=process.env.FOREST_WATER==='1'
const baseline=process.env.FOREST_BASELINE==='1'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing',...(profile?['--enable-webgl-developer-extensions']:[])]:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  const memory=process.env.FOREST_MEMORY?await page.context().newCDPSession(page):null
  const cpuRate=Number(process.env.FOREST_CPU_RATE??1)
  if(cpuRate!==1){
    const cdp=await page.context().newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:cpuRate})
  }
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.route('**/forest.html?frameProbe=1*',route=>route.fulfill({contentType:'text/html',body:`<!doctype html>
    <script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>
    <style>body{margin:0}#world{display:block;width:100vw;height:100vh}#map{display:none}</style>
    <canvas id="world"></canvas><canvas id="map" width="172" height="172"></canvas>`}))
  // Insert timing boundaries in the benchmark tab only, including when
  // comparing an older Docker image that predates this profiler.
  if(profile)await page.route('**/view.js',async route=>{
    const response=await route.fetch()
    let body=await response.text()
    for(const [marker,phase] of [['      minimap()','minimap'],['      const elapsed=(ms-flash)','postmap'],
      ['    try{renderer.render(scene,camera)}','graph'],['    mounted.prepare(mounts,camera)','batches'],
      ['    forest.prepare(trees,camera)','submit']]){
      assert.ok(body.includes(marker),marker)
      const mark="measure?.('"+phase+"');"
      body=body.replace(marker,phase==='submit'?marker+';'+mark:mark+marker)
    }
    await route.fulfill({response,body})
  })
  await page.goto(origin+'/forest.html?frameProbe=1'+(process.env.LITE?'&lite':''))
  await page.evaluate(async ({state,profile})=>{
    const {Scene,Frustum,Matrix4}=await import('three')
    const {view}=await import('/view.js')
    const {moraleZones}=await import('/morale.js')
    const canvas=document.querySelector('#world')
    let gl,timer,active=false,start,query,phaseStart,previous
    const phases={},intervals=[]
    const timings=[],queries=[]
    function measure(phase,renderer){
      if(!active)return
      const now=performance.now()
      if(phase!=='camera')(phases[previous]??=[]).push(now-phaseStart)
      previous=phase
      phaseStart=now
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
    let scene,eye,reflections=0
    Scene.prototype.onAfterRender=function(renderer,s,camera){
      after.call(this,renderer,s,camera)
      if(renderer.getRenderTarget()&&camera.isPerspectiveCamera&&camera.layers.mask===2)reflections++
      if(!renderer.getRenderTarget()&&camera.isPerspectiveCamera){scene=this;eye=camera}
    }
    client.playbackTime(state.tick,0)
    client.sync(state,[],moraleZones(state.entities,state.settings.moraleMode))
    const next=()=>new Promise(resolve=>canvas.addEventListener('earth-render',resolve,{once:true}))
    window.surfTick=async offset=>{
      client.playbackTime(state.tick+offset,0)
      await next()
      await next()
    }
    const resources=()=>scene.children.flatMap(n=>n.name==='resource-cell'?n.children:[n])
    window.checkResource=async()=>{
      const rock=resources().find(n=>n.userData.type==='gold')
      const id=rock.userData.id
      // Allow the stationary cache to fill after selection. A selection
      // ring must reach the colour pass even at the overview distance.
      const ring=rock.children.at(-1),hook=ring.onBeforeRender
      let drawn=false
      ring.onBeforeRender=function(renderer,...args){
        hook.call(this,renderer,...args)
        if(!renderer.getRenderTarget())drawn=true
      }
      client.center.copy(rock.position)
      const sync=(snapshot,ids)=>client.sync(snapshot,ids,moraleZones(snapshot.entities,snapshot.settings.moraleMode))
      sync(state,[id])
      for(let i=0;i<5;i++)await next()
      drawn=false
      await next()
      ring.onBeforeRender=hook
      if(!drawn)throw Error('Stationary overview lost the selected resource ring')
      canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:1000*Math.log(28/client.listener().distance)}))
      await next()
      // Camera pitch continues to settle for several frames after zoom.
      const pick=()=>{
        const aim=rock.position.clone()
        aim.y+=.8
        aim.project(eye)
        return client.pick((1+aim.x)*innerWidth/2,(1-aim.y)*innerHeight/2).id
      }
      const selected=rock.children.at(-1).visible&&pick()===id
      sync({...state,entities:state.entities.filter(e=>e.id!==id)},[])
      await next()
      const gone=!rock.parent&&pick()!==id
      sync(state,[])
      await next()
      return {selected,gone,restored:pick()===id}
    }
    window.measure=async(x,z,distance,travel)=>{
      client.center.set(x,0,z)
      canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:1000*Math.log(distance/client.listener().distance)}))
      await next()
      await new Promise(resolve=>setTimeout(resolve,1500))
      const roots=resources().filter(n=>n.userData.type==='tree')
      const deposits=resources().filter(n=>['gold','iron','stone'].includes(n.userData.type))
      const minerals=new Set()
      let mineralDraws=0
      // Instrument just one frame before timing. Count actual colour-pass
      // submissions, excluding shadows, reflections and selection rings.
      const ids=new Set(),restore=[],positions=new Map()
      const expected=new Set(),submitted=new Set()
      const frustum=new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse))
      function submit(id,part){
        const key=id+':'+part
        if(submitted.has(key))throw Error('Duplicate resource part '+key)
        submitted.add(key)
        if(part==='outcrop')minerals.add(id)
        else ids.add(id)
      }
      const key=m=>[12,13,14].map(i=>Math.fround(m.elements[i])).join(',')
      let triangles=0,draws=0,instances=0
      function watch(mesh,root){
        if(!mesh.isMesh)return
        const hook=mesh.onBeforeRender
        mesh.onBeforeRender=function(renderer,s,camera,geometry,...args){
          hook.call(this,renderer,s,camera,geometry,...args)
          if(renderer.getRenderTarget()||!camera.isPerspectiveCamera)return
          const rock=mesh.name==='mineral-outcrop'||mesh.name==='outcrop'
          if(root)submit(root.userData.id,mesh.name)
          else{
            const m=mesh.matrixWorld.clone()
            for(let i=0;i<mesh.count;i++){
              mesh.getMatrixAt(i,m)
              submit(positions.get(key(m)),rock?'outcrop':mesh.name.slice('forest-'.length))
            }
            if(!rock)instances+=mesh.count
          }
          if(rock){mineralDraws++;return}
          triangles+=(geometry.index??geometry.attributes.position).count/3*(root?1:mesh.count)
          draws++
        }
        restore.push(()=>{mesh.onBeforeRender=hook})
      }
      // Verify the broad phase against the individual visible meshes before
      // measuring, while cells are still culled for this specific pass.
      let retained=0,totalCells=0,visibleCells=0,missed
      const previousAfter=scene.onAfterRender
      scene.onAfterRender=function(renderer,s,camera){
        previousAfter.call(this,renderer,s,camera)
        if(!camera.isPerspectiveCamera)return
        const main=!renderer.getRenderTarget()
        const view=new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
        const shadow=main?scene.children.find(n=>n.isDirectionalLight).shadow.getFrustum():null
        for(const cell of scene.children)if(cell.name==='resource-cell'){
          if(main){
            totalCells++
            if(cell.visible){
              visibleCells++
              retained+=cell.children.length
            }
          }
          if(!cell.visible)for(const root of cell.children)root.traverseVisible(part=>{
            if(!part.isMesh)return
            // A hidden cell can be represented by the main instanced pass.
            // Every visible part must still have its own submitted instance.
            if(main&&submitted.has(root.userData.id+':'+part.name))return
            if(view.intersectsObject(part)||part.castShadow&&shadow?.intersectsObject(part)){
              missed=root.userData.id
            }
          })
        }
      }
      restore.push(()=>{scene.onAfterRender=previousAfter})
      for(const root of [...roots,...deposits]){
        positions.set(key(root.matrixWorld),root.userData.id)
        for(const child of root.children.slice(0,-1))child.traverseVisible(mesh=>{
          if(mesh.isMesh&&root.visible&&frustum.intersectsObject(mesh))expected.add(root.userData.id+':'+mesh.name)
          watch(mesh,root)
        })
      }
      for(const mesh of scene.children)if(mesh.isInstancedMesh&&(mesh.name.startsWith('forest-')||mesh.name==='mineral-outcrop'))watch(mesh)
      await next()
      for(const reset of restore)reset()
      if(missed!==undefined)throw Error('Culled visible resource or shadow '+missed)
      if(ids.has(undefined)||minerals.has(undefined))throw Error('Resource instance without a matching entity')
      if(submitted.size!==expected.size||[...expected].some(k=>!submitted.has(k)))throw Error('Resource parts changed after batching')
      reflections=0
      active=profile
      let frames=0
      let last,minX=x,maxX=x
      const frame=()=>{
        const now=performance.now()
        if(last!==undefined)intervals.push(now-last)
        last=now
        frames++
        if(travel){
          minX=Math.min(minX,client.center.x)
          maxX=Math.max(maxX,client.center.x)
          client.center.x=x+travel*Math.sin((now-start)*Math.PI/1500)
        }
      }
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
      const stats={reflections,frames,intervalMs:summary(intervals),slow:intervals.filter(t=>t>25).length}
      if(travel)stats.travel=Number((maxX-minX).toFixed(1))
      intervals.length=0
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
        stats.phaseMs={}
        for(const [key,values] of Object.entries(phases)){
          stats.phaseMs[key]=summary(values)
          values.length=0
        }
        queries.length=timings.length=0
      }
      if(totalCells)Object.assign(stats,{totalCells,visibleCells,retained})
      return {...stats,minerals:minerals.size,mineralDraws,loaded:roots.length,drawn:ids.size,draws,instances,triangles,fps:Number(fps.toFixed(1))}
    }
  },{state,profile})
  assert.deepEqual(await page.locator("#world").boundingBox(),{x:0,y:0,width:1920,height:1080})
  const grove=state.entities.filter(e=>e.type==='tree').slice(0,12)
  const center=axis=>grove.reduce((sum,e)=>sum+e[axis],0)/grove.length
  const xy=seed===42&&mapSize===5?[-156,0]:[center('x'),center('z')]
  const views=soil?[['detail',-150,156,12],['field',-150,156,96],['overview',0,0,width]]:
    [['grove',...xy,24],['overview',0,0,width]]
  if(process.env.FOREST_PAN)views.push(['pan',0,0,width*.7])
  if(process.env.FOREST_SAND)views.splice(1,0,['sand-detail',width*.42,0,12],['sand-field',width*.42,0,84])
  if(water){
    let shore=0
    while(shore<width/2&&terrainHeight(game.settings,shore,0)<0)shore++
    assert.ok(shore>0&&shore<width/2)
    views.splice(1,views.length-1,['coast',shore,0,24],['edge',width/2,0,24],['crossing',shore+30,0,24])
    if(process.env.FOREST_SURF)views.splice(2,0,['surf',shore,0,12])
  }
  for(const [name,x,z,distance] of views){
    const travel=name==='pan'?distance*.3:name==='crossing'?100:0
    const sample=await page.evaluate(args=>window.measure(...args),[x,z,distance,travel])
    if(memory){
      await memory.send('HeapProfiler.collectGarbage')
      const heap=await memory.send('Runtime.getHeapUsage')
      sample.heapMiB=+(heap.usedSize/1048576).toFixed(2)
      sample.buffersMiB=+(heap.backingStorageSize/1048576).toFixed(2)
    }
    console.log(JSON.stringify({browser:browser.version(),name,seed,width,trees,cpuRate,...sample}))
    assert.equal(sample.loaded,trees)
    assert.ok(sample.fps>0)
    if(water){
      if(process.env.LITE)assert.equal(sample.reflections,0)
      else if(baseline||name==='surf'||name==='edge'||name==='coast')assert.equal(sample.reflections,sample.frames)
      else if(name==='grove')assert.equal(sample.reflections,0)
      else assert.ok(sample.reflections>0&&sample.reflections<sample.frames)
    }
    if(travel){
      assert.ok(sample.travel>travel*1.95)
      continue
    }
    if(name==='grove'||name==='overview')assert.ok(sample.drawn>=(name==='grove'?10:200))
    if(name==='overview'){
      assert.ok(sample.instances>=sample.drawn)
      assert.ok(sample.draws<=40)
      assert.ok(sample.minerals>60&&sample.mineralDraws<=24)
    }
    if(name==='surf'&&process.env.FOREST_TIDE){
      const shot=async tick=>{
        await page.evaluate(t=>window.surfTick(t),tick)
        return page.screenshot({path:dir+'/surf-'+tick+'.png'})
      }
      const initial=await shot(0)
      assert.ok(!initial.equals(await shot(10)),'surf must animate')
      assert.ok(initial.equals(await shot(0)),'returning to the same tick must restore the view')
    }
    if(soil){
      const png=await page.screenshot({path:dir+'/'+name+'.png'})
      if(name!=='field')await checkSoil(page,png,name)
    }
    else await page.screenshot({path:dir+'/large-'+name+'.jpg',quality:94})
  }
  if(process.env.FOREST_CHECK){
    const status=await page.evaluate(()=>window.checkResource())
    assert.deepEqual(status,{selected:true,gone:true,restored:true})
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
