import {graphicsProbe} from './graphics-probe.mjs'
import {checkGpu} from './profile-gpu.js'
import {createHash} from 'node:crypto'
import {browserMemory} from './browser-memory.mjs'
import {chromium,firefox} from 'playwright'
import {mkdir,readFile,rm,writeFile} from 'node:fs/promises'
const engine=process.env.PROFILE_BROWSER??'chromium'
if(!['chromium','firefox'].includes(engine))throw Error('PROFILE_BROWSER must be chromium or firefox')
const expectedGpu=process.env.PROFILE_GPU
if(expectedGpu&&!['amd','nvidia'].includes(expectedGpu))throw Error('PROFILE_GPU must be amd or nvidia')
const samples=Number(process.env.PROFILE_FRAMES??180)
if(!Number.isSafeInteger(samples)||samples<20||samples>3600)throw Error('PROFILE_FRAMES must be 20–3600')
const limit=Number(process.env.PROFILE_TIMEOUT_MS??60000)
if(!Number.isSafeInteger(limit)||limit<100||limit>600000)throw Error('PROFILE_TIMEOUT_MS must be 100–600000')
const headless=!process.env.PROFILE_HEADED
const args=engine==='firefox'||process.env.DEFAULT_GRAPHICS?[]:[
  ...(process.env.NO_COMPOSITOR?['--disable-gpu-compositing']:[]),
  '--enable-unsafe-webgpu','--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface'
]
const label=process.env.PROFILE_LABEL
if(label&&!/^[a-zA-Z0-9_-]+$/.test(label))throw Error('Invalid PROFILE_LABEL')
const folder=label?'build/bench/'+label:
  headless&&engine==='chromium'?'build/profile':'build/profile-'+engine+(headless?'':'-headed')
await mkdir(folder,{recursive:true})
const variables=['VK_DRIVER_FILES','DRI_PRIME','MOZ_DRM_DEVICE','__EGL_VENDOR_LIBRARY_FILENAMES',
  'MOZ_ENABLE_WAYLAND','__GLX_VENDOR_LIBRARY_NAME']
