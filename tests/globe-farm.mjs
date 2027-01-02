import {launch} from '../tools/bench/launch.js'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const browser=await launch(process.env.GPU?'hardware':'software')
const base=process.env.EARTH_URL??'http://127.0.0.1:8080'
const page=await browser.newPage({viewport:{width:1600,height:900}})
const errors=[]
let frame,delivery=false
page.on('pageerror',err=>errors.push(err.message))
page.on('websocket',ws=>ws.on('framereceived',({payload})=>{
  const msg=JSON.parse(payload)
  if(msg.rejected)errors.push('Order rejected')
  if(!msg.player)return
  frame=msg
  const store=msg.entities.find(row=>row.kind==='Granary')
  if(store&&msg.entities.some(row=>row.order?.ReturnResource?.depot_id===store.id&&row.material==='food'))delivery=true
}))
try{
  await mkdir('build/globe-hud',{recursive:true})
  await page.goto(base+'/planet.html?seed=42&profile=AoC&startEpoch=3&endEpoch=3&stock=deathmatch&speed=2#solo')
  await page.waitForSelector('#contacts .selected')
  const {wood,food}=frame.player.stock
  for(const [kind,z,price] of [['Granary',19,125],['Farm',31,50]]){
    const button=page.locator('[data-build='+kind+']')
    assert.match(await button.getAttribute('title'),new RegExp(price+' Holz'))
    await button.click()
    const box=await page.locator('#localMap').boundingBox()
    const x=box.x+box.width*(.5-13/80),y=box.y+box.height*(.5-z/80)
    await page.mouse.move(x,y)
    if(kind==='Farm')await page.screenshot({path:'build/globe-hud/farm-preview.jpg'})
    await page.mouse.click(x,y)
    await page.waitForSelector('#contacts .site[data-kind='+kind+']')
    await page.waitForSelector('[data-facility='+kind+']:visible',{timeout:60000})
  }
  assert.equal(frame.player.stock.wood,wood-175)
  const field=frame.entities.find(e=>e.kind==='Farm')
  assert.equal(field.granary,frame.entities.find(e=>e.kind==='Granary').id)
  await page.click('[data-facility=Granary]')
  assert.match(await page.innerText('#tip'),/1\/8/)
  // The granary researches its own technologies (#621).
  const study=page.locator('#research [data-tech="8"]')
  assert.match(await study.getAttribute('aria-label'),/Bewässerung · Felder: −15 % Arbeitszeit · 75 Nahrung \+ 75 Holz/)
  const shown=await study.elementHandle(),seen=frame.tick
  while(frame.tick<seen+3)await page.waitForTimeout(50)
  assert(await shown.evaluate(node=>node.isConnected),'research button replaced between frames')
  await page.screenshot({path:'build/globe-hud/granary.jpg'})
  const end=Date.now()+65000
  while(frame.player.stock.food<food+20){
    assert.deepEqual(errors,[])
    if(Date.now()>end)throw Error('Missing recurring delivery')
    await page.waitForTimeout(100)
  }
  assert.ok(delivery)
  await page.click('[data-facility=Farm]')
  assert.equal(await page.getAttribute('#health','max'),'100')
  assert.equal(frame.entities.find(e=>e.id===field.id).hp,100)
  await page.screenshot({path:'build/globe-hud/farm.jpg'})
  await page.click('#saveMatch')
  await page.waitForFunction(()=>document.querySelector('#notice').textContent.includes('Gespeichert'))
  await page.reload()
  await page.click('[data-facility=Granary]')
  assert.match(await page.innerText('#tip'),/1\/8/)
  page.once('dialog',d=>d.accept())
  await page.click('#resign')
  await page.getByText('Niederlage',{exact:true}).waitFor()
  assert.deepEqual(errors,[])
  console.log('Granary and field built, two food loads delivered and link restored')
}catch(err){
  console.error(errors.slice(0,3))
  await page.screenshot({path:'build/globe-hud/farm-error.jpg'})
  throw err
}finally{await browser.close()}
