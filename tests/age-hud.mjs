import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {checkAgeProgress} from './helpers/age-progress.js'
const dir='build/hud'
await mkdir(dir,{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
async function check(profile,lang,start,expected){
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  const errors=[],orders=[]
  page.on('websocket',socket=>socket.on('framesent',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.type==='command')orders.push(packet.cmd.type)
  }))
  page.setDefaultTimeout(45000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.type==='error')errors.push(packet.message)
  }))
  const age=page.locator('[data-command=advance]')
  const queue=page.locator('#production-queue [data-job=advance]')
  const snap=id=>page.screenshot({path:dir+'/'+profile+'-age-'+id+'.jpg',quality:92})
  try{
    await page.goto(origin+'/?room=age-'+profile+'-'+Date.now()+'&profile='+profile+'&lang='+lang+'&startEpoch='+start+'&stock=deathmatch')
    await age.waitFor()
    assert.ok(await age.isDisabled())
    assert.match(await age.textContent(),/1\/2/)
    assert.match(await age.getAttribute('title'),lang==='de'?/fertige Kasernen/:/completed barracks/)
    assert.match(await age.getAttribute('title'),/ · N$/)
    await page.keyboard.press('n')
    await page.keyboard.press('k')
    await age.hover()
    await snap('locked')
    assert.deepEqual(orders,[])
    await page.mouse.move(510,330)
    await page.mouse.down()
    await page.mouse.move(650,398,{steps:3})
    await page.mouse.up()
    await page.click('[data-command=barracks]')
    await page.locator('#map').click({position:{x:45,y:103}})
    await page.waitForTimeout(500)
    await page.mouse.click(640,400)
    await page.locator('#world').focus()
    await page.evaluate(()=>document.activeElement.blur())
    await page.keyboard.press('Space')
    await page.locator('[data-command=advance]:enabled').waitFor()
    assert.match(await age.textContent(),/2\/2/)
    await page.keyboard.press('n')
    await queue.waitFor()
    assert.match(await age.getAttribute('title'),lang==='de'?/Bereits in Auftrag/:/Already queued/)
    assert.match(await page.textContent('#cancelJob'),/ · K$/)
    await page.keyboard.press('n')
    await page.keyboard.press('k')
    await queue.waitFor({state:'detached'})
    await page.waitForSelector('#age-progress',{state:'hidden'})
    await age.click()
    await queue.waitFor()
    await checkAgeProgress(page,expected)
    await page.click('#game-time')
    await page.locator('#game-time').getByText(/^\d+(\.\d+)? FPS$/).waitFor()
    await age.hover()
    const fps=await page.textContent('#game-time')
    await snap('active')
    await page.locator('#age').getByText(expected,{exact:true}).waitFor()
    await queue.waitFor({state:'detached'})
    if(profile==='AoC')assert.equal(await age.count(),0)
    else assert.match(await age.textContent(),/2\/4/)
    await page.keyboard.press('n')
    await page.keyboard.press('k')
    await page.waitForTimeout(150)
    assert(await page.isHidden('#age-progress'))
    assert.deepEqual(orders,['build','advance','cancel','advance'])
    assert.deepEqual(errors,[])
    console.log(profile,expected,fps,'construction, cancellation, restart and completion passed')
  }catch(error){await snap('failure');console.error(errors);throw error}
  finally{await page.close()}
}
try{
  if(!process.env.PROFILE||process.env.PROFILE==='EE')await check('EE','de',3,'Bronzezeit')
  if(!process.env.PROFILE||process.env.PROFILE==='AoC')await check('AoC','en',14,'Space Age')
}finally{await browser.close()}
