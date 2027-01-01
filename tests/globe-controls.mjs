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
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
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
// Read the composited globe, including its fog pass. A WebGL canvas may
// have already discarded the drawing buffer when the test gets control.
async function litFraction(page){
  // The full-screen globe now has HUD overlays. Exclude only those from the fog measurement.
  const image=await page.locator('#world').screenshot({style:'#controls,#globeTools{visibility:hidden!important}'})
  return page.evaluate(async data=>{
    const bitmap=await createImageBitmap(new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))]))
    const ctx=new OffscreenCanvas(100,100).getContext('2d')
    ctx.drawImage(bitmap,0,0,100,100)
    bitmap.close()
    const pixels=ctx.getImageData(0,0,100,100).data
    let lit=0
    for(let i=0;i<pixels.length;i+=4)if(pixels[i+1]>45)lit++
    return lit/10000
  },image.toString('base64'))
}
try{
  const a=await client(base+'/planet.html?seed=42&atlas=1')
  await a.click('#duel')
  await a.waitForSelector('#invite[href]')
  const b=await client((await a.getAttribute('#invite','href')).replace('?seed','?lang=en&seed'))
  for(const page of [a,b])await page.waitForSelector('#contacts .selected')
  for(const page of [a,b])await page.waitForSelector('#contacts .modelled[data-kind=Villager]')
  const world=a.locator('#world')
  const click=async (node,button='left')=>{
    const rect=await node.boundingBox()
    assert.ok(rect)
    await a.mouse.click(rect.x+rect.width/2,rect.y+rect.height/2,{button})
  }
  const town=a.locator('[data-kind=TownCentre]').first()
  const villager=a.locator('[data-kind=Villager]').first()
  await a.waitForSelector('#contacts .modelled.deposit')
  await a.waitForSelector('#contacts .modelled[data-kind=TownCentre]')
  const before=await b.inputValue('#unit')
  assert.match(await b.getAttribute('[data-facility=TownCentre]','title'),/Town centre.*H/)
  assert.deepEqual(await a.locator('#facilities button:visible').evaluateAll(nodes=>nodes.map(el=>el.dataset.facility)),['TownCentre','Barracks'])
  await a.focus('#unit')
  const unitBefore=await a.inputValue('#unit')
  await a.keyboard.press('h')
  assert.equal(await a.inputValue('#unit'),unitBefore)
  await a.screenshot({path:dir+'/globe-home.jpg'})
  const fraction=await litFraction(a)
  assert.ok(fraction>.1&&fraction<.65,'expected a partly explored landing site: '+fraction)
  await world.focus()
  for(let i=0;i<16;i++)await a.keyboard.press('+')
  await a.waitForSelector('#contacts .modelled.selected')
  await a.screenshot({path:dir+'/globe-close.jpg'})
  // Click the upper facade well outside the tiny ground marker.
  const close=await world.boundingBox()
  await a.mouse.click(close.x+close.width*.5,close.y+close.height*.26)
  assert.equal(await a.inputValue('#unit'),await town.getAttribute('data-contact'))
  await click(villager)
  await a.click('#centreUnit')
  let start=orders.length
  await world.focus()
  await a.keyboard.press('ArrowRight')
  await a.keyboard.press('+')
  const townPosition=await town.boundingBox()
  await click(town)
  assert.deepEqual(await town.boundingBox(),townPosition)
  assert.equal(await a.inputValue('#unit'),await town.getAttribute('data-contact'))
  assert.ok(await a.isVisible('#training'))
  await a.click('#rally')
  await a.mouse.click(close.x+close.width*.7,close.y+close.height*.52)
  await a.waitForSelector('#rallyFlag:visible')
  assert.equal(orders.at(-1).SetRally.building_id,Number(await a.inputValue('#unit')))
  assert.ok(await b.isHidden('#rallyFlag'))
  await a.click('#clearRally')
  await a.waitForSelector('#rallyFlag',{state:'hidden'})
  assert.equal(orders.at(-1).SetRally.target_up,null)
  assert.equal(orders.length,start+2)
  start=orders.length
  assert.equal(await b.inputValue('#unit'),before)
  await click(villager)
  assert.equal(await a.inputValue('#unit'),await villager.getAttribute('data-contact'))
  await a.click('#overview')
  assert.equal(await a.locator('#contacts .modelled').count(),0)
  await world.focus()
  for(let i=0;i<16;i++)await a.keyboard.press('ArrowLeft')
  assert.equal(await a.locator('#contacts span:visible').count(),0)
  const far=await world.boundingBox()
  await a.keyboard.down('Shift')
  await a.mouse.move(far.x+40,far.y+80)
  await a.mouse.down()
  await a.mouse.move(far.x+far.width-40,far.y+far.height-80)
  assert.equal(await a.locator('.selectionBox b').textContent(),'0')
  await a.mouse.up()
  await a.keyboard.up('Shift')
  assert.equal(await a.locator('#contacts .selected').count(),1)
  await a.click('#centreUnit')
  assert.ok(await villager.isVisible())
  assert.equal(orders.length,start)
  const map=await world.boundingBox()
  const x=map.x+map.width/2,y=map.y+map.height/2
  await a.mouse.move(x,y)
  await a.mouse.down({button:'middle'})
  await a.mouse.move(x+50,y,{steps:5})
  await a.mouse.up({button:'middle'})
  assert.equal(orders.length,start)
  await a.mouse.click(x-map.height*.18,y+map.height*.1,{button:'right'})
  await a.waitForTimeout(300)
  assert.equal(orders.at(-1).Move.unit_id,Number(await a.inputValue('#unit')))
  assert.ok(Math.abs(Math.hypot(...orders.at(-1).Move.target_up)-1)<1e-8)
  await a.click('#centreUnit')
  const deposit=a.locator('#contacts .deposit:visible').first()
  await click(deposit,'right')
  await a.waitForTimeout(300)
  assert.equal(orders.at(-1).Gather.resource_id,Number(await deposit.getAttribute('data-contact')))
  await a.screenshot({path:dir+'/globe-gather.jpg'})
  await a.selectOption('#action','Launchpad')
  await a.mouse.click(x-map.height*.18,y-map.height*.16)
  const pad=a.locator('#contacts [data-kind=Launchpad][data-contact]')
  await a.waitForSelector('#contacts .modelled[data-kind=Launchpad][data-contact]')
  assert.ok(orders.at(-1).FoundBuilding)
  const {target_up,target_forward}=orders.at(-1).FoundBuilding
  assert.ok(Math.abs(target_up.reduce((sum,n,i)=>sum+n*target_forward[i],0))<1e-8)
  await a.selectOption('#action','move')
  await click(pad)
  assert.equal(await a.inputValue('#unit'),await pad.getAttribute('data-contact'))
  await world.focus()
  await a.keyboard.press('h')
  assert.equal(await a.inputValue('#unit'),await town.getAttribute('data-contact'))
  await a.keyboard.press('l')
  assert.equal(await a.inputValue('#unit'),await pad.getAttribute('data-contact'))
  await a.click('#centreUnit')
  await world.focus()
  for(let i=0;i<11;i++)await a.keyboard.press('+')
  await a.screenshot({path:dir+'/globe-launchpad.jpg'})
  await a.click('#overview')
  assert.match(await pad.evaluate(el=>getComputedStyle(el).backgroundImage),/launchpad.svg/)
  await a.click('#centreUnit')
  // Scout west and return. The same patch must progress from unknown to
  // visible to remembered, and survive looking at another celestial body.
  const local=b.locator('#localMap')
  const green=()=>local.evaluate(el=>el.getContext('2d').getImageData(40,300,1,1).data[1])
  const field=await local.boundingBox()
  assert.equal(await green(),17)
  await b.mouse.click(field.x+field.width*.16,field.y+field.height*.5,{button:'right'})
  await b.waitForFunction(()=>document.querySelector('#localMap').getContext('2d').getImageData(40,300,1,1).data[1]>60)
  await b.waitForFunction(()=>document.querySelector('#localMap').getContext('2d').getImageData(14,300,1,1).data[1]>60)
  await b.mouse.click(field.x+field.width*.36,field.y+field.height*.65,{button:'right'})
  await b.waitForFunction(()=>document.querySelector('#localMap').getContext('2d').getImageData(40,300,1,1).data[1]<60)
  const remembered=await green()
  assert.ok(remembered>17&&remembered<60)
  await b.screenshot({path:dir+'/globe-memory.jpg'})
  await b.selectOption('#orbit','1')
  await b.waitForSelector('#contacts span',{state:'detached'})
  assert.ok(await a.locator('#contacts .selected').isVisible())
  await b.waitForSelector('#world[data-rendered-body="1"]')
  assert.equal(await b.locator('#facilities button:visible').count(),0)
  assert.ok(await litFraction(b)<.025,'empty moon must be dark')
  assert.ok(await b.locator('#localMap').evaluate(el=>{
    const pixels=el.getContext('2d').getImageData(0,0,600,600).data
    for(let i=0;i<pixels.length;i+=4)if(pixels[i]!==6||pixels[i+1]!==17||pixels[i+2]!==24)return false
    return true
  }))
  assert.ok(await litFraction(a)>.1,'other seat keeps its own vision')
  await b.selectOption('#orbit','0')
  await b.waitForSelector('#contacts .selected')
  await b.waitForSelector('#world[data-rendered-body="0"]')
  assert.ok(await litFraction(b)>.1)
  assert.ok(await local.evaluate((el,g)=>{
    const pixels=el.getContext('2d').getImageData(0,0,600,600).data
    let count=0
    for(let i=1;i<pixels.length;i+=4)if(pixels[i]===g)count++
    return count>500
  },remembered))
  assert.deepEqual(errors,[])
  b.once('dialog',dialog=>dialog.accept())
  await b.click('#resign')
  await a.waitForSelector('#contacts span',{state:'detached'})
  console.log('Globe controls passed: rotation, zoom, horizon, selection, orders, separate views and cleanup')
}finally{
  await browser.close()
}
