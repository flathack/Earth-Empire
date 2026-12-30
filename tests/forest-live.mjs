import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const dir='build/forest-'+(process.env.FOREST_RUN||'current')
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
  await page.goto(origin+'/?profile=AoC&stock=deathmatch&startEpoch=6&frameProbe=1&room=forest-'+Date.now())
  await page.locator('#idle').getByText(/4$/).waitFor({timeout:20000})
  await page.evaluate(async()=>{
    const {Scene,Vector3}=await import('three')
    const after=Scene.prototype.onAfterRender
    Scene.prototype.onAfterRender=function(renderer,scene,camera){
      after.call(this,renderer,scene,camera)
      if(renderer.getRenderTarget()||!camera.isPerspectiveCamera)return
      window.forestScene=this
      window.project=(root,h)=>{
        const p=new Vector3(0,h,0).add(root.position).project(camera)
        return [(1+p.x)*innerWidth/2,(1-p.y)*innerHeight/2]
      }
    }
  })
  await page.waitForFunction(()=>window.forestScene?.children.some(n=>n.userData.type==='tree'))
  async function stats(id){
    return page.evaluate(id=>{
      const root=window.forestScene.children.find(n=>n.userData.id===id)
      let triangles=0,meshes=0,shadows=true,cut=true
      for(const child of root.children.slice(0,-1))child.traverseVisible(mesh=>{
        if(!mesh.isMesh)return
        meshes++
        triangles+=(mesh.geometry.index??mesh.geometry.attributes.position).count/3
        shadows&&=mesh.castShadow&&mesh.receiveShadow
        cut&&=mesh.material.customProgramCacheKey().endsWith('-cutaway')
      })
      return {selected:root.children.at(-1).visible,id,triangles,meshes,shadows,cut,screen:window.project(root,id===9?.42:1)}
    },id)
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
  const far=await Promise.all([stats(21),stats(9)])
  console.log(far)
  await center(-16,23)
  await page.mouse.wheel(0,-510)
  await shot('crown',true)
  await center(-18.5,26.8)
  await page.mouse.wheel(0,-840)
  await shot('tree',true)
  const trunk=await stats(21)
  console.log(trunk)
  await page.mouse.click(...trunk.screen)
  await shot('selection')
  assert.ok((await stats(21)).selected)
  assert.ok((await page.locator("#info").innerText()).includes("500 / 500"))
  const sight=page.locator('#sight-mode')
  for(const mode of ['clear','solid','auto']){
    await sight.click()
    assert.equal(await sight.getAttribute('data-mode'),mode)
    await shot(mode)
    if(mode!=='auto')assert.equal((await stats(21)).cut,mode==='clear')
  }
  await center(-16,13)
  await shot('berries',true)
  const bush=await stats(9)
  console.log(bush)
  await page.mouse.click(...bush.screen)
  await shot('fruit')
  assert.ok((await stats(9)).selected)
  assert.ok((await page.locator('#info').innerText()).includes('2500 / 2500'))
  await page.keyboard.down('q')
  await page.waitForTimeout(1100)
  await page.keyboard.up('q')
  await shot('rear')
  await center(-16,24)
  await page.mouse.wheel(0,610)
  await shot('canopy')
  if(process.env.FOREST_RUN!=='old')for(const [i,row] of [trunk,bush].entries()){
    assert.ok(row.shadows&&far[i].shadows)
    assert.ok(row.triangles>far[i].triangles&&far[i].triangles>0)
    assert.equal(row.meshes,2-i)
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
