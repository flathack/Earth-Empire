import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {launch} from '../tools/bench/launch.js'

const browser=await launch(process.env.GPU?'hardware':'software')
const base=process.env.EARTH_URL??'http://127.0.0.1:8080'
const errors=[],orders=[]
const selected='#contacts .selected'
async function client(url){
  const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:process.env.GPU?1:0.375})
  page.setDefaultTimeout(process.env.GPU?15000:45000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('websocket',ws=>{
    ws.on('framesent',({payload})=>{
      const command=JSON.parse(payload)
      if(!command.v&&!command.SetCamera)orders.push(command)
    })
  })
  await page.addInitScript(()=>{
    window.WebSocket=class extends WebSocket{
      constructor(...args){
        super(...args)
        if(!this.url.endsWith('/planet-match'))return
        window.connection=this
        this.addEventListener('message',({data})=>{
          const m=JSON.parse(data)
          if(m.player)window.frameData=m
          if(m.rejected)window.rejected=true
        })
      }
    }
  })
  await page.goto(url)
  return page
}
try{
  const a=await client(base+'/planet.html?seed=42&atlas=1')
  await a.click('#duel')
  await a.waitForSelector('#invite[href]')
  const b=await client((await a.getAttribute('#invite','href')).replace('?seed','?lang=en&seed'))
  for(const page of [a,b])await page.locator(selected).first().waitFor()

  const first='#groups button:first-child'
  const expected=await a.locator('#contacts .ally:is([data-kind=Villager],[data-kind=Soldier]):visible')
    .evaluateAll(nodes=>nodes.map(n=>n.dataset.contact))
  const world=await a.locator('#world').boundingBox()
  const point=(x,y)=>[world.x+x*world.width,world.y+y*world.height]
  const start=point(.18,.18),end=point(.82,.82)
  const drag=async(from,to,cancel=false,capture=false)=>{
    await a.mouse.move(...from)
    await a.mouse.down()
    await a.mouse.move(...to)
    await a.locator('.selectionBox').waitFor()
    if(capture){
      assert.equal(await a.locator('.selectionBox b').textContent(),String(expected.length))
      assert.equal(await a.locator('.inBox').count(),expected.length)
    }
    if(capture&&process.env.GPU){
      await mkdir('build/planet-atlas',{recursive:true})
      await a.screenshot({path:'build/planet-atlas/box-select.jpg'})
    }
    if(cancel)await a.keyboard.press('Escape')
    await a.mouse.up()
    assert.equal(await a.locator('.selectionBox,.inBox').count(),0)
  }
  const picked=()=>a.locator(selected).evaluateAll(nodes=>nodes.map(n=>n.dataset.contact))
  await drag(start,end,false,true)
  assert.deepEqual(await picked(),expected)
  assert.equal(await b.locator(selected).count(),1)
  await drag(point(.1,.1),point(.17,.17))
  assert.deepEqual(await picked(),expected)
  await drag(start,point(.25,.25),true)
  assert.deepEqual(await picked(),expected)
  await a.keyboard.press('Escape')
  assert.equal(await a.locator(selected).count(),1)
  await drag(end,start)
  assert.deepEqual(await picked(),expected)
  await a.selectOption('#action','Box')
  const ids=await a.locator(selected).evaluateAll(nodes=>nodes.map(n=>n.dataset.contact))
  assert.ok(ids.length>=2)
  await a.keyboard.press('Shift+Digit1')
  assert.equal(await a.locator(first).innerText(),'1·'+ids.length)
  assert.equal(await b.locator(first).innerText(),'1')
  await a.keyboard.press('Escape')
  assert.equal(await a.locator(selected).count(),1)
  await a.keyboard.press('Digit1')
  assert.equal(await a.inputValue('#action'),'Box')
  assert.deepEqual(await a.locator(selected).evaluateAll(nodes=>nodes.map(n=>n.dataset.contact)),ids)
  for(const key of '67890'){
    await a.keyboard.press('Shift+Digit'+key)
    assert.equal(await a.locator('#groups button').nth(key==='0'?9:Number(key)-1).innerText(),key+'·'+ids.length)
    await a.keyboard.press('Escape')
    await a.keyboard.press('Numpad'+key)
    assert.deepEqual(await picked(),ids)
  }
  await a.click('#overview')
  assert.equal(await a.locator('#contacts .modelled').count(),0)
  await a.keyboard.press('Digit1')
  await a.locator('#contacts .modelled.selected').first().waitFor({state:'attached'})
  await b.click('#groups button:last-child')
  await b.click('#groups button:nth-child(2)')
  assert.equal(await b.locator('#groups button:nth-child(2)').innerText(),'2·1')
  await a.selectOption('#orbit','1')
  await a.waitForFunction(()=>frameData.player.viewed_body===1)
  assert.equal(await a.locator(first).textContent(),'1')
  await a.selectOption('#orbit','0')
  await a.waitForFunction(()=>frameData.player.viewed_body===0)
  await a.reload()
  await a.waitForSelector(first)
  await a.keyboard.press('Digit0')
  assert.deepEqual(await picked(),ids)
  await a.keyboard.press('Escape')
  await a.click(first)
  assert.deepEqual(await a.locator(selected).evaluateAll(nodes=>nodes.map(n=>n.dataset.contact)),ids)
  assert.equal(await a.inputValue('#action'),'Box')
  await b.setViewportSize({width:360,height:800})
  const buttons=b.locator('#groups button')
  assert.equal(await buttons.count(),11)
  assert.ok(await buttons.evaluateAll(nodes=>nodes.every(n=>n.scrollWidth<=n.clientWidth&&n.getBoundingClientRect().right<=innerWidth)))
  await buttons.last().click()
  await buttons.nth(9).click()
  assert.equal(await buttons.nth(9).innerText(),'0·1')
  assert.deepEqual(orders,[])
  assert.deepEqual(errors,[])
  console.log('Control groups passed: two seats, ten slots, formation, moon, reconnect, no movement')
}finally{await browser.close()}
