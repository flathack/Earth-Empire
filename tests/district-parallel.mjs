import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const origin=process.env.EARTH_URL??'http://127.0.0.1:8080'
const patrol=!!process.env.PATROL
const scout=patrol?0:3
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const errors=[]
const profiles=[]
let destination
async function open(url){
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  const frames=[]
  profiles.push(frames)
  page.on('websocket',s=>s.on('framesent',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.destination)destination=packet.destination
  }))
  page.on('pageerror',e=>errors.push(e.message))
  page.on('websocket',s=>s.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.rejected)errors.push('Order rejected')
    if(packet.workers)frames.push(packet.workers)
  }))
  await page.goto(url)
  return {page,frames}
}
try{
  const owner=await open(origin+'/planet.html?seed=2&atlas=1&body=1&radius=384&seats=8')
  const {page}=owner
  for(let i=0;i<8;i++)await page.click('#camp')
  await page.click('#plan')
  await page.waitForSelector('#timber[data-phase=Idle]')
  const watcher=await open(await page.getAttribute('#observe','href'))
  await watcher.page.waitForSelector('#timber[data-phase=Idle]')
  for(let i=0;i<4;i++){
    if(i===scout)continue
    await page.selectOption('#crew',String(i))
    await page.click('#logging')
    await page.waitForSelector('#timber[data-phase=Outbound]')
  }
  await page.selectOption('#crew',String(scout))
  assert.ok(await page.isEnabled('#expedition'))
  assert.ok(await page.isEnabled('#north'))
  if(patrol){await page.click('#view3d');await page.click('#north')}
  else{
    await page.click('#expedition')
    const globe=page.locator('#destination #world')
    await globe.waitFor()
    const b=await globe.boundingBox(),angle=42/384
    const pixels=b.height*.5*Math.sin(angle)/((1.78-Math.cos(angle))*Math.tan(19*Math.PI/180))
    await globe.click({position:{x:b.width/2,y:b.height/2-pixels}})
  }
  for(const client of [owner,watcher]){
    const p=client.page
    await p.waitForSelector('#timber[data-citizen="'+(scout+1)+'"]:not([data-phase=Idle])',{state:'attached'})
    assert.ok(await p.isEnabled('#crew'))
    if(process.env.GPU&&(!patrol||p!==page))await p.click('#view3d')
  }
  for(const client of [owner,watcher]){
    await client.page.waitForFunction(()=>+document.querySelector('#timber').dataset.wood>=10,null,{timeout:45000})
    assert.match(await client.page.textContent('#timber'),/Holz im Lager|Wood stored/)
    assert.ok(await client.page.isEnabled('#crew'))
  }
  if(process.env.GPU){
    await mkdir('build/planet-atlas',{recursive:true})
    await page.screenshot({path:'build/planet-atlas/parallel-'+(patrol?'patrol':'travel')+'.jpg',quality:92})
  }
  if(!patrol){
    await page.waitForSelector('#timber[data-phase=Stationed]',{state:'attached'})
    await page.click('#recall')
  }
  for(const {page:p,frames} of [owner,watcher]){
    await p.waitForSelector('#timber[data-phase=Idle]',{state:'attached',timeout:45000})
    assert.ok(await p.isEnabled('#crew'))
    assert.equal(await p.inputValue('#crew'),String(scout))
    assert.ok(frames.some(group=>group[scout].phase!=='Idle'&&group[scout].wood>=10))
    for(const group of frames){
      assert.ok(group.every(w=>w.wood===group[0].wood&&String(w.stock)===String(group[0].stock)))
      assert.equal(group[0].stock.reduce((a,b)=>a+b)+group[0].wood+group.reduce((a,w)=>a+w.load,0),6000)
    }
  }
  const firstDelivery=client=>client.frames.find(group=>group[scout].wood>=10)
  assert.deepEqual(firstDelivery(owner),firstDelivery(watcher))
  assert.deepEqual(errors,[])
  console.log({scout:scout+1,patrol,delivery:firstDelivery(owner)[scout].phase,wood:owner.frames.at(-1)[0].wood})
}catch(error){
  console.error('Parallel orders',JSON.stringify({destination,errors,profiles:profiles.map(frames=>
    frames.at(-1)?.map(({phase,tick,at})=>({phase,tick,at}))) }))
  throw error
}finally{await browser.close()}
