import {launch} from './launch.js'
import {mkdir, readFile, writeFile, rm} from 'node:fs/promises'
import path from 'node:path'
import {firefox} from 'playwright'
import {browserMemory} from '../browser-memory.mjs'
import {checkGpu} from '../profile-gpu.js'

const engine=process.env.BENCH_BROWSER??'chromium'
const expectedGpu=process.env.BENCH_GPU
const label=process.env.BENCH_LABEL??''
if(!['chromium','firefox'].includes(engine)||!/^[-a-zA-Z0-9_]*$/.test(label)||
   expectedGpu&&!['amd','nvidia'].includes(expectedGpu))throw Error('Invalid benchmark configuration')

const [mode='software',list='three-gl,babylon-gl']=process.argv.slice(2)
const output='output'
await mkdir(output,{recursive:true})
const html=`<!doctype html><style>body{margin:0}</style><script type=importmap>{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script><canvas width=1920 height=1080></canvas>`

async function measure({name,gpu}){
  const {batches}=await import('/scene.js')
  const data=await batches()
  const canvas=document.querySelector('canvas')
  let adapter,firstFrameMs
  if(gpu){
    const info=(await navigator.gpu?.requestAdapter())?.info
    if(!info)throw Error('No WebGPU adapter')
    adapter=[info.vendor,info.architecture,info.description,info.isFallbackAdapter?'software':'device'].join(' ')
  }
  const renderer=await (await import('/'+name+'.js')).setup(canvas,data,gpu)
  if(!gpu){
    const gl=canvas.getContext('webgl2')
    adapter=gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
  }
  const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(performance.now())))
  const n=60, ms=[]
  for(let i=-12;i<0;i++){
    await frame()
    renderer.render(i*Math.PI*2/n)
    if(i===-12){
      await renderer.finish()
      firstFrameMs=performance.now()
    }
  }
  await renderer.finish()
  let prev=await frame()
  for(let i=0;i<n;i++){
    renderer.render(i*Math.PI*2/n)
    const now=await frame()
    ms.push(now-prev)
    prev=now
  }
  await renderer.finish()
  if(canvas.width!==1920||canvas.height!==1080)throw Error('Resolution changed')
  renderer.render(59*Math.PI*2/n)
  const image=new Image()
  window.proof=image.src=canvas.toDataURL('image/jpeg',.91)
  await image.decode()
  const copy=document.createElement('canvas')
  copy.width=96; copy.height=54
  const ctx=copy.getContext('2d')
  ctx.drawImage(image,0,0,96,54)
  if(new Set(ctx.getImageData(0,0,96,54).data).size<32)throw Error('Blank rendering')
  const sorted=ms.slice().sort((a,b)=>a-b)
  return {adapter,backend:renderer.backend,firstFrameMs,triangles:data.map(b=>b.poses.length*b.geo.attributes.position.count/3),
    p50:sorted[29],p95:sorted[56],fps:1000*n/ms.reduce((a,b)=>a+b),ms}
}

for(const variant of list.split(',')){
  const [name,api]=variant.split('-')
  if(!/^(three|babylon|wgpu)-(gl|gpu)$/.test(variant))throw Error('Unknown variant')
  const browser=engine==='firefox'?await firefox.launch({headless:false}):await launch(mode)
  const id=[label,engine==='firefox'?engine:'',mode,process.env.GPU_ICD&&mode==='hardware'?path.basename(process.env.GPU_ICD,'.json'):'',variant].filter(Boolean).join('-')
  const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1})
  for(const ext of ['.jpg','.json','.error.json'])await rm(output+'/'+id+ext,{force:true})
  const timeout=setTimeout(()=>browser.close(),60000)
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,400))})
  await page.route('**/*',route=>{
    const url=new URL(route.request().url()),p=url.pathname
    if(url.origin!=='http://localhost')return route.abort()
    if(p==='/')return route.fulfill({contentType:'text/html',body:html})
    let file=p.slice(1)
    if(p.startsWith('/three/'))file='../../node_modules'+p
    if(p==='/lodge.glb')file='../../web/lodge.glb'
    return route.fulfill({path:path.resolve(file)})
  })
  try {
    await page.goto('http://localhost/')
    if(name==='babylon')await page.addScriptTag({url:'/node_modules/babylonjs/babylon.js'})
    const result=await page.evaluate(measure,{name,gpu:api==='gpu'})
    if((mode==='hardware')===/swiftshader|software|llvmpipe/i.test(result.adapter))throw Error('Requested backend mismatch: '+result.adapter)
    if(errors.length)throw Error(errors[0])
    if(result.triangles.join()!=='420,12152,267200')throw Error('Geometry changed')
    const memory=await browserMemory(),vendors={}
    for(const device of memory?.devices??[]){
      if(device.startsWith('/dev/dri/renderD'))
        vendors[device]=(await readFile('/sys/class/drm/'+path.basename(device)+'/device/vendor','utf8')).trim()
    }
    checkGpu({engine,adapter:result.adapter,expectedGpu},memory,vendors)
    Object.assign(result,{engine,expectedGpu,memory,vendors})
    const {ms,...summary}=result
    console.log(id,browser.version(),summary)
    const jpeg=await page.evaluate(()=>window.proof.split(',')[1])
    await writeFile(output+'/'+id+'.jpg',Buffer.from(jpeg,'base64'))
    await writeFile(output+'/'+id+'.json',JSON.stringify({id,version:browser.version(),...result},null,2))
  } catch(e) {
    const failure={id,engine,expectedGpu,version:browser.version(),error:String(e).split('\n')[0].slice(0,400),errors:errors.slice(0,3)}
    await writeFile(output+'/'+id+'.error.json',JSON.stringify(failure,null,2))
    console.error(id,String(e).slice(0,500),errors.slice(0,3))
    process.exitCode=1
  } finally {clearTimeout(timeout);await browser.close()}
}
