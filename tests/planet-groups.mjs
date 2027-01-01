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
      const group=JSON.parse(payload).MoveGroup
      if(group)orders.push(group)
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
  const a=await client(base+'/planet.html?seed=42')
  await a.click('#duel')
  await a.waitForSelector('#invite[href]')
  const b=await client((await a.getAttribute('#invite','href')).replace('?seed','?lang=en&seed'))
  for(const page of [a,b])await page.locator(selected).first().waitFor()

  const first='#groups button:first-child'
  await a.click('#squad')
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
  await a.click(first)
  assert.deepEqual(await a.locator(selected).evaluateAll(nodes=>nodes.map(n=>n.dataset.contact)),ids)
  assert.equal(await a.inputValue('#action'),'Box')
  assert.deepEqual(orders,[])
  assert.deepEqual(errors,[])
  console.log('Control groups passed: two seats, five slots, formation, moon, reconnect, no movement')
}finally{await browser.close()}
