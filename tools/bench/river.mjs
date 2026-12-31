import {execFileSync} from 'node:child_process'
import {costs,visibility} from './river-profile.js'
import {launch} from './launch.js'
import {mkdir,rm,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {createGame} from '../../src/sim.js'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const out=process.env.RIVER_OUT||'build/river'
await mkdir(out,{recursive:true})
const log=out+'/frames.jsonl'
await rm(log,{force:true})
const rows=[]
function record(row){
  rows.push(JSON.stringify(row))
  console.log(rows.at(-1))
}
const mode=process.argv[2]||'gpu'
assert.ok(['gl','gpu'].includes(mode))
const people=process.env.RIVER_PEOPLE==='1'
const gpu=mode==='gpu'
const height=Number(process.env.RIVER_HEIGHT??900)
assert.ok([720,900].includes(height),'RIVER_HEIGHT must be 720 or 900')
const width=height*16/9
const profile=!gpu&&!!process.env.RIVER_PROFILE
const simulateLoss=process.env.RIVER_TEST_LOSS==='1'

const failure=out+'/failure.json'
await rm(failure,{force:true})
let browser,stage='launch',camera=null,device=null
try{
  browser=await launch(simulateLoss?'software':'hardware',{timers:profile,softwareVulkan:gpu&&simulateLoss})
  stage='setup'
  const page=await browser.newPage({viewport:{width,height}})
  const errors=[]
  page.on('pageerror',err=>{errors.push(err.message);console.error(err.message.slice(0,800))})
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());console.error(m.text().slice(0,650))})
  const html=`<!doctype html><style>body{margin:0}</style>
    <script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>
    <canvas width="${width}" height="${height}"></canvas>`
  await page.route('**/river-test.html',route=>route.fulfill({contentType:'text/html',body:html}))
  for(const name of ['river-scene.js','output/wasm/earth_bench.js','output/wasm/earth_bench_bg.wasm']){
    await page.route('**/'+name,route=>route.fulfill({path:fileURLToPath(new URL(name,import.meta.url))}))
  }
  await page.goto(origin+'/river-test.html')
  const game=createGame(2,{profile:'EE'})
  if(simulateLoss&&gpu)await page.evaluate(()=>{
    // Only the isolated software probe intercepts the benchmark device.
    const request=GPUAdapter.prototype.requestDevice
    GPUAdapter.prototype.requestDevice=async function(...args){
      if(!this.info.isFallbackAdapter)throw Error('Expected software WebGPU')
      const device=await request.apply(this,args)
      window.loseSoftwareDevice=()=>device.destroy()
      return device
    }
  })
  const result=await page.evaluate(async({game,gpu,people})=>{
    const {default:init,River}=await import('/output/wasm/earth_bench.js')
    await init()
    const canvas=document.querySelector('canvas')
    canvas.addEventListener('webglcontextlost',()=>{window.contextLost=true})
    const renderer=await River.create(canvas,gpu)
    const {build}=await import('/river-scene.js')
    const adapter=gpu?(await navigator.gpu.requestAdapter()).info:undefined
    const gl=gpu?null:canvas.getContext('webgl2')
    const debug=gl?.getExtension('WEBGL_debug_renderer_info')
    if(!gpu&&!debug)throw Error('WebGL2 renderer unavailable or context lost')
    const device=gpu?[adapter.vendor,adapter.architecture,adapter.isFallbackAdapter]:
      gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)
    const data=await build(renderer,game,people)
    window.checkRiver=()=>{
      if(window.contextLost||gl?.isContextLost())throw Error('WebGL2 context lost')
      if(renderer.device_lost())throw Error('WebGPU device lost')
    }
    window.draw=(...args)=>{
      if(window.contextLost)throw Error('WebGL2 context lost')
      data.draw(...args)
    }
    return {backend:renderer.adapter(),device,...data.stats}
  },{game,gpu,people})
  device=result.device
  record({version:browser.version(),width,height,intervals:process.env.QUICK?5:90,...result})
  assert.match(result.backend,gpu?/^BrowserWebGpu/:/^Gl/)
  if(gpu)assert.equal(result.device[2],simulateLoss)
  if(simulateLoss&&gpu){
    stage='loss-test'
    await page.evaluate(()=>window.loseSoftwareDevice())
    await page.waitForFunction(()=>{
      try{window.checkRiver()}catch(error){return error.message==='WebGPU device lost'}
      return false
    },null,{timeout:5000})
    await page.evaluate(()=>window.checkRiver())
    throw Error('Loss was not detected')
  }
  if(simulateLoss){
    assert.match(String(device),/swiftshader/i)
    stage='loss-test'
    await page.evaluate(async()=>{
      const canvas=document.querySelector('canvas'),gl=canvas.getContext('webgl2')
      const lost=new Promise(resolve=>canvas.addEventListener('webglcontextlost',resolve,{once:true}))
      gl.getExtension('WEBGL_lose_context').loseContext()
      await Promise.race([lost,new Promise((_,reject)=>setTimeout(()=>reject(Error('No loss event')),5000))])
      window.checkRiver()
    })
    throw Error('Loss was not detected')
  }
  assert.doesNotMatch(String(result.device),/swiftshader|llvmpipe|software/i)
  assert.deepEqual(result.layers,[9,10,11,12,13,14,15,16])
  assert.ok(result.animated>0 && result.instances>20000 && result.triangles>500000)
  assert.equal(result.actors,people?12:0)
  const {villager,skiff}=result.metres
  assert.ok(villager[1]>1.5 && villager[1]<2.1 && skiff[0]>4 && skiff[0]<4.5)
  // Keep the intended pose on screen for several refreshes so a delayed
  // presentation cannot substitute the last timed frame. Outside timings.
  async function capture(x,z,distance,t,ids=false,options){
    await page.evaluate(async({x,z,distance,t,ids,options})=>{
      for(let i=0;i<6;i++){
        await new Promise(requestAnimationFrame)
        window.draw(x,z,distance,t,ids,options)
      }
      await new Promise(requestAnimationFrame)
      window.checkRiver()
    },{x,z,distance,t,ids,options})
    if(ids)return page.screenshot({type:'png'})
    const image=await page.screenshot({type:'jpeg',quality:76})
    assert.ok(image.length>30000,'Blank or incomplete frame')
    return image
  }
  if(people){
    // Freeze camera, water, wildlife, light and wind. Only poses advance.
    const portrait=time=>capture(-9,10,5.8,4,false,{actorTime:time,yaw:Math.PI,height:.84})
    const first=await portrait(4),later=await portrait(6)
    assert.ok(!first.equals(later),'Frozen river figures')
    assert.ok(first.equals(await portrait(4)),'Figure pose failed to rewind')
    await writeFile(out+'/people-4.jpg',first)
    await writeFile(out+'/people-6.jpg',later)
  }
  const images=new Set()
  for(const [name,x,z,distance] of [['town',-10,16,38],['bank-wide',-11,4,38],
    ['bank-mid',-11,4,38*Math.exp(-.68)],['shore',-11,4,38*Math.exp(-1.25)]]){
    camera=name
    stage='timing'
    const times=await page.evaluate(async({x,z,distance,n})=>{
      const next=()=>new Promise(requestAnimationFrame)
      const times=[]
      for(let i=-12;i<=n;i++){
        await next()
        if(i>=0)times.push(performance.now())
        window.draw(x,z,distance,4+i/60)
      }
      const elapsed=times.slice(1).map((t,i)=>t-times[i]).sort((a,b)=>a-b)
      const fps=n*1000/(times[n]-times[0])
      return {fps:+fps.toFixed(1),p95:+elapsed[Math.ceil(n*.95)-1].toFixed(2)}
    },{x,z,distance,n:process.env.QUICK?5:90})
    stage='capture'
    const path=out+'/'+name+'.jpg'
    const image=await capture(x,z,distance,4)
    await writeFile(path,image)
    images.add(image.toString('base64'))
    stage='profile'
    const passes=profile?await page.evaluate(costs,{x,z,distance}):undefined
    if(passes){
      const input=await capture(x,z,distance,4,true)
      await writeFile(out+'/'+name+'-ids.png',input)
      const rgb=execFileSync('magick',['png:-','-depth','8','rgb:-'],{input,maxBuffer:width*height*4})
      assert.equal(rgb.length,width*height*3)
      passes.main=visibility(rgb,result.instances,passes.opaque.submitted+passes.water.submitted)
    }
    record({name,distance,...times,passes})
    assert.deepEqual(errors,[])
  }
  assert.equal(images.size,4,'Camera did not change')
  stage='animation'
  const later=await capture(-11,4,38*Math.exp(-1.25),6)
  assert.ok(!images.has(later.toString('base64')),'Frozen scene')
  assert.deepEqual(errors,[])
  await page.evaluate(()=>window.checkRiver())
  stage='complete'
  await writeFile(log,rows.join('\n')+'\n')
}catch(error){
  // Keep the report free of URLs, paths, command arguments and raw logs.
  const reason=/context lost|device lost/i.test(error.message)?'device-loss':'failed'
  await writeFile(failure,JSON.stringify({mode,profile,width,height,stage,camera,device,
    version:browser?.version(),reason,completed:Math.max(0,rows.length-1)})+'\n')
  throw error
}finally{await browser?.close()}
