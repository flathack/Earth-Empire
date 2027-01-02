// Run against a running Dawn to Orbit container. No real matches are opened.
// GPU_ICD=/usr/share/vulkan/icd.d/nvidia_icd.json node tools/bench-people.mjs baseline
// CHROMIUM_PATH selects a locally installed Chromium. EARTH_URL overrides
// the default Docker port. LITE=1 switches to the client low-quality settings.
// Counters include the floor and shadow pass. Time is requestAnimationFrame
// cadence, not pure GPU execution time. Results exclude map and UI rendering.
import {graphicsProbe} from './graphics-probe.mjs'
import {chromium} from 'playwright'
import {mkdir,rm,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

const directory=resolve('build/people',process.argv[2]||'current')
const origin=new URL(process.env.EARTH_URL||'http://127.0.0.1:8080').origin
const viewport={width:1600,height:900}
const lite=Boolean(process.env.LITE)
const hill=process.env.PEOPLE_HILL==='1',woven=process.env.PEOPLE_WOVEN==='1'
const tools=process.env.PEOPLE_TOOLS==='1'
const warmup=12,frames=60
await mkdir(directory,{recursive:true})
const angle=process.env.PEOPLE_ANGLE
if(angle&&!['gl','vulkan'].includes(angle))throw Error('Choose gl or vulkan')
const args=angle?['--use-angle='+angle]:['--enable-features=Vulkan,VulkanFromANGLE','--use-angle=vulkan','--disable-vulkan-surface']
if(process.env.NO_COMPOSITOR)args.push('--disable-gpu-compositing')
const pair=Boolean(process.env.PEOPLE_PAIR)
const readback=pair&&Boolean(process.env.PEOPLE_READBACK)
const file=resolve(directory,'metrics.json')
await rm(file,{force:true})
const browser=await chromium.launch({
  executablePath:process.env.CHROMIUM_PATH||process.env.CHROMIUM||chromium.executablePath(),
  args,
  env:process.env.GPU_ICD?{...process.env,VK_DRIVER_FILES:process.env.GPU_ICD}:process.env,
})
let probe
try {
  const page=await browser.newPage({viewport,deviceScaleFactor:1})
  probe=await graphicsProbe(browser,page,args)
  const {report,check}=probe
  Object.assign(report,{stage:'setup',pair,readback,lite,hill,woven,tools,warmup,frames,results:[]})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
  const index=await page.request.get(origin+'/')
  assert.ok(index.ok(), 'Start the Docker service first')
  const imports=(await index.text()).match(/<script type="importmap">.*?<\/script>/s)?.[0]
  assert.ok(imports)
  const source=await page.request.get(origin+'/people.js')
  assert.ok(source.ok())
  const anatomy=await page.request.get(origin+'/anatomy.js')
  assert.ok(anatomy.ok())
  report.anatomyHash=createHash('sha256').update(await anatomy.body()).digest('hex')
  const model=await source.body()
  const hash=createHash('sha256').update(model).digest('hex')
  await page.route(origin+'/__people-benchmark',route=>route.fulfill({
    contentType:'text/html',
    body:'<!doctype html><meta charset=utf-8><link rel="icon" href="data:,">'+imports+
      '<body style="margin:0"><canvas style="display:block;width:100vw;height:100vh"></canvas>',
  }))
  await page.goto(origin+'/__people-benchmark')
  const info=await page.evaluate(async ({lite,frames,warmup,readback,hill,woven,tools})=>{
    const T=await import('three')
    const people=await import('/people.js')
    const {cameraPitch}=await import('/camera.js')
    const canvas=document.querySelector('canvas')
    const renderer=new T.WebGLRenderer({canvas,antialias:!lite})
    renderer.setPixelRatio(lite?.65:1)
    renderer.setSize(innerWidth,innerHeight,false)
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=T.PCFShadowMap
    renderer.toneMapping=T.ACESFilmicToneMapping
    renderer.toneMappingExposure=1.15
    const gl=renderer.getContext()
    const debug=gl.getExtension('WEBGL_debug_renderer_info')
    const device=debug&&gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,innerWidth/innerHeight,.1,360)
    scene.background=new T.Color(0xdce6e6)
    scene.fog=new T.FogExp2(0xdce6e6,.009)
    const sun=new T.DirectionalLight(0xffe6bd,3.2)
    sun.position.set(-34,46,22)
    sun.castShadow=true
    sun.shadow.mapSize.setScalar(lite?512:2048)
    Object.assign(sun.shadow.camera,{left:-37,right:37,top:37,bottom:-37,near:1,far:150})
    sun.shadow.normalBias=.035
    sun.shadow.bias=-.0002
    scene.add(sun,sun.target,new T.HemisphereLight(0xf1f6ff,0xa69578,1.45))
    const floor=new T.Mesh(new T.PlaneGeometry(200,200),new T.MeshStandardMaterial({color:0x8c8866,roughness:.96}))
    floor.rotation.x=-Math.PI/2
    const ground=hill?(x=>.18*x):undefined
    if(hill)floor.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(-.18,1,0).normalize())
    floor.receiveShadow=true
    scene.add(floor)
    const {kernel}=await import('/kernel.js')
    const textiles=Array.from({length:45},(_,i)=>{
      const nation=i+1
      const age=Array.from({length:15},(_,j)=>j+1).find(epoch=>kernel.figure_textile(nation,epoch))
      return [nation,age]
    })
    const actors=new T.Group()
    scene.add(actors)
    const next=()=>new Promise(resolve=>requestAnimationFrame(resolve))
    window.runPeople=async(count,distance)=>{
      actors.clear()
      const cols=Math.ceil(Math.sqrt(count)),rows=Math.ceil(count/cols)
      const yaw=-.38,s=Math.sin(yaw),c=Math.cos(yaw)
      const center=new T.Vector3(0,.8,0)
      const pitch=cameraPitch(center,distance,s,c,[])
      camera.position.set(s*Math.cos(pitch),Math.sin(pitch),c*Math.cos(pitch)).multiplyScalar(distance).add(center)
      camera.lookAt(center)
      const units=Array.from({length:count},(_,i)=>{
        const id=i+1,soldier=i%2===1,moving=i%4<2&&(soldier||!tools)
        const e={id,type:soldier?'soldier':'villager',unit:soldier?'spearman':'',
          order:{type:moving?'move':soldier?'attack':'gather'}}
        const pair=Math.floor(i/2)
        if(tools&&!soldier){
          if(pair%3===2)e.order.type='build'
          else e.resource=pair%3===0?'wood':'stone'
        }
        const [nation,age]=textiles[pair%textiles.length]
        const node=woven?people.person(soldier,0x4398cc,(pair+Math.floor(pair/textiles.length))%12,'spear',e.unit,age,nation):hill?people.person(soldier,0x4398cc,Math.floor(i/2),'spear',e.unit,4,1):
          people.person(soldier,0x4398cc,id,'spear',e.unit)
        people.detail?.(node,distance,lite)
        // Submit all meshes even at near zoom where the outer ranks get clipped.
        node.traverse(part=>{if(part.isMesh)part.frustumCulled=false})
        const x=(i%cols-(cols-1)/2)*1.65,z=(Math.floor(i/cols)-(rows-1)/2)*1.65
        node.rotation.y=yaw+.24*(i%3-1)
        actors.add(node)
        return {node,e,moving,x,z}
      })
      function draw(frame){
        const ms=frame*1000/60
        for(const {node,e,moving,x,z} of units){
          const travel=moving?(frame-frames/2)*.025:0
          node.position.set(c*x+s*(z+travel),0,-s*x+c*(z+travel))
          people.detail?.(node,distance,lite)
          if(hill)node.position.y=ground(node.position.x)
          people.pose(node,e,ms,moving,ground)
        }
        renderer.render(scene,camera)
      }
      for(let f=-warmup;f<0;f++){await next();draw(f)}
      gl.finish()
      let previous=await next()
      const intervals=[],calls=[],triangles=[]
      for(let f=0;f<frames;f++){
        draw(f)
        calls.push(renderer.info.render.calls)
        triangles.push(renderer.info.render.triangles)
        const now=await next()
        intervals.push(now-previous)
        previous=now
      }
      gl.finish()
      if(gl.isContextLost())throw Error('WebGL context lost')
      const sorted=intervals.slice().sort((a,b)=>a-b)
      const p=q=>sorted[Math.ceil(q*frames)-1]
      const fps=1000*frames/intervals.reduce((sum,n)=>sum+n,0)
      // Use exactly the same animation phase for every comparison.
      draw(15)
      // Historical #39 control only. Keep the readback in the same frame.
      if(readback&&!canvas.toDataURL('image/png').startsWith('data:image/png;base64,'))throw Error('Readback failed')
      // Count shared figure vertex/index buffers once. Exclude textures,
      // shadow targets and JS object overhead from this geometry metric.
      const buffers=new Set()
      actors.traverseVisible(node=>{
        if(!node.isSkinnedMesh)return
        const {index,attributes}=node.geometry
        for(const a of [index,...Object.values(attributes)])if(a)buffers.add(a.array.buffer)
      })
      const geometryBytes=[...buffers].reduce((sum,b)=>sum+b.byteLength,0)
      return {count,distance,geometryBytes,fps,p50:p(.5),p95:p(.95),calls:Math.max(...calls),triangles:Math.max(...triangles),intervals}
    }
    return {device,three:T.REVISION,lod:typeof people.detail==='function',width:canvas.width,height:canvas.height,exposure:renderer.toneMappingExposure}
  },{lite,warmup,frames,readback,hill,woven,tools})
  assert.ok(info.device&&!/swiftshader|llvmpipe/i.test(info.device),'Hardware WebGL2 required, got '+info.device)
  Object.assign(report,info,{hash})
  await check('canvas')
  console.log(info)
  console.log('actors distance fps p95_ms draw_calls triangles')
  for(const count of pair?[20]:[1,20,200])for(const distance of pair?[12,38]:[12,38,78]){
    report.stage=count+'@'+distance
    const {intervals,...row}=await page.evaluate(([n,d])=>window.runPeople(n,d),[count,distance])
    assert.deepEqual(errors,[])
    assert.ok(row.geometryBytes>0&&row.calls>1&&row.triangles>2&&row.fps>0&&row.p95>0)
    // Native canvas readback can lose the WebGL context on RADV (#39).
    if(count===20&&!readback)await page.screenshot({path:resolve(directory,'people-'+distance+'.png')})
    await check('canvas')
    report.results.push({...row,intervals})
    console.log(count,distance,row.fps.toFixed(2),row.p95.toFixed(2),row.calls,row.triangles)
  }
  await probe.inventory()
  await check('canvas')
  assert.deepEqual(errors,[])
  report.complete=true
} finally {
  try{
    if(probe){
      if(!probe.report.complete)await probe.inventory().catch(()=>{})
      await writeFile(file,JSON.stringify(probe.report,null,2)+'\n')
    }
  }finally{await browser.close()}
}
