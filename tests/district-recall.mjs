import {chromium} from 'playwright'
import assert from 'node:assert/strict'

// Short CI route. The longer GPU benchmark lives in district-travel.mjs.
const scout=Number(process.env.SCOUT??1)
assert.ok(Number.isInteger(scout)&&scout>=1&&scout<=4)
const origin=process.env.EARTH_URL??'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const errors=[]
async function open(url){
  const page=await browser.newPage({viewport:{width:1440,height:1000}})
  const frames=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('websocket',s=>s.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload)
    if(!packet.workers)return
    if(JSON.stringify(packet.worker)!==JSON.stringify(packet.workers[0]))errors.push('unstable worker ID')
    if(packet.workers.some((w,i)=>i!==scout-1&&w.tick!==0))errors.push('wrong citizen moved')
    frames.push(packet.workers[scout-1])
  }))
  await page.goto(url)
  return {page,frames}
}
try{
  const owner=await open(origin+'/planet.html?seed=2&atlas=1&body=1&radius=384&seats=8')
  const {page,frames}=owner
  for(let i=0;i<8;i++)await page.click('#camp')
  await page.click('#plan')
  await page.waitForSelector('#timber[data-phase=Idle]')
  const watcher=await open(await page.getAttribute('#observe','href'))
  await watcher.page.waitForSelector('#timber[data-phase=Idle]')
  assert.ok(await watcher.page.isHidden('#expedition'))
  await page.selectOption('#crew',String(scout-1))
  await page.click('#expedition')
  const globe=page.locator('#destination #world')
  await globe.waitFor()
  const b=await globe.boundingBox(),angle=42/384
  const pixels=b.height*.5*Math.sin(angle)/((1.78-Math.cos(angle))*Math.tan(19*Math.PI/180))
  await globe.click({position:{x:b.width/2,y:b.height/2-pixels}})
  await page.waitForSelector('#timber[data-phase=Travelling]')
  for(const client of [owner,watcher]){
    await client.page.waitForSelector('#timber[data-phase=Travelling][data-citizen="'+scout+'"]')
    assert.ok(await client.page.isEnabled('#crew'))
  }
  const map=page.locator('#siteMap'),box=await map.boundingBox()
  await map.click({position:{x:box.width*.5,y:box.height*(.5+26/64)}})
  await watcher.page.locator('#verdict').getByText(/Gebaut 1/).waitFor()
  if(process.env.GPU){
    for(let i=0;i<2;i++){
      await watcher.page.click('#view3d')
      await watcher.page.waitForSelector('#village[data-citizen="'+scout+'"][data-following=true][data-phase=Travelling]')
      await watcher.page.click('#view3d')
      await watcher.page.waitForSelector('#siteMap')
    }
  }
  await page.waitForFunction(()=>+document.querySelector('#timber').dataset.tick>=50)
  assert.ok(await watcher.page.isHidden('#recall'))
  await page.click('#recall')
  await watcher.page.waitForSelector('#timber[data-phase=Recalling]')
  for(const client of [owner,watcher]){
    await client.page.waitForSelector('#timber[data-phase=Idle]')
    const returned=client.frames.at(-1)
    assert.ok(Math.hypot(returned.at[0]+6-1.3*(scout-1),returned.at[1]+7)<1e-6)
    assert.equal(returned.journey,null)
    assert.equal(await client.page.inputValue('#crew'),String(scout-1))
    assert.ok(await client.page.isEnabled('#crew'))
    assert.equal(client.frames.some(w=>w.phase==='Stationed'),false)
  }
  assert.deepEqual(frames.at(-1),watcher.frames.at(-1))
  assert.deepEqual(errors,[])
  console.log('Atlas click, new house, mid-route recall and spectator passed',frames.at(-1).tick)
}finally{await browser.close()}
