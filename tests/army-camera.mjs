import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
import {step} from '../src/sim.js'
import {updateVision,playerView} from '../src/visibility.js'
import {browserMemory} from '../tools/browser-memory.mjs'
import {fixture} from './helpers/army.js'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const out=process.env.ARMY_OUT||'build/army-camera'
mkdirSync(out,{recursive:true})
const runs=Number(process.env.ARMY_RUNS||3)
assert.ok(Number.isInteger(runs)&&runs>0)
const resolutions=[[1280,800],[1920,1080]].filter(([w,h])=>
  !process.env.ARMY_RESOLUTION||process.env.ARMY_RESOLUTION===w+'x'+h)
const profiles=['EE','AoC'].filter(id=>!process.env.ARMY_PROFILE||process.env.ARMY_PROFILE===id)
assert.ok(resolutions.length&&profiles.length,'Unknown camera resolution or profile')
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface',
    '--disable-gpu-compositing','--enable-webgl-developer-extensions']})

// The game renderer, assets and WASM come from the running container. Inject
// only a minimal DOM in Playwright. No debug endpoint or spectator privilege.
async function run(profile,width,height){
  const {game,lobby,fog}=fixture(profile)
  game.teams=lobby
  step(game)
  const state=playerView(game,7,updateVision(game,fog)[7])
  assert.equal(state.entities.filter(e=>e.type==='soldier').length,2048)
  const page=await browser.newPage({viewport:{width,height}})
  if(process.env.ARMY_TRACE_ZOOM==='1'){
    const {traceZoom}=await import('./helpers/zoom-trace.mjs')
    await traceZoom(page)
  }
  const errors=[]
  if(process.env.ARMY_TRACE_ZOOM==='1')page.on('requestfailed',r=>console.error(r.url(),r.failure()))
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.route('**/army.html',route=>route.fulfill({contentType:'text/html',body:`<!doctype html>
    <script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>
    <style>body{margin:0}#map{position:fixed;bottom:0;right:0}</style>
    <canvas id="world"></canvas><canvas id="map" width="172" height="172"></canvas>`}))
  if(process.env.ARMY_COMPARE_SIGHT==='1'){
    const {compareOcclusion}=await import('./helpers/occlusion-comparison.mjs')
    await compareOcclusion(page)
  }
  await page.goto(origin+'/army.html')
  const gpu=await page.evaluate(async({state,figures,hud})=>{
    const start=performance.now()
    const {view}=await import('/view.js')
    const {moraleZones}=await import('/morale.js')
    const canvas=document.querySelector('#world')
    const gl=canvas.getContext('webgl2',{antialias:true})
    if(!gl)throw Error('WebGL2 unavailable')
    const info=gl.getExtension('WEBGL_debug_renderer_info')
    const timer=gl.getExtension('EXT_disjoint_timer_query_webgl2')
    let phase,at,frame,frames,sceneGraph,eye
    const passes=['shadow','beforeGround','ground','afterGround']
    const queries=[]
    // WebGL elapsed queries cannot nest. Split only at transitions between
    // requested draw groups, keeping each interval in its enclosing pass.
    let drawing=null,health,ringGeometry
    function beginPass(group=null){
      drawing=group
      const query=gl.createQuery()
      gl.beginQuery(timer.TIME_ELAPSED_EXT,query)
      queries.push({frame,key:phase+'GPU',query,group})
    }
    function instrumentDraws(renderer){
      const draw=renderer.renderBufferDirect
      renderer.renderBufferDirect=function(camera,scene,geometry,material,object,group){
        if(frames&&passes.includes(phase)){
          let key=null
          if(hud&&object===health){
            key='barsGPU'
            frame.barDraws++
            frame.barInstances+=object.count
          }else if(hud&&geometry===ringGeometry&&object.parent?.userData.id!==undefined){
            key='selectionGPU'
            frame.selectionDraws++
          }else if(figures&&(object.isSkinnedMesh||object.isInstancedMesh&&geometry.attributes.skinIndex)){
            key=phase==='shadow'?'figureShadowGPU':'figureColorGPU'
            frame.figureDraws++
          }
          if(key!==drawing){
            gl.endQuery(timer.TIME_ELAPSED_EXT)
            beginPass(key)
          }
        }
        return draw.call(this,camera,scene,geometry,material,object,group)
      }
    }
    // Separate sequential shadow and colour passes without a blocking read.
    function measure(name,renderer){
      if(!sceneGraph&&renderer){
        if((figures||hud)&&timer)instrumentDraws(renderer)
        const shadows=renderer.shadowMap
        const render=shadows.render
        shadows.render=function(...args){
          if(!sceneGraph){
            sceneGraph=args[1]
            eye=args[2]
            const land=sceneGraph.children.find(n=>n.geometry?.attributes.terrainZone)
            land.onBeforeRender=()=>measure('ground')
            land.onAfterRender=()=>measure('afterGround')
          }
          measure('shadow')
          render.apply(this,args)
          measure('beforeGround')
        }
      }
      if(name==='camera')window.zoomTrace?.frame()
      if(!frames)return
      const now=performance.now()
      if(name==='camera'){
        frame={start:now}
        if(figures&&timer)Object.assign(frame,{figureDraws:0,figureColorGPU:0,figureShadowGPU:0})
        if(hud&&timer)Object.assign(frame,{barDraws:0,barInstances:0,selectionDraws:0,barsGPU:0,selectionGPU:0})
        frames.push(frame)
      }else{
        frame[phase]=now-at
        if(phase==='occlusion'&&window.pair)[frame.oldSight,frame.newSight]=window.pair
        if(timer&&passes.includes(phase))gl.endQuery(timer.TIME_ELAPSED_EXT)
      }
      phase=name;at=now
      if(timer&&passes.includes(phase))beginPass()
    }
    if(hud){
      let mark
      measure.hud=(name,mesh,geometry)=>{
        if(!frames)return
        const now=performance.now()
        if(name==='bars'){
          health=mesh
          ringGeometry=geometry
        }else if(name==='map')frame.barsCPU=now-mark
        else frame.minimapCPU=now-mark
        mark=now
      }
    }
    const scene=await view(canvas,document.querySelector('#map'),undefined,measure)
    const target=state.entities.filter(e=>e.type==='soldier'&&e.owner===7)
      .sort((a,b)=>Math.hypot(a.x,a.z+19)-Math.hypot(b.x,b.z+19))[0]
    scene.playbackTime(state.tick,0)
    scene.sync(state,[target.id],moraleZones(state.entities,state.settings.moraleMode))
    const next=()=>new Promise(requestAnimationFrame)
    let distance=38
    function move(x,z,d,tick){
      scene.center.set(x,0,z)
      if(distance!==d)canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:1000*Math.log(d/distance)}))
      distance=d
      scene.playbackTime(tick,0)
    }
    const {x,z}=target
    move(x,z,52,state.tick)
    await next()
    const firstFrameMs=performance.now()-start
    for(let i=1;i<60;i++)await next()
    const startup=window.zoomTrace?.read()
    window.track=async stage=>{
      const n=120
      window.zoomTrace?.read()
      frames=[]
      for(let i=0;i<=n;i++){
        const t=i/n,s=Math.sin(Math.PI*t)
        const tick=state.tick+i/6
        if(stage==='pan')move(x+20*Math.sin(2*Math.PI*t),z,52,tick)
        if(stage==='near')move(x,z,52-42*Math.min(1,2*t),tick)
        if(stage==='return')move(x+41*s,z+62*s,10,tick)
        await next()
        if(stage==='return'&&i===n/2&&sceneGraph.children.some(n=>n.userData.id===target.id))
          throw Error('Target never left the frustum')
      }
      const trace=window.zoomTrace?.read()
      const samples=frames
      frames=null
      if(samples.length!==n+1||scene.contextLost())throw Error('Missing frames or lost context')
      move(x,z,distance,state.tick)
      // Let the camera settle and drain asynchronous timers outside the sample.
      for(let i=0;i<30;i++)await next()
      if(timer){
        const nullTimer=gl.getParameter(timer.GPU_DISJOINT_EXT)
        for(const {frame,key,query,group} of queries){
          const ms=!nullTimer&&gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE)?
            gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6:NaN
          frame[key]=(frame[key]??0)+ms
          if(group)frame[group]+=ms
          gl.deleteQuery(query)
        }
        queries.length=0
      }
      for(const f of samples){
        // Preserve the combined scene time in historical reports.
        f.scene+=f.occlusion??0
        f.color=f.beforeGround+f.ground+f.afterGround
        f.colorGPU=f.beforeGroundGPU+f.groundGPU+f.afterGroundGPU
      }
      const node=sceneGraph.children.find(n=>n.userData.id===target.id)
      if(!node?.children.at(-1).visible||!node.getObjectByName('figure').castShadow)
        throw Error('Missing selected figure, ring or shadow')
      if(stage!=='pan'){
        const point=node.position.clone()
        point.y+=1.55
        point.project(eye)
        const hit=scene.pick((1+point.x)*innerWidth/2,(1-point.y)*innerHeight/2)
        if(hit.id!==target.id)throw Error('Missed figure on '+stage+': '+hit.id)
      }
      const selected=scene.rectangle(0,0,innerWidth,innerHeight,7)
      if(!selected.includes(target.id))throw Error('Lost selection on '+stage)
      const elapsed=samples.slice(1).map((f,i)=>f.start-samples[i].start)
      samples.pop()
      function stats(values){
        values.sort((a,b)=>a-b)
        return [.5,.95,.99].map(q=>+values[Math.ceil(q*values.length)-1].toFixed(3))
      }
      const result={fps:+(n*1000/elapsed.reduce((a,b)=>a+b)).toFixed(2),frame:stats(elapsed)}
      if(figures||hud){
        const groups=[]
        if(figures)groups.push('figureDraws','figureShadowGPU','figureColorGPU')
        if(hud)groups.push('barsCPU','minimapCPU','barDraws','barInstances','selectionDraws','barsGPU','selectionGPU')
        for(const key of groups){
          const values=samples.map(f=>f[key])
          result[key]=values.every(Number.isFinite)?stats(values):null
        }
        if(timer&&hud){
          if(!samples.every(f=>f.barDraws===1&&f.barInstances%2===0))throw Error('Missing health bar batch')
          if(!samples.some(f=>f.selectionDraws>0))throw Error('Missing selection ring')
        }
        if(timer&&figures&&!(result.figureDraws[0]>0))throw Error('Missing skinned draw calls')
      }
      for(const key of ['camera','animation','overlay','terrain','occlusion','scene','shadow','color','ground','shadowGPU','colorGPU','groundGPU']){
        const values=samples.map(f=>f[key]).filter(Number.isFinite)
        result[key]=values.length===n?stats(values):null
      }
      if(window.pair){
        // The extra passes perturb FPS. Report only paired CPU samples.
        return {oldSight:stats(samples.map(f=>f.oldSight)),newSight:stats(samples.map(f=>f.newSight)),
          compared:samples.length,selected:selected.length}
      }
      return {...result,selected:selected.length,trace,firstFrameMs,startup}
    }
    return {name:info&&gl.getParameter(info.UNMASKED_RENDERER_WEBGL),timer:!!timer}
  },{state,figures:process.env.ARMY_FIGURE_TIMERS==='1',hud:process.env.ARMY_HUD_TIMERS==='1'})
  for(let run=1;run<=runs;run++)for(const stage of ['pan','near','return']){
    const result=await page.evaluate(stage=>window.track(stage),stage)
    if(run===1){
      // A building on the way back can temporarily lift the camera.
      // Let that pitch decay before comparing frozen images.
      if(stage==='return')await page.waitForTimeout(3000)
      await page.screenshot({path:out+'/'+profile+'-'+width+'-'+stage+'.jpg',quality:90})
    }
    assert.deepEqual(errors,[])
    console.log(JSON.stringify({profile,width,height,run,stage,chromium:browser.version(),gpu,...result,memory:await browserMemory()}))
  }
  await page.close()
}

try{
  for(const [w,h] of resolutions)for(const profile of profiles)await run(profile,w,h)
}finally{await browser.close()}
