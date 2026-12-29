import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:process.env.GPU==='1'?['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  if(process.env.MOUNT_BASE)for(const file of ['people.js','mounts.js']){
    const body=execFileSync('git',['show',process.env.MOUNT_BASE+':web/'+file])
    await page.route('**/'+file,route=>route.fulfill({contentType:'text/javascript',body}))
  }
  await page.route('**/mount-budget',route=>route.fulfill({contentType:'text/html',body:
    '<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script><canvas></canvas>'}))
  await page.goto((process.env.EARTH_URL||'http://127.0.0.1:8080')+'/mount-budget')
  const result=await page.evaluate(async()=>{
    const T=await import('three')
    const {mountedFigure,mountedUnits}=await import('/mounts.js')
    const {detail,pose}=await import('/people.js')
    const renderer=new T.WebGLRenderer({canvas:document.querySelector('canvas'),antialias:true})
    renderer.setSize(1920,1080)
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,16/9,.1,120)
    scene.add(new T.HemisphereLight(0xfff9df,0x998874,2))
    camera.position.set(0,23,31)
    camera.lookAt(0,1,0)
    const nodes=[],units=[...mountedUnits],buffers=new Set()
    for(let i=0;i<60;i++){
      const n=mountedFigure(units[i%3],i%2?0xa64d38:0x4398cc,i+Math.floor(i/3))
      n.position.set((i%10-4.5)*3,0,(Math.floor(i/10)-2.5)*4)
      detail(n,38)
      n.userData.mount.traverse(o=>{
        if(!o.geometry)return
        for(const a of Object.values(o.geometry.attributes))buffers.add(a.array.buffer)
        if(o.geometry.index)buffers.add(o.geometry.index.array.buffer)
      })
      nodes.push(n)
      scene.add(n)
    }
    const stamps=[]
    for(let k=0;k<=70;k++){
      const ms=await new Promise(requestAnimationFrame)
      nodes.forEach((n,id)=>pose(n,{id},ms,true))
      renderer.render(scene,camera)
      if(k>=10)stamps.push(ms)
    }
    const {calls,triangles}=renderer.info.render
    return {calls,triangles,geometryBytes:[...buffers].reduce((n,b)=>n+b.byteLength,0),
      fps:Math.round(60000/(stamps.at(-1)-stamps[0]))}
  })
  console.log(browser.version(),process.env.MOUNT_BASE||'current',result)
  assert.ok(result.triangles>0&&result.calls>0&&result.fps>0)
}finally{await browser.close()}
