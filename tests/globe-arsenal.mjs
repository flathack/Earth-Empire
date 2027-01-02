// Archery range and stable on the globe: menu, construction, training,
// shortcuts, models and saved session (#641).
import {launch} from '../tools/bench/launch.js'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const browser=await launch(process.env.GPU?'hardware':'software')
const base=process.env.EARTH_URL??'http://127.0.0.1:8080'
try{
  const page=await browser.newPage({viewport:{width:1600,height:900}})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  await page.addInitScript(()=>{
    const WS=window.WebSocket
    window.WebSocket=class extends WS{set onmessage(f){super.onmessage=e=>{
      const m=JSON.parse(e.data)
      if(m.entities)window.latest=m
      f(e)
    }}}
  })
  await page.goto(base+'/planet.html?seed=42&profile=AoC&startEpoch=4&stock=deathmatch&speed=2')
  await page.waitForSelector('#lobby[open]')
  await page.click('#lobby button[type=submit]')
  await page.waitForSelector('#contacts .selected')
  await mkdir('build/globe-hud',{recursive:true})
  await page.evaluate(()=>document.querySelector('#solo-cheats').open=true)
  await page.getByText(/Schnellbau/).first().click()
  await page.evaluate(()=>document.querySelector('#solo-cheats').open=false)
  assert.match(await page.getAttribute('[data-build=Archery]','title'),/Bogenschießplatz.*225 Holz/)
  assert.match(await page.getAttribute('[data-build=Stable]','title'),/Stall.*225 Holz/)
  const map=await page.locator('#localMap').boundingBox()
  async function raise(kind,spots){
    for(const [dx,dy] of spots){
      if(await page.locator('[data-build='+kind+']').count()===0)await page.locator('#unit').selectOption(
        await page.evaluate(()=>String(latest.entities.find(e=>e.kind==='Villager'&&e.owner===0).id)))
      if(await page.inputValue('#action')!==kind)await page.click('[data-build='+kind+']')
      const x=map.x+map.width*(.5+dx),y=map.y+map.height*(.5+dy)
      await page.mouse.move(x,y)
      await page.mouse.click(x,y)
      try{
        await page.waitForSelector('#contacts .site[data-kind='+kind+']',{timeout:1500})
        break
      }catch{}
    }
    await page.waitForSelector('[data-facility='+kind+']:visible',{timeout:40000})
  }
  await raise('Archery',[[-.18,-.2],[.2,-.2],[-.25,.1],[.25,.12],[0,-.3]])
  await raise('Stable',[[.1,.25],[-.12,.22],[.28,-.05],[-.28,-.1],[.15,-.3]])
  for(const [key,kind,unit,name] of [['r','Archery','bowman',/Bogenschütze · 30 Gold \+ 40 Holz/],
    ['t','Stable','horseman',/Reiter · 60 Nahrung \+ 60 Gold.*2 Plätze/]]){
    await page.keyboard.press(key)
    await page.waitForSelector('[data-facility='+kind+'][aria-pressed=true]')
    assert.equal(await page.getAttribute('#health','max'),'1250')
    const button=page.locator('[data-unit='+unit+']:visible')
    assert.match(await button.getAttribute('aria-label'),name)
    assert.equal(await page.locator('#recruits [data-unit=clubman]:visible').count(),0)
    await button.click()
    await page.waitForSelector('#jobs button')
    await page.screenshot({path:'build/globe-hud/'+kind.toLowerCase()+'.jpg'})
  }
  await page.waitForFunction(()=>[10,136].every(id=>latest.entities.some(e=>e.owner===0&&e.troop===id)),null,{timeout:60000})
  const rider=await page.evaluate(()=>latest.entities.find(e=>e.troop===136&&e.owner===0).id)
  await page.locator('#unit').selectOption(String(rider))
  assert.match(await page.locator('#unit option:checked').innerText(),/Reiter/)
  assert.match(await page.innerText('#population'),/\d+\/\d+$/)
  await page.waitForTimeout(600)
  await page.screenshot({path:'build/globe-hud/rider.jpg'})
  await page.click('#saveMatch')
  await page.waitForFunction(()=>document.querySelector('#notice').textContent.includes('Gespeichert'))
  await page.reload()
  await page.waitForSelector('[data-facility=Stable]:visible')
  page.once('dialog',d=>d.accept())
  await page.click('#resign')
  await page.getByText('Niederlage',{exact:true}).waitFor()
  assert.deepEqual(errors,[])
  console.log('Archery range and stable: menu, construction, training, shortcuts and saved session passed')
}finally{await browser.close()}
