import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdir} from 'node:fs/promises'

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:process.env.GPU==='1'?['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  const baseline=process.env.MOUNT_BASE
  const files=['people.js','mounts.js','horse.js','chariot.js','mount-shapes.js','mount-crowd.js']
  if(baseline)for(const file of files){
    if(!execFileSync('git',['ls-tree','--name-only',baseline,'web/'+file]).length)continue
    const body=execFileSync('git',['show',process.env.MOUNT_BASE+':web/'+file])
    await page.route('**/'+file,route=>route.fulfill({contentType:'text/javascript',body}))
  }
  await page.route('**/mount-budget',route=>route.fulfill({contentType:'text/html',body:
    '<!doctype html><style>body{margin:0}</style><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script><canvas></canvas>'}))
  await page.goto((process.env.EARTH_URL||'http://127.0.0.1:8080')+'/mount-budget')
  await mkdir('build/mounts',{recursive:true})
  const distance=Number(process.env.MOUNT_DISTANCE||38)
  const count=Number(process.env.MOUNT_COUNT||60)
  assert.ok(Number.isInteger(count)&&count>=3&&count<=3000)
  const result=await page.evaluate(async ({distance,instancing,count,profile})=>{
    const T=await import('three')
    const {mountedFigure,mountedUnits}=await import('/mounts.js')
    const {detail,pose}=await import('/people.js')
    const renderer=new T.WebGLRenderer({canvas:document.querySelector('canvas'),antialias:true})
    renderer.setSize(1920,1080)
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,16/9,.1,120)
    scene.add(new T.HemisphereLight(0xfff9df,0x998874,2))
    const scale=Math.sqrt(count/60)
    camera.far=Math.max(120,scale*80)
    camera.updateProjectionMatrix()
    camera.position.set(0,23,31).multiplyScalar(scale)
    camera.lookAt(0,1,0)
    const nodes=[],units=[...mountedUnits],buffers=new Set(),active=new Set()
    function collect(mount,current){
      mount.traverse(o=>{
        if(!o.geometry)return
        const add=b=>{buffers.add(b);if(current)active.add(b)}
        for(const a of Object.values(o.geometry.attributes))add(a.array.buffer)
        if(o.geometry.index)add(o.geometry.index.array.buffer)
      })
    }
    const columns=Math.round(10*scale),rows=Math.ceil(count/columns)
    for(let i=0;i<count;i++){
      const n=mountedFigure(units[i%3],i%2?0xa64d38:0x4398cc,i+Math.floor(i/3))
      n.position.set((i%columns-(columns-1)/2)*3,0,(Math.floor(i/columns)-(rows-1)/2)*4)
      for(const d of [7,38,64,7]){
        detail(n,d)
        collect(n.userData.mount,false)
      }
      detail(n,distance)
      collect(n.userData.mount,true)
      nodes.push(n)
      scene.add(n)
    }
    const metrics={}
    function sample(name,value){
      ;(metrics[name]??=[]).push(value)
    }
    const now=()=>performance.now()
    const gl=renderer.getContext()
    const timer=profile&&gl.getExtension('EXT_disjoint_timer_query_webgl2')
    const queries=[]
    let measure=false
    const bodies=nodes.map(n=>n.userData.poseMount)
    if(profile){
      scene.matrixWorldAutoUpdate=false
      // Time the existing rider and mount callbacks in separate loops.
      for(const node of nodes)node.userData.poseMount=null
    }
    if(instancing){
      const {mountCrowd}=await import('/mount-crowd.js')
      const mounted=mountCrowd(scene),mounts=nodes.map(n=>n.userData.mount)
      const draw=(await import('/crowd.js')).crowd(scene)
      const skins=nodes.map(n=>n.userData.rider.children.find(c=>c.isSkinnedMesh))
      scene.onBeforeRender=()=>{
        if(!profile)return mounted.prepare(mounts,camera)
        const start=now()
        draw(skins)
        const split=now()
        mounted.prepare(mounts,camera)
        if(measure){
          sample('riderBatch',split-start)
          sample('mountBatch',now()-split)
        }
      }
      scene.onAfterRender=()=>mounted.restore()
    }
    await (await import('/mount-finishes.js')).finishesReady()
    const stamps=[]
    for(let k=0;k<=70;k++){
      const ms=await new Promise(requestAnimationFrame)
      measure=profile&&k>10
      const start=now()
      nodes.forEach((n,id)=>pose(n,{id},k*16,true))
      const riders=now()
      if(profile)nodes.forEach((n,id)=>bodies[id](n,{id},k*16,true))
      const mounts=now()
      if(profile)scene.updateMatrixWorld()
      const matrices=now()
      if(measure&&timer){
        const query=gl.createQuery()
        queries.push(query)
        gl.beginQuery(timer.TIME_ELAPSED_EXT,query)
      }
      renderer.render(scene,camera)
      if(measure&&timer)gl.endQuery(timer.TIME_ELAPSED_EXT)
      if(measure){
        sample('renderIncludingBatches',now()-matrices)
        sample('matrices',matrices-mounts)
        sample('riderPose',riders-start)
        sample('mountPose',mounts-riders)
        sample('frame',ms-stamps.at(-1))
      }
      if(k>=10)stamps.push(ms)
    }
    if(timer){
      const last=queries.at(-1)
      for(let i=0;i<30&&!gl.getQueryParameter(last,gl.QUERY_RESULT_AVAILABLE);i++)
        await new Promise(requestAnimationFrame)
      if(!gl.getParameter(timer.GPU_DISJOINT_EXT)&&gl.getQueryParameter(last,gl.QUERY_RESULT_AVAILABLE))
        for(const q of queries)sample('gpu',gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6)
      for(const q of queries)gl.deleteQuery(q)
    }
    for(const [key,values] of Object.entries(metrics)){
      values.sort((a,b)=>a-b)
      metrics[key]=[.5,.95,.99].map(q=>+values[Math.ceil(q*values.length)-1].toFixed(2))
    }
    const {calls,triangles}=renderer.info.render
    const bytes=set=>[...set].reduce((n,b)=>n+b.byteLength,0)
    return {metrics,calls,triangles,textures:renderer.info.memory.textures,geometryBytes:bytes(active),allLevelsBytes:bytes(buffers),
      fps:Math.round(60000/(stamps.at(-1)-stamps[0]))}
  },{distance,instancing:!baseline||process.env.MOUNT_INSTANCE==='1',count,profile:process.env.MOUNT_PROFILE==='1'})
  await page.screenshot({path:'build/mounts/'+(baseline?'before':'after')+'-'+count+'-'+distance+'.png'})
  console.log(browser.version(),baseline||'current',count,distance,result)
  assert.ok(result.triangles>0&&result.calls>0&&result.fps>0)
}finally{await browser.close()}
