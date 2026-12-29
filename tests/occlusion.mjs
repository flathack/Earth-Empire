import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir='build/hud'
await mkdir(dir,{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const page=await browser.newPage({viewport:{width:1280,height:720}})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})
try{
  await page.goto(origin+'/?room=sight-'+Date.now()+'&lang=de')
  await page.locator('#idle').getByText(/4$/).waitFor()
  await page.mouse.move(640,360)
  await page.mouse.wheel(0,-1450)
  await page.waitForTimeout(1400)
  const button=page.locator('#sight-mode')
  for(const mode of ['auto','clear','solid']){
    assert.equal(await button.getAttribute('data-mode'),mode)
    await page.waitForTimeout(400)
    await page.screenshot({path:dir+'/sight-'+mode+'.jpg',quality:94})
    // At this zoom the gable covers the first citizen at chest height.
    await page.mouse.click(222,194)
    assert.equal(await page.locator("#name").textContent(),mode==="solid"?"Stadtzentrum":"Bürger")
    await button.click()
  }
  assert.equal(await button.getAttribute("data-mode"),"auto")
  await page.waitForTimeout(400)
  await page.mouse.click(222,194)
  assert.equal(await page.locator("#name").textContent(),"Bürger")
  assert.deepEqual(errors,[])
}finally{await browser.close()}
