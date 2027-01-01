import {launch} from '../tools/bench/launch.js'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const browser=await launch(process.env.GPU?'hardware':'software')
const base=process.env.EARTH_URL??'http://127.0.0.1:8080'
try{
  const page=await browser.newPage({viewport:{width:1600,height:900}})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  await page.goto(base+'/planet.html?seed=42&profile=AoC&startEpoch=3&endEpoch=3&stock=deathmatch&speed=2&moraleMode=standard')
  await page.waitForSelector('#lobby[open]')
  assert.equal(await page.inputValue('[name=moraleMode]'),'standard')
  await page.click('#lobby button[type=submit]')
  await page.waitForSelector('#contacts .selected')
  await mkdir('build/globe-hud',{recursive:true})
  const house=page.locator('[data-build=House]')
  assert.match(await house.getAttribute('title'),/Wohnhaus.*50 Holz.*40 Stein/)
  await house.click()
  await page.keyboard.press('Period')
  const box=await page.locator('#localMap').boundingBox()
  // Town is 0.5 m west and 7 m north of the first citizen. Build in
  // the north-west corner of its morale square, between grove and berries.
  const x=box.x+box.width*(.5-9/80),y=box.y+box.height*(.5-15/80)
  await page.mouse.move(x,y)
  await page.screenshot({path:'build/globe-hud/house-preview.jpg'})
  await page.mouse.click(x,y)
  await page.waitForSelector('#contacts .site[data-kind=House]')
  await page.waitForSelector('[data-facility=House]:visible',{timeout:60000})
  await page.click('[data-facility=TownCentre]')
  await page.waitForSelector('#morale:visible')
  assert.equal(await page.innerText('#morale'),'Moral 1')
  await page.click('[data-facility=House]')
  assert.equal(await page.getAttribute('#health','max'),'500')
  assert.ok(await page.isHidden('#training'))
  await page.screenshot({path:'build/globe-hud/house.jpg'})
  await page.click('#saveMatch')
  await page.waitForFunction(()=>document.querySelector('#notice').textContent.includes('Gespeichert'))
  await page.reload()
  await page.click('[data-facility=TownCentre]')
  assert.equal(new URL(page.url()).searchParams.get('moraleMode'),'standard')
  assert.equal(await page.innerText('#morale'),'Moral 1')
  page.once('dialog',d=>d.accept())
  await page.click('#resign')
  await page.getByText('Niederlage',{exact:true}).waitFor()
  assert.deepEqual(errors,[])
  console.log('House preview, construction, town morale, selection and saved session passed')
}finally{await browser.close()}
