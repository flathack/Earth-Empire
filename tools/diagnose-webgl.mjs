// Startup diagnostic only. Use profile.mjs for camera timings without hooks.
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'

const mode=process.argv[2]??'desktop'
const probe=process.argv[3]??'late'
if(!['late','driver','renderer','both'].includes(probe))throw Error('Choose late, driver, renderer or both')
const modes={
  desktop:[],
  vulkan:['--enable-unsafe-webgpu','--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface'],
  software:['--use-angle=swiftshader','--enable-unsafe-swiftshader']
}
if(!Object.hasOwn(modes,mode))throw Error('Choose desktop, vulkan or software')
const headless=mode!=='desktop'&&!process.env.PROFILE_HEADED
const lite=Boolean(process.env.LITE)
const args=[...modes[mode]]
if(process.env.NO_COMPOSITOR)args.push('--disable-gpu-compositing')
const folder='build/webgl'
await mkdir(folder,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||chromium.executablePath(),headless,args})
const events=[]
const report={version:browser.version(),mode,probe,headless,lite,args,icd:process.env.VK_DRIVER_FILES??null,events}
try{
  async function inventory(){
    const cdp=await browser.newBrowserCDPSession()
    const {gpu}=await cdp.send('SystemInfo.getInfo')
    report.devices=gpu.devices.map(({deviceId,driverVendor,driverVersion})=>({deviceId,driverVendor,driverVersion}))
    await cdp.detach()
  }
  if(probe==='driver'||probe==='both')await inventory()
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  page.on('console',message=>{
    if(message.type()!=='debug'||!message.text().startsWith('webgl-event '))return
    const event=JSON.parse(message.text().slice('webgl-event '.length))
    events.push(event)
    if(event.adapter)report.adapter=event.adapter
  })
  page.on('pageerror',()=>events.push({name:'pageerror'}))
  page.on('crash',()=>events.push({name:'crash'}))
  await page.addInitScript(early=>{
    const log=(name,data={})=>console.debug('webgl-event '+JSON.stringify({name,ms:Math.round(performance.now()),...data}))
    for(const name of ['webglcontextcreationerror','webglcontextlost','webglcontextrestored'])
      window.addEventListener(name,e=>{if(e.target.id==='world')log(name)},true)
    const original=HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      const gl=original.call(this,type,...args)
      if(this.id!=='world'||type!=='webgl2'||!gl)return gl
      HTMLCanvasElement.prototype.getContext=original
      window.readRenderer=()=>{
        if(gl.isContextLost())return null
        const info=gl.getExtension('WEBGL_debug_renderer_info')
        return gl.getParameter(info?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)
      }
      log('context',{adapter:early?window.readRenderer():null})
      for(const key of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
        const draw=gl[key]
        gl[key]=function(...args){
          delete gl[key]
          log(key,{lost:gl.isContextLost()})
          return draw.apply(this,args)
        }
      }
      return gl
    }
  },probe==='renderer'||probe==='both')
  const url=process.env.EARTH_URL||'http://127.0.0.1:8080'
  await page.goto(url+'/?room=gpu-'+Date.now()+(lite?'&lite':''))
  const lost=page.locator('#lost:visible')
  await page.locator('#status').getByText(/online/).or(lost).first().waitFor({timeout:30000})
  // Allow asynchronous GPU failures to reach the page after the first frames.
  await page.waitForTimeout(2000)
  report.overlay=await lost.isVisible()
  report.adapter??=await page.evaluate(()=>window.readRenderer?.()??null)
  if(!report.devices)await inventory()
  report.software=report.adapter?/swiftshader|llvmpipe|lavapipe|software rasterizer/i.test(report.adapter):null
  report.ok=!report.overlay&&report.software===(mode==='software')&&
    events.some(e=>e.name.startsWith('draw')&&!e.lost)&&
    !events.some(e=>['webglcontextlost','webglcontextcreationerror','pageerror','crash'].includes(e.name))
}catch(error){
  report.ok=false
  report.error=error.name
}finally{
  await browser.close()
}
const file=folder+'/'+mode+'-'+probe+'-'+Date.now()+'.json'
await writeFile(file,JSON.stringify(report,null,2)+'\n')
console.log(file,report.adapter,report.ok,events.map(e=>e.name))
if(!report.ok)process.exitCode=1
