import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir='build/planet-atlas',origin=process.env.EARTH_URL??'http://127.0.0.1:8080'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const errors=[]
const smoke=process.env.SMOKE==='1'
const viewport=smoke?{width:960,height:540}:{width:1920,height:1080}
async function open(url){
  const page=await browser.newPage({viewport})
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.goto(url)
  return page
}
async function view(page){
  await page.click('#view3d')
  await page.waitForSelector('#village[data-trees="12"]:visible',{timeout:60000})
  const canvas=page.locator('#village')
  assert.deepEqual(await canvas.evaluate(c=>[c.width,c.height]),[viewport.width,viewport.height])
  return canvas
}
const shot=(p,name)=>p.screenshot({path:dir+'/site-'+name+'.jpg',quality:94})
async function timing(p){
  return p.evaluate(async()=>{
    const times=[]
    let last
    for(let i=0;i<121;i++){
      const now=await new Promise(r=>requestAnimationFrame(r))
      if(i)times.push(now-last)
      last=now
    }
    const sorted=times.sort((a,b)=>a-b)
    return {fps:+(120000/times.reduce((a,b)=>a+b)).toFixed(1),medianMs:+sorted[59].toFixed(2),p95Ms:+sorted[113].toFixed(2)}
  })
}
async function run(){
  const owner=await open(origin+'/planet.html?seed=42&atlas=1&body=0&radius=2048&seats=8')
  await owner.click('#camp')
  await owner.click('#plan')
  await owner.waitForSelector('#timber[data-phase=Idle]')
  const box=await owner.locator('#siteMap').boundingBox()
  await owner.locator('#siteMap').click({position:{x:box.width*(.5-16/256),y:box.height*(.5-14/256)}})
  await owner.getByText('Gebaut 1',{exact:false}).waitFor({timeout:4000})
  const canvas=await view(owner)
  assert.equal(await canvas.getAttribute('data-buildings'),'1')
  if(smoke){
    await shot(owner,'software')
    await owner.click('#view3d')
    await owner.waitForSelector('#siteMap:visible')
    assert.deepEqual(errors,[])
    console.log('Software WebGL district and 2D switch passed')
    return
  }
  await shot(owner,'home')
  if(process.env.GPU)console.log('Full HD, idle, one view',await timing(owner))
  const before=await canvas.screenshot()
  await owner.mouse.move(900,600)
  await owner.mouse.down()
  await owner.mouse.move(1150,660,{steps:10})
  await owner.mouse.up()
  await owner.mouse.wheel(0,-195)
  assert.ok(!(await canvas.screenshot()).equals(before))
  await canvas.press('Home')
  const link=await owner.getAttribute('#observe','href')
  const spectator=await open(link.replace('#watch','&lang=en#watch'))
  const other=await view(spectator)
  assert.equal(await other.getAttribute('data-buildings'),'1')
  await canvas.press('g')
  await owner.waitForTimeout(600)
  await shot(owner,'grove')
  await owner.mouse.click(960,540,{button:'right'})
  await owner.waitForSelector('#village[data-phase=Outbound]',{timeout:5000})
  await owner.click('#followWorker')
  await spectator.click('#followWorker')
  await owner.waitForTimeout(750)
  await shot(owner,'walk')
  if(process.env.GPU)console.log('Full HD, walking, two views',await timing(owner))
  await owner.waitForSelector('#village[data-phase=Cutting]',{timeout:45000})
  await shot(owner,'cut')
  await spectator.waitForSelector('#village[data-phase=Returning][data-load="10"]',{timeout:15000})
  await spectator.waitForTimeout(600)
  await shot(spectator,'return')
  for(const p of [owner,spectator])await p.waitForSelector('#timber[data-wood="10"]')
  await owner.click('#view3d')
  await owner.waitForSelector('#siteMap:visible')
  await owner.click('#view3d')
  await owner.waitForSelector('#village:visible')
  await owner.click('#leave')
  await spectator.locator('#verdict').getByText(/Disconnected/).waitFor({state:'attached'})
  await spectator.click('#leave')
  await owner.click('#plan')
  await owner.waitForSelector('#timber[data-phase=Idle]')
  await view(owner)
  await owner.waitForSelector('#village[data-buildings="0"]')
  await owner.click('#leave')
  assert.deepEqual(errors,[])
  console.log('3D camera, tree picking, follow, harvest, spectator, 2D switch and clean reopen passed')
}
try{await run()}finally{await browser.close()}
