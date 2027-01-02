import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const dir='build/keep-'+(process.env.KEEP_RUN||'current')
await mkdir(dir,{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.goto(origin+'/?profile=AoC&stock=deathmatch&startEpoch=6&frameProbe=1&room=keep-'+Date.now())
  await page.locator('#idle').getByText(/4$/).waitFor({timeout:20000})
  // Read only meshes used by the active renderer, including the shared
  // roof swap. Omit the selection ring and UI overlays from the budget.
  await page.evaluate(async()=>{
    const {Scene}=await import('three')
    const after=Scene.prototype.onAfterRender
    Scene.prototype.onAfterRender=function(renderer,scene,camera){
      after.call(this,renderer,scene,camera)
      if(!renderer.getRenderTarget()&&camera.isPerspectiveCamera)window.keepScene=this
    }
  })
  await page.waitForFunction(()=>window.keepScene?.children.some(n=>n.userData.type==='town'))
  async function stats(){
    return page.evaluate(()=>['town','barracks'].map(type=>{
      const root=window.keepScene.children.find(n=>n.userData.type===type)
      let triangles=0,meshes=0
      for(const child of root.children.slice(0,2))child.traverseVisible(mesh=>{
        if(!mesh.isMesh)return
        meshes++
        triangles+=(mesh.geometry.index??mesh.geometry.attributes.position).count/3
      })
      const keep=root.getObjectByName(type==='town'?'town-clay':'keep-stone')
      return {type,triangles,meshes,stone:(keep?.geometry.index??keep?.geometry.attributes.position)?.count/3||0,
        cut:keep?.material.customProgramCacheKey().endsWith('-cutaway'),
        shadows:keep?.castShadow&&keep?.receiveShadow}
    }))
  }
  const map=page.locator('#map'),box=await map.boundingBox()
  async function center(x,z){
    await map.click({position:{x:box.width*(.5+x/100),y:box.height*(.5+z/100)}})
    await page.mouse.move(960,540)
  }
  async function shot(name,measure=false){
    await page.waitForTimeout(650)
    if(measure){
      const fps=await page.evaluate(async()=>{
        const canvas=document.querySelector('#world')
        let count=0
        const frame=()=>count++
        canvas.addEventListener('earth-render',frame)
        const start=performance.now()
        await new Promise(resolve=>setTimeout(resolve,3000))
        canvas.removeEventListener('earth-render',frame)
        return count*1000/(performance.now()-start)
      })
      assert.ok(fps>0)
      console.log(browser.version(),name,fps.toFixed(1))
    }
    await page.screenshot({path:dir+'/'+name+'.jpg',quality:94})
  }
  await center(-8,14)
  await shot('strategy',true)
  const far=await stats()
  await center(-12.8,14.6)
  await page.mouse.wheel(0,-745)
  await shot('town',true)
  const near=await stats()
  console.log(JSON.stringify({far,near}))
  if(process.env.KEEP_RUN!=='old')for(const [i,row] of near.entries()){
    // The town centre is light enough to keep one detail level (#646).
    assert.ok(row.shadows&&far[i].stone>0&&(row.type==='town'?row.triangles<12000:row.stone>far[i].stone))
    if(row.type!=='town')assert.equal(row.meshes,4)
  }
  const sight=page.locator('#sight-mode')
  for(const mode of ['clear','solid','auto']){
    await sight.click()
    assert.equal(await sight.getAttribute('data-mode'),mode)
    await shot(mode)
    if(process.env.KEEP_RUN!=='old'&&mode!=='auto'){
      for(const row of await stats())assert.equal(row.cut,mode==='clear')
    }
  }
  await center(-5,16.3)
  await shot('barracks')
  await page.keyboard.down('q')
  await page.waitForTimeout(1350)
  await page.keyboard.up('q')
  await center(-5,16)
  await shot('rear')
  await center(-10.5,15)
  await page.mouse.wheel(0,-360)
  await shot('detail')
  assert.deepEqual(errors,[])
}finally{await browser.close()}
