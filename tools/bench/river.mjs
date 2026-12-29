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
const gpu=mode==='gpu'
const height=Number(process.env.RIVER_HEIGHT??900)
assert.ok([720,900].includes(height),'RIVER_HEIGHT must be 720 or 900')
const width=height*16/9
const profile=!gpu&&!!process.env.RIVER_PROFILE
const browser=await launch('hardware',{timers:profile})
try{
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
  const result=await page.evaluate(async({game,gpu})=>{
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
    const data=await build(renderer,game)
    window.draw=data.draw
    return {backend:renderer.adapter(),device,...data.stats}
  },{game,gpu})
  record({version:browser.version(),width,height,intervals:process.env.QUICK?5:90,...result})
  assert.match(result.backend,gpu?/^BrowserWebGpu/:/^Gl/)
  if(gpu)assert.equal(result.device[2],false)
  assert.doesNotMatch(String(result.device),/swiftshader|llvmpipe|software/i)
  assert.deepEqual(result.layers,[9,10,11,12,13,14,15])
  assert.ok(result.animated>0 && result.instances>20000 && result.triangles>500000)
  const {villager,skiff}=result.metres
  assert.ok(villager[1]>1.5 && villager[1]<2.1 && skiff[0]>4 && skiff[0]<4.5)
  // Keep the intended pose on screen for several refreshes so a delayed
  // presentation cannot substitute the last timed frame. Outside timings.
  async function capture(x,z,distance,t,ids=false){
    await page.evaluate(async({x,z,distance,t,ids})=>{
      for(let i=0;i<6;i++){
        await new Promise(requestAnimationFrame)
        window.draw(x,z,distance,t,ids)
      }
      await new Promise(requestAnimationFrame)
      if(window.contextLost)throw Error('WebGL2 context lost during river benchmark')
    },{x,z,distance,t,ids})
    if(ids)return page.screenshot({type:'png'})
    const image=await page.screenshot({type:'jpeg',quality:76})
    assert.ok(image.length>30000,'Blank or incomplete frame')
    return image
  }
  const images=new Set()
  for(const [name,x,z,distance] of [['town',-10,16,38],['bank-wide',-11,4,38],
    ['bank-mid',-11,4,38*Math.exp(-.68)],['shore',-11,4,38*Math.exp(-1.25)]]){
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
    const path=out+'/'+name+'.jpg'
    const image=await capture(x,z,distance,4)
    await writeFile(path,image)
    images.add(image.toString('base64'))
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
  const later=await capture(-11,4,38*Math.exp(-1.25),6)
  assert.ok(!images.has(later.toString('base64')),'Frozen scene')
  assert.deepEqual(errors,[])
  await writeFile(log,rows.join('\n')+'\n')
}finally{await browser.close()}
