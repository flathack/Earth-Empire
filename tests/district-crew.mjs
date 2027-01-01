import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir='build/planet-atlas',origin=process.env.EARTH_URL??'http://127.0.0.1:8080'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const errors=[]
async function open(url){
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  const frames=[]
  page.on('pageerror',err=>{errors.push(err.message);console.error(err.message)})
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('websocket',s=>s.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.workers)frames.push(packet.workers)
    if(packet.rejected)errors.push('Order rejected')
  }))
  await page.goto(url)
  return {page,frames}
}
const shot=(p,name)=>p.screenshot({path:dir+'/crew-'+name+'.jpg',quality:94})
try{
  const owner=await open(origin+'/planet.html?seed=42&atlas=1&body=0&radius=2048&seats=8')
  const p=owner.page
  await p.click('#camp')
  await p.click('#plan')
  await p.waitForSelector('#timber[data-phase=Idle]')
  const other=await open((await p.getAttribute('#observe','href')).replace('#watch','&lang=en#watch'))
  const pair=[owner,other]
  for(const {page} of pair){
    await page.waitForSelector('#timber[data-citizen="1"]')
    assert.equal(await page.locator('#crew option').count(),4)
  }
  assert.ok(await other.page.isHidden('#logging'))
  await other.page.selectOption('#crew','2')
  await p.click('#focusCamp')
  const map=p.locator('#siteMap')
  const {width,height}=await map.boundingBox()
  await map.click({position:{x:width*(.5-2.1/38),y:height*(.5-7/38)}})
  assert.equal(await p.inputValue('#crew'),'3')
  if(process.env.GPU){
    for(const {page} of pair){
      await page.click('#view3d')
      await page.waitForSelector('#village[data-trees="12"]:visible',{timeout:60000})
    }
  }
  await p.bringToFront()
  for(let i=0;i<4;i++){
    await p.selectOption('#crew',String(i))
    await p.click('#logging')
    await p.waitForSelector('#timber[data-phase=Outbound]',{timeout:4000})
  }
  assert.ok(await p.isDisabled('#expedition'))
  if(process.env.GPU){
    await p.click('#followWorker')
    await p.waitForSelector('#village[data-following=true][data-citizen="4"]')
    await p.waitForTimeout(1400)
    await shot(p,'follow')
    await p.click('#resetCamera')
    await p.waitForSelector('#village:not([data-carriers="0"])',{timeout:40000})
    await shot(p,'return')
  }
  for(const {page} of pair)await page.waitForFunction(()=>+document.getElementById('timber').dataset.wood>=40,null,{timeout:50000})
  for(let i=0;i<4;i++){
    await p.selectOption('#crew',String(i))
    await p.click('#stopWood')
  }
  for(const {page,frames} of pair){
    await page.waitForFunction(()=>[...document.querySelectorAll('#crew option')].every(o=>/Bereit|Idle/.test(o.textContent)))
    assert.ok(frames.some(group=>group.every(w=>w.phase!=='Idle')))
    for(let i=0;i<4;i++)assert.ok(frames.some(group=>group[i].load===10),'carrier '+i)
    for(const group of frames){
      assert.equal(group.length,4)
      assert.equal(group[0].stock.reduce((a,b)=>a+b)+group[0].wood+group.reduce((n,w)=>n+w.load,0),6000)
      for(const w of group)assert.equal(w.wood,group[0].wood)
    }
  }
  assert.deepEqual(owner.frames.at(-1),other.frames.at(-1))
  assert.equal(await other.page.inputValue('#crew'),'2')
  assert.ok(await other.page.isHidden('#stopWood'))
  assert.deepEqual(errors,[])
  console.log('Shared deliveries',owner.frames.at(-1).map(w=>[w.tick,w.wood,w.phase]))
}finally{await browser.close()}
