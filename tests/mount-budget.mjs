import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdir} from 'node:fs/promises'

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:process.env.GPU==='1'?['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  const baseline=process.env.MOUNT_BASE
  const files=['people.js','mounts.js','horse.js','chariot.js','mount-shapes.js']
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
  const result=await page.evaluate(async ({distance,instancing,count})=>{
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
    if(instancing){
      const {mountCrowd}=await import('/mount-crowd.js')
      const mounted=mountCrowd(scene),mounts=nodes.map(n=>n.userData.mount)
      scene.onBeforeRender=()=>mounted.prepare(mounts,camera)
      scene.onAfterRender=()=>mounted.restore()
    }
    await (await import('/mount-finishes.js')).finishesReady()
    const stamps=[]
    for(let k=0;k<=70;k++){
      const ms=await new Promise(requestAnimationFrame)
      nodes.forEach((n,id)=>pose(n,{id},k*16,true))
      renderer.render(scene,camera)
      if(k>=10)stamps.push(ms)
    }
    const {calls,triangles}=renderer.info.render
    const bytes=set=>[...set].reduce((n,b)=>n+b.byteLength,0)
    return {calls,triangles,textures:renderer.info.memory.textures,geometryBytes:bytes(active),allLevelsBytes:bytes(buffers),
      fps:Math.round(60000/(stamps.at(-1)-stamps[0]))}
  },{distance,instancing:!baseline||process.env.MOUNT_INSTANCE==='1',count})
  await page.screenshot({path:'build/mounts/'+(baseline?'before':'after')+'-'+count+'-'+distance+'.png'})
  console.log(browser.version(),baseline||'current',count,distance,result)
  assert.ok(result.triangles>0&&result.calls>0&&result.fps>0)
}finally{await browser.close()}