const environment=Object.fromEntries(variables.filter(key=>process.env[key]).map(key=>[key,process.env[key]]))
const report={engine,headless,expectedGpu,args,samples,limit,lite:Boolean(process.env.LITE),environment,results:[]}
let browser,phase,stage='startup'
try{
  for(const file of ['report.json','failure.json','normal.png','detail.png','overview.png'])
    await rm(folder+'/'+file,{force:true})
  browser=await (engine==='firefox'?firefox:chromium).launch({
    headless,
    executablePath:engine==='firefox'?process.env.FIREFOX_PATH:process.env.CHROMIUM_PATH,
    args
  })
  report.version=browser.version()
  // Querying Chromium before opening the first tab changes GPU startup
  // timing. Keep the control run untouched unless explicitly requested.
  await rm(folder+'/gpu.json',{force:true})
  if(engine==='chromium'&&process.env.PROFILE_GPU_INFO==='1'){
    const cdp=await browser.newBrowserCDPSession()
    const {gpu}=await cdp.send('SystemInfo.getInfo')
    await cdp.detach()
    const devices=gpu.devices.map(({deviceId,driverVendor,driverVersion})=>({deviceId,driverVendor,driverVersion}))
    await writeFile(folder+'/gpu.json',JSON.stringify({devices,icd:process.env.VK_DRIVER_FILES},null,2))
  }
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  if(engine==='chromium')report.webglEvents=(await graphicsProbe(browser,page,args)).report.events
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.location().url+' '+m.text())})
  const url=process.env.EARTH_URL||'http://127.0.0.1:8080'
  page.on('console',m=>{if(m.type()==='warning')console.warn(m.text().slice(0,200))})
  let wasm
  page.on('response',response=>{
    if(new URL(response.url()).pathname==='/earth_sim.wasm')wasm=response
  })
  await page.goto(url+'/?room=profile-'+Date.now()+(process.env.LITE?'&lite':''))
  async function ready(){
    await page.getByText('Spieler 1 · 1/2 online').or(page.locator('#lost:visible')).first().waitFor()
    if(await page.isVisible('#lost'))throw Error([await page.locator('#lost p').textContent(),...errors].join(' '))
    return page.evaluate(()=>{
      const gl=document.querySelector('#world').getContext('webgl2')
      const ext=gl.getExtension('WEBGL_debug_renderer_info')
      if(gl.isContextLost())throw Error('WebGL context lost')
      const adapter=gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)
      return {adapter,width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,ready:performance.now()}
    })
  }
  const info=await ready()
  Object.assign(report,info)
  const software=/swiftshader|llvmpipe|lavapipe|software rasterizer/i.test(info.adapter)
  const {results}=report
  console.log('Adapter',info.adapter)
  report.software=software
  if(software&&!process.env.ALLOW_SOFTWARE){
    throw Error('Software rendering detected. Set ALLOW_SOFTWARE=1 for a separate CPU benchmark.')
  }
  async function measure(name,wheel){
    const start=performance.now()
    let load=info.ready
    // A fixed number of frames takes longer on slower GPUs. Reset yaw
    // and distance before each view, then send identical CSS pixel deltas.
    if(name!=='normal'){
      phase='reload'
      wasm=null
      await page.reload()
      const current=await ready()
      load=current.ready
      for(const field of ['adapter','width','height']){
        if(current[field]!==info[field])throw Error(field+' changed during '+name)
      }
    }
    phase='module'
    if(!wasm?.ok())throw Error('Simulation module missing at '+name)
    const hash=createHash('sha256').update(await wasm.body()).digest('hex')
    report.wasmSha256??=hash
    if(report.wasmSha256!==hash)throw Error('Simulation module changed at '+name)
    phase='camera'
    await page.mouse.move(960,540)
    if(wheel)await page.locator('#world').dispatchEvent('wheel',{deltaY:wheel,deltaMode:0})
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
    phase='screenshot'
    await page.screenshot({path:folder+'/'+name+'.png'})
    phase='rotation'
    await page.keyboard.down('e')
    const times=await page.evaluate(async count=>{
      const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
      const times=[]
      let t=await frame()
      for(let i=0;i<count;i++){const now=await frame();times.push(now-t);t=now}
      return times
    },samples)
    await page.keyboard.up('e')
    if(await page.isVisible('#lost')||await page.evaluate(()=>document.querySelector('#world').getContext('webgl2').isContextLost()))
      throw Error('WebGL context lost during '+name)
    phase='memory'
    const memory=await browserMemory()
    if(engine==='firefox'&&expectedGpu){
      report.vendors??={}
      for(const path of memory?.devices??[]){
        const node=path.match(/^\/dev\/dri\/(renderD\d+)$/)?.[1]
        if(node)report.vendors[path]=(await readFile('/sys/class/drm/'+node+'/device/vendor','utf8')).trim()
      }
    }
    checkGpu(report,memory,report.vendors)
    const sorted=times.toSorted((a,b)=>a-b)
    results.push({name,wheel,load,elapsed:Math.round(performance.now()-start),memory,p50:sorted[Math.ceil(samples*.5)-1],p95:sorted[Math.ceil(samples*.95)-1],fps:samples*1000/times.reduce((a,b)=>a+b)})
  }
  for(const [name,wheel] of [['normal',0],['detail',-1150],['overview',700]]){
    stage=name
    let timer
    try{
      await Promise.race([
        measure(name,wheel),
        new Promise((_,reject)=>{
          timer=setTimeout(()=>reject(Error(engine+' '+name+' exceeded '+limit+' ms on '+info.adapter)),limit)
        })
      ])
    }finally{clearTimeout(timer)}
  }
  phase=undefined
  stage='validation'
  if(report.webglEvents?.length)throw Error('WebGL events during benchmark '+report.webglEvents.join(', '))
  if(errors.length)throw Error(errors.join('\n'))
  stage='shutdown'
  await browser.close()
  browser=null
  console.log(report)
  await writeFile(folder+'/report.json',JSON.stringify(report,null,2))
}catch(error){
  await writeFile(folder+'/failure.json',JSON.stringify({...report,stage,phase,completed:report.results.length,error:error.message},null,2))
  throw error
}finally{await browser?.close()}
