// University on the globe: shared tables, menu, construction, research for
// sight and walls, model and saved session (#621).
import {launch} from '../tools/bench/launch.js'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {technologies} from '../web/research.js'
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
  const page=await open('startEpoch=4&endEpoch=4&lang=de')
  const setup=await page.evaluate(()=>window.setup)
  const site=setup.buildings.find(row=>row.kind==='University')
  const {ticks,wood,stone}=buildings.university
  assert.deepEqual([site.ticks,site.cost.wood,site.cost.stone,site.from],[ticks,wood,stone,3])
  const filled=price=>Object.fromEntries(Object.entries(price).filter(([,n])=>n))
  const named=new Map(setup.techs.map(t=>[t.id,t.key]))
  assert.deepEqual(
    setup.techs.filter(t=>t.site==='University'&&t.resource!=='Ward').map(t=>({id:t.key,de:t.de,en:t.en,epoch:t.epoch,ticks:t.ticks,
      requires:named.get(t.requires),price:filled({wood:t.wood,stone:t.stone,iron:t.iron})})),
    technologies.filter(t=>t.buildingSight||t.buildingHp)
      .map(({id,de,en,epoch,ticks,requires,price})=>({id,de,en,epoch,ticks,requires,price:{...price}})))

  await page.evaluate(()=>document.querySelector('#solo-cheats').open=true)
  await page.getByText(/Schnellbau/).first().click()
  await page.evaluate(()=>document.querySelector('#solo-cheats').open=false)
  assert.match(await page.getAttribute('[data-build=University]','title'),/Universität.*175 Holz.*50 Stein/)
  const map=await page.locator('#localMap').boundingBox()
  for(const [dx,dy] of [[-.18,-.2],[.2,-.2],[-.25,.1],[.25,.12],[0,-.3]]){
    if(await page.inputValue('#action')!=='University')await page.click('[data-build=University]')
    const x=map.x+map.width*(.5+dx),y=map.y+map.height*(.5+dy)
    await page.mouse.move(x,y)
    await page.mouse.click(x,y)
    try{
      await page.waitForSelector('#contacts .site[data-kind=University]',{timeout:1500})
      break
    }catch{}
  }
  await page.waitForSelector('[data-facility=University]:visible',{timeout:40000})
  await page.keyboard.press('i')
  await page.waitForSelector('[data-facility=University][aria-pressed=true]')
  assert.equal(await page.getAttribute('#health','max'),'1000')
  const label=name=>page.locator('#research button[aria-label^="'+name+'"]')
  assert.match(await label('Flaschenzug').getAttribute('aria-label'),/\+50 % der Grund-TP · 200 Stein \+ 300 Holz/)
  // The oil lamp of the third age is already lit.
  assert.equal(await label('Öllampe').count(),0)
  const sight=()=>page.evaluate(()=>latest.entities.find(e=>e.kind==='TownCentre'&&e.owner===0).sight)
  assert.equal(await sight(),25)
  await label('Flaschenzug').click()
  await page.waitForSelector('#jobs button')
  await page.screenshot({path:'build/globe-hud/university.jpg'})
  await page.waitForFunction(()=>document.querySelector('#health').max===1500,null,{timeout:60000})
  assert.equal(await page.evaluate(()=>latest.entities.find(e=>e.kind==='TownCentre'&&e.owner===0).max_hp),1350)
  await label('Flaschenzug').waitFor({state:'detached'})
  await page.click('#saveMatch')
  await page.waitForFunction(()=>document.querySelector('#notice').textContent.includes('Gespeichert'))
  await page.reload()
  await page.waitForSelector('[data-facility=University]:visible')
  assert.ok(await page.evaluate(()=>latest.player.university))
  page.once('dialog',d=>d.accept())
  await page.click('#resign')
  await page.getByText('Niederlage',{exact:true}).waitFor()
  await page.close()

  const english=await open('startEpoch=3&endEpoch=3&lang=en')
  assert.match(await english.getAttribute('[data-build=University]','title'),/University.*175 wood.*50 stone/i)
  assert.equal(await english.evaluate(()=>window.refused),undefined)
  assert.deepEqual(errors,[])
  console.log('University on the globe: shared tables, construction, research, saved session and both languages passed')
}finally{await browser.close()}
