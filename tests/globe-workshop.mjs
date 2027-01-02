// Siege workshop on the globe: menu, construction, training, model, firing
// and saved session (#621).
import {launch} from '../tools/bench/launch.js'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const browser=await launch(process.env.GPU?'hardware':'software')
const base=process.env.EARTH_URL??'http://127.0.0.1:8080'
const errors=[]
async function open(query){
  const page=await browser.newPage({viewport:{width:1600,height:900}})
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',msg=>{if(msg.type()==='warning'&&msg.text().startsWith('Globe models'))errors.push(msg.text())})
  await page.addInitScript(()=>{
    const WS=window.WebSocket
    window.WebSocket=class extends WS{set onmessage(f){super.onmessage=e=>{
      const m=JSON.parse(e.data)
      if(m.entities)window.latest=m
      f(e)
    }}}
  })
  await page.goto(base+'/planet.html?seed=42&profile=AoC&stock=deathmatch&speed=2&'+query+'#solo')
  await page.waitForSelector('#contacts .selected')
  return page
}
try{
  await mkdir('build/globe-hud',{recursive:true})
  const page=await open('startEpoch=6&endEpoch=6&lang=de')
  await page.evaluate(()=>document.querySelector('#solo-cheats').open=true)
  await page.getByText(/Schnellbau/).first().click()
  await page.evaluate(()=>document.querySelector('#solo-cheats').open=false)
  assert.match(await page.getAttribute('[data-build=Workshop]','title'),/Belagerungswerkstatt.*275 Holz/)
  const map=await page.locator('#localMap').boundingBox()
  for(const [dx,dy] of [[-.18,-.2],[.2,-.2],[-.25,.1],[.25,.12],[0,-.3]]){
    if(await page.inputValue('#action')!=='Workshop')await page.click('[data-build=Workshop]')
    const x=map.x+map.width*(.5+dx),y=map.y+map.height*(.5+dy)
    await page.mouse.move(x,y)
    await page.mouse.click(x,y)
    try{
      await page.waitForSelector('#contacts .site[data-kind=Workshop]',{timeout:1500})
      break
    }catch{}
  }
  await page.waitForSelector('[data-facility=Workshop]:visible',{timeout:40000})
  await page.keyboard.press('x')
  await page.waitForSelector('[data-facility=Workshop][aria-pressed=true]')
  assert.equal(await page.getAttribute('#health','max'),'1250')
  const button=unit=>page.locator('[data-unit='+unit+']:visible')
  assert.match(await button('trebuchet').getAttribute('aria-label'),/Tribok · 150 Gold \+ 150 Holz/)
  assert.match(await button('ballista').getAttribute('aria-label'),/Balliste · 160 Gold \+ 160 Holz/)
  assert.equal(await page.locator('#recruits [data-unit=clubman]:visible').count(),0)
  for(const unit of ['heavy-ram','trebuchet','ballista'])await button(unit).click()
  await page.screenshot({path:'build/globe-hud/workshop.jpg'})
  await page.waitForFunction(()=>[287,105,144].every(id=>latest.entities.some(e=>e.owner===0&&e.troop===id)),null,{timeout:90000})
  const gun=await page.evaluate(()=>latest.entities.find(e=>e.troop===105&&e.owner===0).id)
  await page.locator('#unit').selectOption(String(gun))
  assert.match(await page.locator('#unit option:checked').innerText(),/Tribok/)
  await page.click('#focus').catch(()=>{})
  await page.waitForTimeout(1200)
  await page.screenshot({path:'build/globe-hud/trebuchet.jpg'})
  await page.click('#saveMatch')
  await page.waitForFunction(()=>document.querySelector('#notice').textContent.includes('Gespeichert'))
  await page.reload()
  await page.waitForSelector('[data-facility=Workshop]:visible')
  page.once('dialog',d=>d.accept())
  await page.click('#resign')
  await page.getByText('Niederlage',{exact:true}).waitFor()
  await page.close()

  const english=await open('startEpoch=10&endEpoch=10&lang=en')
  assert.match(await english.getAttribute('[data-build=Workshop]','title'),/Siege Workshop.*275 wood/i)
  assert.deepEqual(errors,[])
  console.log('Siege workshop: menu, construction, machines, saved session and both languages passed')
}finally{await browser.close()}
