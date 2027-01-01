import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir='build/planet-atlas',origin=process.env.EARTH_URL??'http://127.0.0.1:8080'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const errors=[]
const viewport={width:1920,height:1080}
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
const shot=(p,name)=>p.screenshot({path:dir+'/materials-'+name+'.jpg',quality:94})
// Orbit damping and follow interpolation run per frame, even on slower GPUs.
async function settle(page){
  await page.evaluate(async()=>{
    for(let i=0;i<180;i++)await new Promise(r=>requestAnimationFrame(r))
  })
}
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
  const canvas=await view(owner)
  for(const name of ['camp','grove','horizon','citizen']){
    if(name==='grove')await canvas.press('g')
    if(name==='horizon'){
      await canvas.press('Home')
      await owner.mouse.move(900,600)
      await owner.mouse.down()
      await owner.mouse.move(900,523)
      await owner.mouse.up()
    }
    await settle(owner)
    if(name==='citizen'){
      await owner.click('#followWorker')
      await settle(owner)
    }
    await shot(owner,name)
    console.log(name,await timing(owner))
  }
  assert.deepEqual(errors,[])
}
try{await run()}finally{await browser.close()}
