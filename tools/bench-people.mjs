// Run against a running Earth Empire container. No real matches are opened.
// GPU_ICD=/usr/share/vulkan/icd.d/nvidia_icd.json node tools/bench-people.mjs baseline
// CHROMIUM_PATH selects a locally installed Chromium. EARTH_URL overrides
// the default Docker port. LITE=1 switches to the client low-quality settings.
// Counters include the floor and shadow pass. Time is requestAnimationFrame
// cadence, not pure GPU execution time. Results exclude map and UI rendering.
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

const directory=resolve('build/people',process.argv[2]||'current')
const origin=new URL(process.env.EARTH_URL||'http://127.0.0.1:8080').origin
const viewport={width:1600,height:900}
const lite=Boolean(process.env.LITE)
const warmup=12,frames=60
await mkdir(directory,{recursive:true})
const browser=await chromium.launch({
  executablePath:process.env.CHROMIUM_PATH||process.env.CHROMIUM||chromium.executablePath(),
  args:[...(process.env.NO_COMPOSITOR?['--disable-gpu-compositing']:[]),'--enable-features=Vulkan,VulkanFromANGLE','--use-angle=vulkan','--disable-vulkan-surface'],
  env:process.env.GPU_ICD?{...process.env,VK_DRIVER_FILES:process.env.GPU_ICD}:process.env,
})
try {
  const page=await browser.newPage({viewport,deviceScaleFactor:1})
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
  const model=await source.body()
  const hash=createHash('sha256').update(model).digest('hex')
  await page.route(origin+'/__people-benchmark',route=>route.fulfill({
    contentType:'text/html',
    body:'<!doctype html><meta charset=utf-8><link rel="icon" href="data:,">'+imports+
      '<body style="margin:0"><canvas style="display:block;width:100vw;height:100vh"></canvas>',
  }))
  await page.goto(origin+'/__people-benchmark')
  const info=await page.evaluate(async ({lite,frames,warmup})=>{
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
    floor.receiveShadow=true
    scene.add(floor)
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
        const id=i+1,soldier=i%2===1,moving=i%4<2
        const e={id,type:soldier?'soldier':'villager',unit:soldier?'spearman':'',
          order:{type:moving?'move':soldier?'attack':'gather'}}
        const node=people.person(soldier,0x4398cc,id,'spear',e.unit)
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
          people.pose(node,e,ms,moving)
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
      return {count,distance,fps,p50:p(.5),p95:p(.95),calls:Math.max(...calls),triangles:Math.max(...triangles),intervals}
    }
    return {device,three:T.REVISION,lod:typeof people.detail==='function',width:canvas.width,height:canvas.height,exposure:renderer.toneMappingExposure}
  },{lite,warmup,frames})
  assert.ok(info.device&&!/swiftshader|llvmpipe/i.test(info.device),'Hardware WebGL2 required, got '+info.device)
  const report={...info,chromium:browser.version(),lite,warmup,frames,hash,results:[]}
  console.log(info)
  console.log('actors distance fps p95_ms draw_calls triangles')
  for(const count of [1,20,200])for(const distance of [12,38,78]){
    const {intervals,...row}=await page.evaluate(([n,d])=>window.runPeople(n,d),[count,distance])
    assert.deepEqual(errors,[])
    assert.ok(row.calls>1&&row.triangles>2&&row.fps>0&&row.p95>0)
    // Native canvas readback can lose the WebGL context on RADV (#39).
    if(count===20)await page.screenshot({path:resolve(directory,'people-'+distance+'.png')})
    report.results.push({...row,intervals})
    await writeFile(resolve(directory,'metrics.json'),JSON.stringify(report,null,2))
    console.log(count,distance,row.fps.toFixed(2),row.p95.toFixed(2),row.calls,row.triangles)
  }
} finally {
  await browser.close()
}
