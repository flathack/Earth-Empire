import {launch} from './launch.js'
import {mkdir, writeFile} from 'node:fs/promises'
import path from 'node:path'

const [mode='software',list='three-gl,babylon-gl']=process.argv.slice(2)
const output='output'
await mkdir(output,{recursive:true})
const html=`<!doctype html><style>body{margin:0}</style><script type=importmap>{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script><canvas width=1920 height=1080></canvas>`

async function measure({name,gpu}){
  const {batches}=await import('/scene.js')
  const data=await batches()
  const canvas=document.querySelector('canvas')
  let adapter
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
  return {adapter,triangles:data.map(b=>b.poses.length*b.geo.attributes.position.count/3),
    p50:sorted[29],p95:sorted[56],fps:1000*n/ms.reduce((a,b)=>a+b),ms}
}

for(const variant of list.split(',')){
  const [name,api]=variant.split('-')
  const browser=await launch(mode)
  const id=[mode,process.env.GPU_ICD&&mode==='hardware'?path.basename(process.env.GPU_ICD,'.json'):'',variant].filter(Boolean).join('-')
  const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1})
  const timeout=setTimeout(()=>browser.close(),120000)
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
    const {ms,...summary}=result
    console.log(id,browser.version(),summary)
    const jpeg=await page.evaluate(()=>window.proof.split(',')[1])
    await writeFile(output+'/'+id+'.jpg',Buffer.from(jpeg,'base64'))
    await writeFile(output+'/'+id+'.json',JSON.stringify({id,version:browser.version(),...result},null,2))
  } catch(e) {
    console.error(id,String(e).slice(0,500),errors.slice(0,3))
    process.exitCode=1
  } finally {clearTimeout(timeout);await browser.close()}
}
