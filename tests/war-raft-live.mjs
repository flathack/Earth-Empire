import {chromium} from 'playwright'
import {installPilot} from './helpers/orders.js'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const refit=!!process.env.REFIT
const dir=refit?'build/frigate-'+(process.env.PROFILE||'AoC'):'build/war-raft'
await mkdir(dir,{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const errors=[],states=[]
const room='raft-'+Date.now()
const own=(i,type)=>states[i]?.entities.find(e=>e.type===type&&e.owner===i)
async function wait(condition){
  const limit=Date.now()+35000
  while(!condition()){
    assert.deepEqual(errors,[])
    if(Date.now()>limit)throw Error('Timeout '+condition)
    await new Promise(resolve=>setTimeout(resolve,100))
  }
}
async function aim(page,id){
  return page.evaluate(id=>window.projectRaft(id),id)
}
async function snap(page,name){
  await page.waitForTimeout(450)
  await page.screenshot({path:dir+'/'+name+'.jpg',quality:94})
}
try{
  const pages=[]
  for(const [i,lang] of ['de','en'].entries()){
    const page=await browser.newPage({viewport:{width:1920,height:1080}})
    pages.push(page)
    await page.addInitScript(lang=>localStorage.setItem('language',lang),lang)
    await page.addInitScript(installPilot)
    page.on('pageerror',err=>errors.push(err.message))
    page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
      const packet=JSON.parse(payload)
      if(packet.type==='state')states[i]=packet.game
      if(packet.type==='error')errors.push(packet.message)
    }))
    await page.goto(origin+'/?frameProbe=1&profile='+(process.env.PROFILE||'AoC')+'&stock=deathmatch&startEpoch='+(refit?3:2)+'&room='+room)
    await wait(()=>states[i]?.tick>0)
    assert.equal(states[i].navy,2)
    const ids=states[i].entities.filter(e=>e.type==='villager'&&e.owner===i).map(e=>e.id)
    await page.evaluate(cmd=>window.play([cmd]),{type:'build',ids,kind:'dock',x:i?-16.6:-12.12345,z:i?-4.24:4.23891})
    await wait(()=>own(i,'dock'))
    await page.reload()
    await page.locator('#status').getByText(/online/).waitFor()
    await page.evaluate(async()=>{
      const {Scene,Vector3}=await import('three')
      const after=Scene.prototype.onAfterRender
      Scene.prototype.onAfterRender=function(renderer,scene,camera){
        after.call(this,renderer,scene,camera)
        if(renderer.getRenderTarget()||!camera.isPerspectiveCamera)return
        window.wreckName=id=>this.children.find(n=>n.userData.wreck===id)?.name
        window.projectRaft=id=>{
          const root=this.children.find(n=>n.userData.id===id)
          if(!root)throw Error('Missing '+id)
          const p=new Vector3(0,root.userData.type==='dock'?1:.45,0).add(root.position).project(camera)
          return [(1+p.x)*innerWidth/2,(1-p.y)*innerHeight/2]
        }
      }
    })
    await page.waitForFunction(()=>window.projectRaft!==undefined)
    const map=page.locator('#map'),box=await map.boundingBox()
    await map.click({position:{x:box.width*.36,y:box.height*.5}})
    await page.mouse.move(960,540)
    await page.mouse.wheel(0,-920)
    await page.waitForTimeout(800)
  }
  await Promise.all(pages.map(async(page,i)=>{
    await wait(()=>own(i,'dock')?.buildLeft===0)
    const [x,y]=await aim(page,own(i,'dock').id)
    const train=page.locator('button[data-unit="warRaft"]')
    for(const dy of [0,34,60,-28]){
      await page.mouse.click(x,y+dy)
      await page.waitForTimeout(300)
      if(await train.isVisible())break
    }
    await snap(page,'dock-'+i)
    const button=page.locator('button[data-unit="warRaft"]')
    await button.waitFor({timeout:5000})
    assert.match(await button.textContent(),i?/War raft/i:/Kriegsfloß/)
    await button.click()
    await wait(()=>own(i,'dock')?.queue[0]?.kind==='warRaft')
    await snap(page,'training-'+i)
    await wait(()=>own(i,'boat')?.warRaft)
    if(refit){
      const upgrade=page.locator('button[data-unit="frigateRefit"]')
      assert.equal(await upgrade.getAttribute('data-frigate-level'),'1')
      await upgrade.click()
      await wait(()=>own(i,'dock')?.queue[0]?.kind==='frigateRefit')
      await page.locator('[data-job="frigateRefit"]').waitFor()
      await snap(page,'refit-'+i)
      await wait(()=>own(i,'boat')?.frigateLevel===1)
      assert.equal(own(i,'boat').hp,240)
      await page.locator('button[data-unit="warRaft"][data-frigate-level="1"]').waitFor()
    }
  }))
  const [page]=pages
  const attacker=own(0,'boat'),enemy=own(1,'boat')
  await page.bringToFront()
  await page.waitForTimeout(600)
  await page.mouse.click(...await aim(page,attacker.id))
  await snap(page,'selected')
  assert.equal(await page.locator('#relief').getAttribute('data-kind'),refit?'frigate-1':'warRaft')
  await page.mouse.click(...await aim(page,enemy.id),{button:'right'})
  await wait(()=>own(1,'boat')?.hp<enemy.hp)
  await snap(page,'fight')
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
  console.log(browser.version(),states[0].settings.profile,'FPS',fps.toFixed(1))
  await snap(page,'broadside')
  const tick=states[1].tick
  await pages[1].reload()
  await pages[1].locator('#status').getByText(/online/).waitFor()
  await wait(()=>states[1].tick>tick&&(!own(1,'boat')||own(1,'boat').id===enemy.id))
  await wait(()=>!own(1,'boat'))
  await page.waitForFunction(id=>!!window.wreckName(id),enemy.id,{timeout:5000})
  assert.equal(await page.evaluate(id=>window.wreckName(id),enemy.id),refit?'frigate-wreck-1':'war-raft-wreck')
  await snap(page,'victory')
  assert.deepEqual(errors,[])
  console.log('Sunk',enemy.id,'at',states[1].tick)
}finally{await browser.close()}
