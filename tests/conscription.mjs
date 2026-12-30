import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'

const root=process.env.EARTH_URL||'http://127.0.0.1:8080'
const dir='build/conscription'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const page=await browser.newPage({viewport:{width:1920,height:1080}})
page.setDefaultTimeout(10000)
const errors=[]
let game
page.on('pageerror',err=>errors.push(err.message))
page.on('dialog',d=>d.accept())
page.on('websocket',s=>s.on('framereceived',({payload})=>{
  const msg=JSON.parse(payload[0]===31?gunzipSync(payload):payload)
  if(msg.type==='error')errors.push(msg.message)
  if(msg.type==='state')game=msg.game
}))
const shot=name=>page.screenshot({path:dir+'/'+name+'.jpg',quality:92})
async function wait(test){
  const end=Date.now()+10000
  while(!test()){
    assert.deepEqual(errors,[])
    if(Date.now()>end)throw Error('Timeout '+test)
    await page.waitForTimeout(100)
  }
}
try{
  await page.goto(root+'/editor.html')
  await page.locator('[name=title]').waitFor()
  await page.locator('#file').setInputFiles('docs/szenarien/aufgebot.json')
  await page.locator('#status').getByText(/Import geprüft/).waitFor()
  assert.ok(await page.locator('[name=profile]').isDisabled())
  assert.ok(await page.locator('[name=age]').isDisabled())
  assert.equal(await page.locator('[name=gold]').first().inputValue(),'50')
  await page.locator('#tabs button').nth(2).click()
  assert.equal(await page.locator('article button').count(),0)
  await page.locator('#tabs button').nth(3).click()
  assert.equal(await page.locator('[name=when]').first().inputValue(),'soldiers')
  await page.click('#play')
  await wait(()=>game?.mission?.consul)
  await page.waitForTimeout(1600)
  await page.mouse.click(994,461)
  await page.click('#conscript')
  await page.keyboard.press('Escape')
  await page.click('#conscript')
  await page.mouse.click(823,484)
  await wait(()=>game.players[0].gold===25)
  await page.waitForTimeout(350)
  await shot('pilum')
  await page.reload()
  await page.locator('#world').waitFor()
  await page.waitForTimeout(1700)
  await page.mouse.click(994,461)
  await page.click('#conscript')
  await page.mouse.click(865,467)
  await wait(()=>game.winner===0)
  assert.equal(game.players[0].gold,0)
  assert.equal(game.entities.filter(e=>e.owner===0&&e.unit==='pilum').length,2)
  assert.deepEqual(errors,[])
  await shot('victory')
  console.log('AoC solo',game.tick,game.winner,browser.version())
}catch(error){
  await shot('failure')
  console.error(errors,game?.tick,game?.players[0]?.gold)
  throw error
}finally{await browser.close()}
