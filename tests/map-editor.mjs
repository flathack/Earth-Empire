import {launch} from '../tools/bench/launch.js'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const browser=await launch(process.env.GPU?'hardware':'software')
const base=process.env.EARTH_URL||'http://127.0.0.1:8080'
try{
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  await page.goto(base+'/?lang=de')
  await page.click('#open-editor')
  await page.waitForSelector('[name=title]')
  assert.equal(await page.innerText('h1'),'Karteneditor')
  await page.click('#fresh')
  assert.equal(await page.locator('#chapter option').count(),1)
  await page.fill('[name=title]','Der Birkenhain')
  await page.selectOption('#tool','tree')
  await page.locator('#terrain').click({position:{x:218,y:430}})
  await page.waitForSelector('#fields article')
  assert.equal(await page.locator('#fields article').count(),1)
  await page.click('#save')
  assert.equal(await page.innerText('#status'),'Im Browser gespeichert.')
  await page.reload()
  await page.waitForSelector('[name=title]')
  assert.equal(await page.inputValue('[name=title]'),'Der Birkenhain')
  await page.click('#language')
  assert.equal(await page.innerText('h1'),'Map editor')
  assert.equal(await page.innerText('#fresh'),'New scenario')
  await mkdir('build/scenarios',{recursive:true})
  await page.screenshot({path:'build/scenarios/new-map.jpg'})
  await page.click('#play')
  await page.waitForSelector('#mission-title')
  assert.match(await page.innerText('#mission-title'),/Der Birkenhain/)
  assert.deepEqual(errors,[])
  console.log('Created, saved, reopened and played a scenario from the map editor')
}finally{await browser.close()}
