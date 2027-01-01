import {launch} from '../tools/bench/launch.js'
import {preferences,rebind} from '../web/controls.js'
import assert from 'node:assert/strict'

const browser=await launch(process.env.GPU?'hardware':'software')
const base=process.env.EARTH_URL??'http://127.0.0.1:8080'
try{
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  const errors=[],orders=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('websocket',ws=>ws.on('framesent',({payload})=>{
    const packet=JSON.parse(payload)
    if(!packet.v)orders.push(packet)
  }))
  const prefs=preferences()
  rebind(prefs.bindings,'left','KeyJ')
  await page.addInitScript(p=>localStorage.setItem('earth.controls.v1',JSON.stringify(p)),prefs)
  await page.goto(base+'/planet.html?seed=42&startEpoch=14#solo')
  const world=page.locator('#world')
  const villager=page.locator('#contacts .ally[data-kind=Villager]:visible').first()
  await villager.waitFor()
  const town=page.locator('#contacts .ally[data-kind=TownCentre]')
  await world.focus()
  await page.keyboard.press('Space')
  assert.equal(await page.inputValue('#unit'),await town.getAttribute('data-contact'))
  const hold=async key=>{
    await page.keyboard.down(key)
    await page.waitForTimeout(185)
    await page.keyboard.up(key)
  }
  // Slow software rendering can draw no frame within a short press.
  const holdUntil=async(key,moved)=>{
    const limit=Date.now()+8000
    await page.keyboard.down(key)
    while(!await moved()&&Date.now()<limit)await page.waitForTimeout(40)
    await page.keyboard.up(key)
    assert.ok(await moved(),'Camera did not follow '+key)
  }
  const pos=async node=>{
    const box=await node.boundingBox()
    return [box.x+box.width/2,box.y+box.height/2]
  }
  const origin=await pos(town)
  await hold('a')
  assert.deepEqual(await pos(town),origin)
  await holdUntil('j',async()=>(await pos(town))[0]>origin[0]+5)
  await holdUntil('s',async()=>(await pos(town))[1]<origin[1]-5)
  const before=await pos(town)
  await holdUntil('q',async()=>(await pos(town)).some((v,i)=>v!==before[i]))
  await page.click('#centreUnit')
  const beforeSelection=await world.boundingBox()
  await page.mouse.dblclick(...await pos(villager))
  assert.deepEqual(await world.boundingBox(),beforeSelection)
  assert.ok(await page.locator('#contacts .selected[data-kind=Villager]').count()>1)
  await page.mouse.click(...await pos(villager))
  assert.equal(await page.locator('#contacts .selected').count(),1)
  const box=await world.boundingBox()
  const x=box.x+box.width*.5-box.height*.23,y=box.y+box.height*.32
  await page.mouse.click(x,y)
  assert.equal(await page.locator('#contacts .selected').count(),0)
  await page.mouse.click(...await pos(villager))
  await page.selectOption('#action','Barracks')
  await page.mouse.click(x,y,{button:'right'})
  assert.equal(await page.inputValue('#action'),'move')
  assert.deepEqual(orders,[])
  await page.mouse.click(x,y,{button:'right'})
  await page.waitForSelector('#stopUnits:enabled')
  await page.keyboard.press('p')
  await page.waitForSelector('#stopUnits:disabled')
  assert.deepEqual(orders.map(o=>Object.keys(o)[0]),['Move','Stop'])
  assert.deepEqual(errors,[])
  console.log('RTS controls, custom bindings, selection, cancel and orders passed')
}finally{await browser.close()}
