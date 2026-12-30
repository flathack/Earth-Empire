import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {createGame} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const dir='build/mount-ground',baseline=process.env.MOUNT_BASE
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:process.env.GPU==='1'?['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  if(baseline)for(const file of ['mounts.js','mount-shapes.js','horse.js','chariot.js']){
    const body=execFileSync('git',['show',baseline+':web/'+file])
    await page.route('**/'+file,r=>r.fulfill({contentType:'text/javascript',body}))
  }
  const html=await (await page.request.get(origin)).text()
  await page.route(origin+'/__slope',r=>r.fulfill({contentType:'text/html',body:
    '<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,">'+html.match(/<script type="importmap">.*?<\/script>/s)[0]+
    '<body style="margin:0;overflow:hidden"><canvas id="world"></canvas><canvas id="map" width="172" height="172" hidden></canvas>'}))
  await page.goto(origin+'/__slope')
  const game=createGame(2,{profile:'EE',mapType:'generated',terrainKind:3,mapSize:0,seed:42,startEpoch:4})
  const soldier=game.entities.find(e=>e.type==='soldier'&&e.owner===0)
  for(const [i,unit] of ['elephant-archer','chariot-archer','cavalry-archer'].entries()){
    const e=i===0?soldier:structuredClone(soldier)
    if(i){e.id=game.nextId++;game.entities.push(e)}
    Object.assign(e,{unit,x:-13.6+i*2.6,z:-17,facing:2.55,order:null})
  }
  const state=playerView(game,0,updateVision(game)[0])
  console.log(browser.version(),baseline||'current',await page.evaluate(async state=>{
    const {Scene,Vector3,Raycaster}=await import('three')
    const {view}=await import('/view.js')
    const canvas=document.querySelector('#world')
    const client=await view(canvas,document.querySelector('#map'))
    let scene
    const original=Scene.prototype.onAfterRender
    Scene.prototype.onAfterRender=function(renderer,s,camera){
      original.call(this,renderer,s,camera)
      if(!renderer.getRenderTarget()&&camera.isPerspectiveCamera)scene=this
    }
    client.sync(state,[],[])
    await (await import('/mount-finishes.js')).finishesReady()
    client.center.set(-11,0,-17)
    client.playbackTime(state.tick,0)
    canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:Math.log(13/38)*1000}))
    const gl=canvas.getContext('webgl2')
    const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
    function contacts(walking){
      const land=scene.children.find(o=>o.geometry?.attributes.terrainZone)
      const gaps=[]
      function check(point){
        ray.ray.origin.set(point.x,50,point.z)
        const hit=ray.intersectObject(land,false)[0]
        gaps.push(Math.abs(point.y-hit.point.y))
      }
      for(const node of scene.children){
        const mount=node.userData.mount
        if(!mount)continue
        for(const leg of mount.userData.legs)if(!walking||Math.abs(leg.shin.rotation.x)<1e-8)
          check(leg.foot.localToWorld(new Vector3(0,-leg.ankle,.03)))
        for(const wheel of mount.userData.wheels)
          check(mount.localToWorld(new Vector3(wheel.position.x,0,wheel.position.z)))
      }
      return {contacts:gaps.length,maxGap:Math.max(...gaps)}
    }
    window.measureFeet=async()=>{
      const frames=[]
      for(let i=0;i<61;i++)frames.push(await new Promise(requestAnimationFrame))
      return {...contacts(false),fps:Math.round(60000/(frames.at(-1)-frames[0]))}
    }
    window.walk=async()=>{
      let maxGap=0,total=0
      for(let i=1;i<=12;i++){
        const next=structuredClone(state)
        next.tick+=i
        for(const e of next.entities)if(e.unit?.endsWith('-archer')){
          e.x+=Math.sin(e.facing)*i*.12
          e.z+=Math.cos(e.facing)*i*.12
        }
        client.playbackTime(next.tick,0)
        client.sync(next,[],[])
        await new Promise(requestAnimationFrame)
        const result=contacts(true)
        maxGap=Math.max(result.maxGap,maxGap)
        total+=result.contacts
      }
      return {total,maxGap}

    }
    return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
  },state))
  await page.mouse.move(960,540)
  for(const [name,distance] of [['near',13],['strategy',38]]){
    if(distance!==13)await page.locator('#world').dispatchEvent('wheel',{deltaY:Math.log(distance/13)*1000})
    const result=await page.evaluate(()=>window.measureFeet())
    console.log(name,result)
    await page.screenshot({path:dir+'/'+(baseline?'before':'after')+'-'+name+'.png'})
    assert.equal(result.contacts,14)
    if(!baseline)assert.ok(result.maxGap<.01)
  }
  const result=await page.evaluate(()=>window.walk())
  console.log('walking',result)
  assert.ok(result.total>=72&&result.total<12*14)
  if(!baseline)assert.ok(result.maxGap<.01)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
