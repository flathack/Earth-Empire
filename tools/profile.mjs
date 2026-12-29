import {chromium} from 'playwright'
import {mkdir,rm,writeFile} from 'node:fs/promises'
const args=process.env.DEFAULT_GRAPHICS?[]:[
  ...(process.env.NO_COMPOSITOR?['--disable-gpu-compositing']:[]),
  '--enable-unsafe-webgpu','--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface'
]
const browser=await chromium.launch({
  executablePath:process.env.CHROMIUM_PATH,
  args
})
const folder='build/profile'
await mkdir(folder,{recursive:true})
try{
  await rm(folder+'/report.json',{force:true})
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.location().url+' '+m.text())})
  const url=process.env.EARTH_URL||'http://127.0.0.1:8080'
  page.on('console',m=>{if(m.type()==='warning')console.warn(m.text().slice(0,200))})
  await page.goto(url+'/?room=profile-'+Date.now()+(process.env.LITE?'&lite':''))
  await page.getByText('Spieler 1 · 1/2 online').waitFor().catch(async e=>{console.error(errors,await page.locator('#notice').textContent());throw e})
  const info=await page.evaluate(()=>{
    const gl=document.querySelector('#world').getContext('webgl2')
    const ext=gl.getExtension('WEBGL_debug_renderer_info')
    if(gl.isContextLost())throw Error('WebGL context lost')
    const adapter=gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)
    return {adapter,width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,ready:performance.now()}
  })
  const software=/swiftshader|llvmpipe|lavapipe|software rasterizer/i.test(info.adapter)
  const results=[]
  console.log('Adapter',info.adapter)
  const report={...info,version:browser.version(),software,args,lite:Boolean(process.env.LITE),results}
  if(software&&!process.env.ALLOW_SOFTWARE){
    await writeFile(folder+'/report.json',JSON.stringify(report,null,2))
    throw Error('Software rendering detected. Set ALLOW_SOFTWARE=1 for a separate CPU benchmark.')
  }
  for(const [name,wheel] of [['normal',0],['detail',-1150],['overview',1850]]){
    await page.mouse.move(960,540)
    if(wheel)await page.mouse.wheel(0,wheel)
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
    await page.screenshot({path:folder+'/'+name+'.png'})
    await page.keyboard.down('e')
    const times=await page.evaluate(async()=>{
      const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
      const times=[]
      let t=await frame()
      for(let i=0;i<180;i++){const now=await frame();times.push(now-t);t=now}
      return times
    })
    await page.keyboard.up('e')
    const sorted=times.toSorted((a,b)=>a-b)
    results.push({name,p50:sorted[89],p95:sorted[170],fps:180000/times.reduce((a,b)=>a+b)})
  }
  if(errors.length)throw Error(errors.join('\n'))
  console.log(report)
  await writeFile(folder+'/report.json',JSON.stringify(report,null,2))
}finally{await browser.close()}
