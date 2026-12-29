import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--enable-unsafe-swiftshader','--disable-gpu-compositing']})
try{
  const page=await browser.newPage({viewport:{width:1152,height:720}})
  const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
  const room='options-'+Date.now()
  const states=[],errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('websocket',ws=>ws.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.type==='state')states.push(packet.game.settings)
    if(packet.type==='error')errors.push(packet.message)
  }))
  await page.goto(origin+'/?room='+room+'&lite=1')
  await page.locator('#status').getByText(/online/).waitFor()
  await page.locator('#room').click()
  await page.locator('[name=speed]').selectOption('2')
  await page.locator('#solo').click()
  await page.getByText('Einzelspieler · gegen Computer').waitFor()
  assert.equal(states.at(-1).speed,2)
  await page.locator('#room').click()
  await page.locator('[name=room]').fill(room+'-lobby')
  await page.locator('[name=lobby]').check()
  await page.locator('[name=lockTeams]').check()
  await page.locator('[name=lockObservers]').check()
  assert.ok(await page.locator('[name=observe]').isDisabled())
  await page.locator('#lobby button[type=submit]').click()
  await page.locator('#waiting').waitFor()
  assert.equal(states.at(-1).speed,undefined)
  assert.ok(states.at(-1).lockTeams&&states.at(-1).lockObservers)
  assert.ok(await page.locator('#team').isDisabled())
  assert.ok(await page.locator('#observe').isDisabled())
  assert.deepEqual(errors,[])
  console.log('Solo speed, team and observer locks verified in Chromium')
}finally{await browser.close()}
