// Hospital on the globe: shared tables, menu, construction, research, healing
// hint, model and saved session (#621).
import {launch} from '../tools/bench/launch.js'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {medicalResearch} from '../web/medicine.js'
import {buildings} from '../web/construction.js'

const browser=await launch(process.env.GPU?'hardware':'software')
const base=process.env.EARTH_URL??'http://127.0.0.1:8080'
const errors=[]
async function open(query){
  const page=await browser.newPage({viewport:{width:1600,height:900}})
  page.on('pageerror',err=>errors.push(err.message))
  await page.addInitScript(()=>{
    const WS=window.WebSocket
    window.WebSocket=class extends WS{set onmessage(f){super.onmessage=e=>{
      const m=JSON.parse(e.data)
      if(m.rejected)window.refused=m.rejected
      if(m.buildings)window.setup=m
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
  const page=await open('startEpoch=5&endEpoch=5&lang=de')
  const setup=await page.evaluate(()=>window.setup)
  const site=setup.buildings.find(row=>row.kind==='Hospital')
  const {ticks,wood,stone}=buildings.hospital
  assert.deepEqual([site.ticks,site.cost.wood,site.cost.stone,site.from],[ticks,wood,stone,3])
  const filled=price=>Object.fromEntries(Object.entries(price).filter(([,n])=>n))
  const named=new Map(setup.techs.map(t=>[t.id,t.key]))
  assert.deepEqual(
    setup.techs.filter(t=>t.site==='Hospital').map(t=>({id:t.key,de:t.de,en:t.en,epoch:t.epoch,ticks:t.ticks,
      requires:named.get(t.requires),price:filled({food:t.food,wood:t.wood,gold:t.gold})})),
    medicalResearch.map(({id,de,en,epoch,ticks,requires,price})=>({id,de,en,epoch,ticks,requires,price:{...price}})))

  await page.evaluate(()=>document.querySelector('#solo-cheats').open=true)
  await page.getByText(/Schnellbau/).first().click()
  await page.evaluate(()=>document.querySelector('#solo-cheats').open=false)
  assert.match(await page.getAttribute('[data-build=Hospital]','title'),/Hospital.*250 Holz.*100 Stein/)
  const map=await page.locator('#localMap').boundingBox()
  for(const [dx,dy] of [[-.18,-.2],[.2,-.2],[-.25,.1],[.25,.12],[0,-.3]]){
    if(await page.inputValue('#action')!=='Hospital')await page.click('[data-build=Hospital]')
    const x=map.x+map.width*(.5+dx),y=map.y+map.height*(.5+dy)
    await page.mouse.move(x,y)
    await page.mouse.click(x,y)
    try{
      await page.waitForSelector('#contacts .site[data-kind=Hospital]',{timeout:1500})
      break
    }catch{}
  }
  await page.waitForSelector('[data-facility=Hospital]:visible',{timeout:40000})
  await page.keyboard.press('o')
  await page.waitForSelector('[data-facility=Hospital][aria-pressed=true]')
  // The pulley of age four already strengthened every wall.
  assert.equal(await page.getAttribute('#health','max'),'1500')
  // Age five starts with the first step of Resilience and Patient care.
  await page.mouse.move(5,450)
  await page.waitForFunction(()=>/bis 9 m · \+3 TP/.test(document.querySelector('#tip').textContent))
  const tip=await page.innerText('#tip')
  assert.equal(await page.locator('#rallyTools').isVisible(),false)
  const label=name=>page.locator('#research button[aria-label^="'+name+'"]')
  assert.match(await label('Widerstandskraft 2').getAttribute('aria-label'),/Bürger: 85 TP, Angriff 10 · 150 Nahrung \+ 50 Holz/)
  assert.match(await label('Ausdauer 1').getAttribute('aria-label'),/\+5 % Tempo/)
  const capacity=await page.evaluate(()=>latest.population?.capacity)
  const before=await page.evaluate(()=>latest.player.stock)
  await label('Hygiene 1').click()
  await page.waitForSelector('#jobs button')
  await page.screenshot({path:'build/globe-hud/hospital.jpg'})
  await page.waitForFunction(()=>latest.player.economy.some(id=>setup.techs.find(t=>t.id===id).key==='population1'),null,{timeout:60000})
  const after=await page.evaluate(()=>latest.player.stock)
  assert.ok(before.gold-after.gold>=150)
  if(capacity!==undefined)assert.equal(await page.evaluate(()=>latest.population.capacity),capacity+5)
  await label('Hygiene 1').waitFor({state:'detached'})
  await page.click('#saveMatch')
  await page.waitForFunction(()=>document.querySelector('#notice').textContent.includes('Gespeichert'))
  await page.reload()
  await page.waitForSelector('[data-facility=Hospital]:visible')
  assert.ok(await page.evaluate(()=>latest.player.medicine))
  page.once('dialog',d=>d.accept())
  await page.click('#resign')
  await page.getByText('Niederlage',{exact:true}).waitFor()
  await page.close()

  const english=await open('startEpoch=3&endEpoch=3&lang=en')
  assert.match(await english.getAttribute('[data-build=Hospital]','title'),/Hospital.*250 wood.*100 stone/i)
  assert.equal(await english.evaluate(()=>window.refused),undefined)
  assert.deepEqual(errors,[])
  console.log('Hospital on the globe: shared tables, construction, research, saved session and both languages passed. '+tip)
}finally{await browser.close()}
