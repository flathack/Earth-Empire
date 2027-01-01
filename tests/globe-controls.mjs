import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {launch} from '../tools/bench/launch.js'
const browser=await launch(process.env.GPU?'hardware':'software')
const base=process.env.EARTH_URL??'http://127.0.0.1:8080'
const dir='build/planet-atlas'
await mkdir(dir,{recursive:true})
const errors=[],orders=[]
const client=async url=>{
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  page.setDefaultTimeout(15000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('websocket',ws=>{
    ws.on('framesent',({payload})=>orders.push(JSON.parse(payload)))
    ws.on('framereceived',({payload})=>{
      const packet=JSON.parse(payload)
      if(packet.rejected)errors.push('Rejected order')
    })
  })
  await page.goto(url)
  return page
}
try{
  const a=await client(base+'/planet.html?seed=42')
  await a.click('#duel')
  await a.waitForSelector('#invite[href]')
  const b=await client((await a.getAttribute('#invite','href')).replace('?seed','?lang=en&seed'))
  for(const page of [a,b])await page.waitForSelector('#contacts .selected')
  const world=a.locator('#world')
  const click=async node=>{
    const rect=await node.boundingBox()
    assert.ok(rect)
    await a.mouse.click(rect.x+rect.width/2,rect.y+rect.height/2)
  }
  const town=a.locator('[data-kind=TownCentre]').first()
  const villager=a.locator('[data-kind=Villager]').first()
  const before=await b.inputValue('#unit')
  await a.screenshot({path:dir+'/globe-home.jpg'})
  const start=orders.length
  await world.focus()
  await a.keyboard.press('ArrowRight')
  await a.keyboard.press('+')
  const townPosition=await town.boundingBox()
  await click(town)
  assert.deepEqual(await town.boundingBox(),townPosition)
  assert.equal(await a.inputValue('#unit'),await town.getAttribute('data-contact'))
  assert.ok(await a.isVisible('#training'))
  assert.equal(await b.inputValue('#unit'),before)
  await click(villager)
  assert.equal(await a.inputValue('#unit'),await villager.getAttribute('data-contact'))
  await a.click('#overview')
  await world.focus()
  for(let i=0;i<16;i++)await a.keyboard.press('ArrowLeft')
  assert.equal(await a.locator('#contacts span:visible').count(),0)
  await a.click('#centreUnit')
  assert.ok(await villager.isVisible())
  assert.equal(orders.length,start)
  const map=await world.boundingBox()
  const x=map.x+map.width/2,y=map.y+map.height/2
  await a.mouse.move(x,y)
  await a.mouse.down()
  await a.mouse.move(x+50,y,{steps:5})
  await a.mouse.up()
  assert.equal(orders.length,start)
  await a.mouse.click(x-map.height*.18,y+map.height*.1)
  await a.waitForTimeout(300)
  assert.equal(orders.at(-1).Move.unit_id,Number(await a.inputValue('#unit')))
  assert.ok(Math.abs(Math.hypot(...orders.at(-1).Move.target_up)-1)<1e-8)
  await a.click('#centreUnit')
  const deposit=a.locator('#contacts .deposit:visible').first()
  await click(deposit)
  await a.waitForTimeout(300)
  assert.equal(orders.at(-1).Gather.resource_id,Number(await deposit.getAttribute('data-contact')))
  await a.screenshot({path:dir+'/globe-gather.jpg'})
  await a.selectOption('#action','Launchpad')
  await a.mouse.click(x-map.height*.18,y-map.height*.16)
  await a.waitForSelector('#contacts [data-kind=Launchpad]')
  assert.ok(orders.at(-1).FoundBuilding)
  const {target_up,target_forward}=orders.at(-1).FoundBuilding
  assert.ok(Math.abs(target_up.reduce((sum,n,i)=>sum+n*target_forward[i],0))<1e-8)
  await b.selectOption('#orbit','1')
  await b.waitForSelector('#contacts span',{state:'detached'})
  assert.ok(await a.locator('#contacts .selected').isVisible())
  assert.deepEqual(errors,[])
  b.once('dialog',dialog=>dialog.accept())
  await b.click('#resign')
  await a.waitForSelector('#contacts span',{state:'detached'})
  console.log('Globe controls passed: rotation, zoom, horizon, selection, orders, separate views and cleanup')
}finally{
  await browser.close()
}
