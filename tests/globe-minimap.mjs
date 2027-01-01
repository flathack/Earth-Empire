import assert from 'node:assert/strict'
import {launch} from '../tools/bench/launch.js'

const browser=await launch(process.env.GPU?'hardware':'software')
try{
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  const errors=[],orders=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('websocket',ws=>ws.on('framesent',({payload})=>orders.push(JSON.parse(payload))))
  await page.goto((process.env.EARTH_URL||'http://127.0.0.1:8080')+'/planet.html?seed=42&startEpoch=1#solo')
  await page.waitForSelector('#contacts .selected')
  const map=page.locator('#localMap'),width=page.locator('#mapScale')
  const direction=()=>page.evaluate(()=>{
    const centre=kind=>{
      const r=document.querySelector('#contacts .ally[data-kind='+kind+']').getBoundingClientRect()
      return [r.x+r.width/2,r.y+r.height/2]
    }
    const [x,y]=centre('TownCentre'),[u,v]=centre('Barracks')
    return Math.atan2(v-y,u-x)
  })
  const before=await direction()
  await page.focus('#world')
  await page.keyboard.down('q')
  await page.waitForTimeout(330)
  await page.keyboard.up('q')
  await page.waitForTimeout(250)
  const turned=await direction()
  assert.ok(Math.cos(turned-before)<.997)
  const box=await map.boundingBox()
  await page.mouse.click(box.x+box.width*.72,box.y+box.height*.68)
  assert.ok(Math.cos(await direction()-turned)>.999)
  await page.click('[data-facility=TownCentre]')
  assert.ok(Math.cos(await direction()-turned)>.999)
  await map.hover()
  await page.mouse.wheel(0,100)
  await page.waitForFunction(()=>document.querySelector('#mapScale').textContent==='160 m')
  await width.click()
  assert.equal(await width.innerText(),'80 m')
  await width.click()
  assert.match(await width.innerText(),/km$/)
  await page.mouse.click(box.x+4,box.y+4,{button:'right'})
  assert.equal(orders.length,1)
  await width.click()
  assert.equal(await width.innerText(),'80 m')
  assert.deepEqual(errors,[])
  console.log('Minimap preserves camera heading, scales to planet circumference and ignores off-disc clicks')
}finally{await browser.close()}
