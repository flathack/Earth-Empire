import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {launch} from '../tools/bench/launch.js'

const browser=await launch(process.env.GPU?'hardware':'software')
const base=process.env.EARTH_URL??'http://127.0.0.1:8080'
const errors=[],orders=[],stops=[]
const selected='#contacts .selected'
async function client(url){
  const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:process.env.GPU?1:0.375})
  page.setDefaultTimeout(process.env.GPU?15000:45000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('websocket',ws=>{
    ws.on('framesent',({payload})=>{
      const {MoveGroup:group,Stop}=JSON.parse(payload)
      if(Stop)stops.push(Stop)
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
  const a=await client(base+'/planet.html?seed=42&atlas=1')
  await a.click('#duel')
  await a.waitForSelector('#invite[href]')
  const b=await client((await a.getAttribute('#invite','href')).replace('?seed','?lang=en&seed'))
  for(const page of [a,b])await page.locator(selected).first().waitFor()
  const pin=a.locator('#contacts .ally[data-kind=Soldier]:visible').first()
  const pos=await pin.boundingBox()
  assert.ok(pos)
  await a.keyboard.down('Shift')
  await a.mouse.click(pos.x+pos.width/2,pos.y+pos.height/2)
  await a.keyboard.up('Shift')
  assert.equal(await a.locator(selected).count(),2)
  assert.equal(await b.locator(selected).count(),1)
  assert.deepEqual(await a.locator('#action option').allTextContents(),['Linie','Keil','Block'])
  await a.keyboard.press('Escape')
  assert.equal(await a.locator(selected).count(),1)
  await b.click('#squad')
  assert.deepEqual(await b.locator('#action option').allTextContents(),['Line','Wedge','Box'])
  await b.click('#squad')
  await a.click('#squad')
  const ids=await a.locator(selected).evaluateAll(nodes=>nodes.map(n=>Number(n.dataset.contact)))
  assert.ok(ids.length>=2)
  await a.selectOption('#action','Wedge')
  await a.locator('#localMap').click({button:'right',position:{x:67,y:92}})
  await a.waitForFunction(ids=>window.rejected||ids.every(id=>frameData.entities.find(e=>e.id===id)?.order?.MoveTo),ids)
  assert.equal(await a.evaluate(()=>!!window.rejected),false)
  assert.equal(orders.length,1)
  assert.equal(orders[0].formation,'Wedge')
  assert.deepEqual(new Set(orders[0].unit_ids),new Set(ids))
  const targets=await a.evaluate(ids=>frameData.entities.filter(e=>ids.includes(e.id)).map(e=>e.order.MoveTo.target_up),ids)
  assert.equal(new Set(targets.map(p=>JSON.stringify(p))).size,ids.length)
  assert.equal(await a.locator('#contacts .formationGoal').count(),ids.length)
  assert.equal(await b.locator('#contacts .formationGoal').count(),0)
  await mkdir('build/planet-atlas',{recursive:true})
  await a.screenshot({path:'build/planet-atlas/formation.jpg',quality:94})
  const world=await a.locator('#world').boundingBox()
  await a.selectOption('#action','Box')
  await a.mouse.click(world.x+world.width/2-world.height*.18,world.y+world.height*.1,{button:'right'})
  await a.waitForFunction(targets=>window.rejected||frameData.entities.some(row=>row.order?.MoveTo&&!targets.includes(JSON.stringify(row.order.MoveTo.target_up))),targets.map(p=>JSON.stringify(p)))
  assert.equal(await a.evaluate(()=>!!window.rejected),false)
  assert.equal(orders[1].formation,'Box')
  await a.locator('#world').focus()
  await a.keyboard.press('p')
  await a.waitForFunction(ids=>ids.every(id=>frameData.entities.find(e=>e.id===id)?.order==='Idle'),ids)
  assert.equal(stops.length,1)
  assert.deepEqual(new Set(stops[0].unit_ids),new Set(ids))
  assert.equal(stops[0].body_id,0)
  assert.equal(await a.locator(selected).count(),ids.length)
  assert.equal(await a.locator('#contacts .formationGoal').count(),0)
  assert.ok(await a.isDisabled('#stopUnits'))
  assert.match(await a.getAttribute('#stopUnits','aria-label'),/Anhalten/)
  const guest=Number(await b.inputValue('#unit'))
  assert.match(await b.getAttribute('#stopUnits','aria-label'),/Stop/)
  await b.locator('#localMap').click({button:'right',position:{x:67,y:92}})
  await b.waitForSelector('#stopUnits:enabled')
  await b.click('#stopUnits')
  await b.waitForSelector('#stopUnits:disabled')
  assert.deepEqual(stops[1],{unit_ids:[guest],body_id:0})
  assert.equal(await b.evaluate(id=>frameData.entities.find(e=>e.id===id).order,guest),'Idle')
  await a.evaluate(({group,guest})=>window.connection.send(JSON.stringify({MoveGroup:{...group,unit_ids:[group.unit_ids[0],guest]}})),{group:orders[0],guest})
  await a.waitForFunction(()=>window.rejected)
  assert.equal(await b.inputValue('#unit'),String(guest))
  await a.selectOption('#orbit','1')
  await a.waitForFunction(()=>frameData.player.viewed_body===1)
  assert.equal(await a.locator(selected).count(),0)
  assert.ok(await a.isHidden('#squad'))
  assert.ok(await a.isHidden('#stopUnits'))
  assert.deepEqual(errors,[])
  console.log('Group selection, formation slots, foreign-seat rejection and body switch passed')
}finally{await browser.close()}
