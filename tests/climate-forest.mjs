import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {worldSize} from '../web/terrain-rules.js'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const dir='build/climate-forest'
await mkdir(dir,{recursive:true})
const gpu=process.env.GPU==='1'
const browser=await chromium.launch({
  executablePath:process.env.CHROMIUM_PATH,
  env:{...process.env,VK_DRIVER_FILES:'/usr/share/vulkan/icd.d/nvidia_icd.json'},
  args:gpu?['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
    ['--use-angle=swiftshader','--enable-unsafe-swiftshader']
})
try{
  for(const [climate,seed] of [42,2,7].entries()){
    const page=await browser.newPage({viewport:{width:1920,height:1080}})
    const errors=[]
    let settings
    page.on('pageerror',err=>errors.push(err.message))
    page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
      if(settings)return
      const packet=JSON.parse(typeof payload==='string'?payload:gunzipSync(payload).toString())
      if(packet.type==='state')settings=packet.game.settings
    }))
    await page.goto(origin+'/?room=forest-'+Date.now()+'&solo=1&frameProbe=1&mapType=generated&terrainKind=1&mapSize=2&seed='+seed)
    await page.evaluate(async()=>{
      const {Scene}=await import('three')
      const after=Scene.prototype.onAfterRender
      Scene.prototype.onAfterRender=function(renderer,scene,camera){
        after.call(this,renderer,scene,camera)
        if(renderer.getRenderTarget()||!camera.isPerspectiveCamera)return
        window.forestScene=this
        window.eye=camera
      }
    })
    await page.waitForFunction(()=>window.forestScene?.children.some(n=>n.userData.type==='tree'))
    assert.equal(settings.seed,seed)
    assert.equal(settings.terrainKind,1)
    assert.equal(settings.mapSize,2)
    assert.equal(settings.terrainVersion,4)
    for(const view of ['strategy','near']){
      if(view==='near'){
        // Centre on the starting wood through the same minimap as the player.
        const position=await page.evaluate(width=>{
          const nodes=window.forestScene.children
          const town=nodes.find(n=>n.userData.type==='town'&&n.userData.owner===0)
          const distance=n=>n.position.distanceTo(town.position)
          const trees=nodes.filter(n=>n.userData.type==='tree').sort((a,b)=>distance(a)-distance(b)).slice(0,12)
          const avg=k=>trees.reduce((v,n)=>v+n.position[k],0)/trees.length
          const map=document.querySelector('#map')
          return {x:(.5+avg('x')/width)*map.clientWidth,y:(.5+avg('z')/width)*map.clientHeight}
        },worldSize(settings))
        await page.locator('#map').click({position})
        await page.mouse.move(960,540)
        await page.mouse.wheel(0,-920)
      }
      await page.waitForTimeout(700)
      const sample=await page.evaluate(async()=>{
        const canvas=document.querySelector('#world')
        const frame=()=>new Promise((resolve,reject)=>{
          const timeout=setTimeout(()=>reject(new Error('No completed frame in 10 s')),10000)
          canvas.addEventListener('earth-render',()=>{clearTimeout(timeout);resolve()},{once:true})
        })
        // Measure 60 completed frames, excluding shadow and reflection passes.
        await frame()
        const start=performance.now()
        for(let i=0;i<60;i++)await frame()
        const fps=60000/(performance.now()-start)
        const trees=window.forestScene.children.filter(n=>n.visible&&n.userData.type==='tree')
        const crowns=trees.map(n=>n.getObjectByName('crown'))
        const centers=trees.map(n=>{
          const p=n.position.clone()
          p.y+=4
          return p.project(window.eye)
        })
        const center=window.forestScene.children.find(n=>n.isDirectionalLight).target.position
        const range=window.eye.position.distanceTo(center)
        return {fps:Number(fps.toFixed(1)),range:Number(range.toFixed(1)),climates:[...new Set(crowns.map(n=>n.geometry.userData.climate))],
          shadows:crowns.every(n=>n.castShadow&&n.receiveShadow),
          visible:centers.filter(p=>Math.abs(p.x)<.95&&Math.abs(p.y)<.9&&Math.abs(p.z)<1).length}
      })
      console.log(browser.version(),seed,view,sample)
      assert.ok(sample.fps>0&&sample.visible>0&&sample.shadows)
      assert.ok(view==='near'?sample.range<20:sample.range>30)
      assert.deepEqual(sample.climates,[climate])
      await page.screenshot({path:dir+'/'+seed+'-'+view+'.jpg',quality:94})
    }
    assert.deepEqual(errors,[])
    await page.close()
  }
}finally{await browser.close()}
