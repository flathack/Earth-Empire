import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const origin=process.env.EARTH_URL??'http://127.0.0.1:8080'
const dir='build/planet-atlas'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const errors=[]
async function open(viewport,touch=false){
  const page=await browser.newPage({viewport,hasTouch:touch})
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  return page
}
try{
  const page=await open({width:1440,height:900})
  await page.goto(origin+'/atlas.html?seed=42&atlas=1&kind=3&size=9&seats=2')
  await page.locator('#globe').click()
  const status=page.locator('#result')
  await status.getByText(/Startpunkt/).waitFor()
  assert.equal(await page.inputValue('#seed'),'42')
  assert.match(await page.textContent('#surface'),/52,71/)
  const click=async(x,y,re)=>{
    await page.mouse.click(x,y)
    assert.match(await status.textContent(),re)
  }
  await click(750,500,/Wassertiefe/)
  await click(880,450,/Höhe/)
  await click(805,440,/Ziel erreicht/)
  await click(880,450,/Höhe/)
  await click(750,500,/Küste erreicht/)
  await page.screenshot({path:dir+'/coast.png'})
  const canvas=page.locator('#world')
  const before=await canvas.screenshot()
  await page.mouse.move(900,480)
  await page.mouse.down()
  await page.mouse.move(950,340,{steps:10})
  await page.mouse.up()
  assert.ok(!(await canvas.screenshot()).equals(before))
  if(process.env.GPU){
    const sample=await page.evaluate(async()=>{
      const canvas=document.querySelector('canvas')
      const next=()=>new Promise(resolve=>requestAnimationFrame(resolve))
      const start=await next()
      let end=start
      for(let i=0;i<120;i++){
        canvas.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight'}))
        end=await next()
      }
      return {fps:+(120000/(end-start)).toFixed(1),width:canvas.width,height:canvas.height}
    })
    console.log('Rotation',sample)
  }
  await page.locator('#reset').click()
  assert.equal(await page.inputValue('#seats'),'2')
  for(const n of [1,2,1]){
    await page.click('#camp')
    assert.equal(await status.textContent(),'Startplatz '+n+' / 2 · Trockene Fläche 256 m × 256 m')
    await canvas.press('Enter')
    assert.match(await status.textContent(),/^Höhe/)
  }
  await page.selectOption('#seats','8')
  await page.selectOption('#body','1')
  await page.click('#apply')
  assert.equal(await page.inputValue('#radius'),'384')
  assert.match(await page.textContent('#surface'),/1,85/)
  await page.click('#lang')
  await page.getByText('Planet atlas',{exact:true}).waitFor()
  assert.equal(await page.inputValue('#body'),'1')
  assert.equal(await page.inputValue('#seats'),'8')
  for(let n=1;n<=8;n++){
    await page.click('#camp')
    assert.equal(await status.textContent(),'Starting site '+n+' / 8 · Dry area 64 m × 64 m')
  }
  await page.screenshot({path:dir+'/camp.png'})
  await page.click('#back')
  await page.locator('#globe').waitFor()
  assert.equal(await page.inputValue('[name=size]'),'9')
  assert.equal(await page.inputValue('[name=kind]'),'3')
  const mobile=await open({width:390,height:844},true)
  await mobile.goto(origin+'/planet.html?seed=42&atlas=1&lang=en')
  await mobile.locator('#result').getByText(/starting point/).waitFor()
  assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await mobile.locator('#world').tap()
  assert.match(await mobile.textContent('#result'),/Altitude/)
  await mobile.screenshot({path:dir+'/mobile.png',fullPage:true})
  assert.deepEqual(errors,[])
  console.log('Planet preview, picking, coastal stop, rotation, moon, language, return and touch passed')
}finally{await browser.close()}
