import {Vector3} from 'three'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {launch} from '../tools/bench/launch.js'

const browser=await launch(process.env.GPU?'hardware':'software')
const base=process.env.EARTH_URL??'http://127.0.0.1:8080'
const errors=[],orders=[],deliveries=[]
const selected='#contacts .selected'
async function client(url){
  const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:process.env.GPU?1:0.375})
  page.setDefaultTimeout(process.env.GPU?15000:45000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('websocket',ws=>{
    ws.on('framesent',({payload})=>{
      const {GatherGroup:group,Deliver}=JSON.parse(payload)
      if(Deliver)deliveries.push(Deliver)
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
          if(m.bodies)window.bodies=m.bodies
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
  const free=await a.evaluate(()=>frameData.entities.filter(e=>e.owner===frameData.player.seat&&
    e.kind==='Villager'&&e.order==='Idle').map(e=>e.id).sort((a,b)=>a-b))
  assert.ok(free.length>=3)
  assert.equal(await a.innerText('#idle'),'Untätig · '+free.length)
  assert.equal(await b.innerText('#idle'),'Idle · '+free.length)
  await a.selectOption('#unit',String(free.at(-1)))
  await a.click('#idle')
  assert.equal(await a.inputValue('#unit'),String(free[0]))
  await a.keyboard.press('Period')
  assert.equal(await a.inputValue('#unit'),String(free[1]))
  await a.keyboard.press('Shift+Period')
  assert.equal(await a.inputValue('#unit'),String(free[2]))
  for(let n=2;n<free.length;n++)await a.click('#idle',{modifiers:['Shift']})
  assert.equal(await a.inputValue('#unit'),String(free[0]))
  await a.click('#idle',{modifiers:['Shift']})
  assert.match(await a.innerText('#notice'),/Alle untätigen/)
  assert.equal(await b.locator(selected).count(),1)
  const workers=await a.locator(selected).evaluateAll(nodes=>nodes.map(n=>Number(n.dataset.contact)))
  assert.deepEqual(new Set(workers),new Set(free))
  const soldier=Number(await pin.getAttribute('data-contact'))
  const pos=await pin.boundingBox()
  await a.keyboard.down('Shift')
  await a.mouse.click(pos.x+pos.width/2,pos.y+pos.height/2)
  await a.keyboard.up('Shift')
  assert.equal(await a.locator(selected).count(),workers.length+1)
  const wood=await a.evaluate(()=>frameData.player.stock.wood)
  const tree=a.locator('#contacts .deposit[data-kind=Tree]:visible').first()
  const box=await tree.boundingBox()
  await a.mouse.click(box.x+box.width/2,box.y+box.height/2,{button:'right'})
  await a.waitForSelector('#contacts .deposit.workTarget')
  assert.equal(await a.innerText('#idle'),'Untätig · 0')
  assert.ok(await a.isDisabled('#idle'))
  assert.ok(await b.isEnabled('#idle'))
  assert.deepEqual(new Set(orders[0].unit_ids),new Set(workers))
  assert.equal(orders[0].resource_id,Number(await tree.getAttribute('data-contact')))
  assert.equal(await a.evaluate(id=>frameData.entities.find(e=>e.id===id).order,soldier),'Idle')
  await mkdir('build/planet-atlas',{recursive:true})
  await a.screenshot({path:'build/planet-atlas/gather-group.jpg'})
  await b.selectOption('#orbit','1')
  await b.waitForFunction(()=>frameData.player.viewed_body===1)
  await b.waitForSelector('#idle:disabled')
  assert.equal(await b.innerText('#idle'),'Idle · 0')
  await b.selectOption('#orbit','0')
  await b.waitForSelector('#idle:enabled')
  await b.click('#squad')
  const {rows,radius}=await b.evaluate(()=>({rows:frameData.entities,radius:bodies[0].radius}))
  const id=Number(await b.inputValue('#unit'))
  const start=rows.find(row=>row.id===id)
  const source=rows.find(row=>row.kind==='Tree')
  const up=new Vector3(...start.up)
  const right=new Vector3(...start.forward).cross(up).normalize()
  const delta=new Vector3(...source.up).sub(up).multiplyScalar(radius/80)
  const map=await b.locator('#localMap').boundingBox()
  await b.mouse.click(map.x+map.width*(.5+delta.dot(right)),map.y+map.height*(.5-delta.dot(up.clone().cross(right))),{button:'right'})
  await b.waitForSelector('#contacts .deposit.workTarget')
  assert.equal(orders.length,2)
  assert.equal(orders[1].resource_id,source.id)
  await a.waitForFunction(before=>frameData.player.stock.wood>before,wood,{timeout:45000})
  // Stop mid-trip so even a slow software renderer has time to inspect cargo.
  await Promise.all([a,b].map(page=>page.waitForFunction(()=>{
    if(!frameData.entities.some(row=>row.carry>0))return false
    document.querySelector('#stopUnits').click()
    return true
  },null,{polling:25,timeout:45000})))
  for(const [seat,page] of [a,b].entries()){
    await page.waitForSelector('#stopUnits:disabled')
    const {amount,ids,stock,town}=await page.evaluate(()=>{
      const cargo=frameData.entities.filter(row=>row.carry>0)
      return {amount:cargo.reduce((sum,row)=>sum+row.carry,0),ids:cargo.map(row=>row.id),
        stock:frameData.player.stock.wood,town:frameData.entities.find(row=>row.kind==='TownCentre').id}
    })
    assert.ok(amount>0)
    assert.equal(await page.innerText('#cargoSummary'),seat?'Cargo · '+amount+' wood':'Ladung · '+amount+' Holz')
    if(!seat)await page.selectOption('#depot',String(town))
    if(process.env.GPU)await page.screenshot({path:'build/planet-atlas/delivery-'+seat+'.jpg'})
    await page.click('#deliver')
    await page.waitForFunction(expected=>frameData.player.stock.wood===expected,stock+amount,{timeout:45000})
    assert.deepEqual(deliveries[seat],{unit_ids:ids,body_id:0,depot_id:seat?null:town})
    assert.ok(await page.isHidden('#cargo'))
    assert.ok(await page.evaluate(ids=>ids.every(id=>frameData.entities.find(e=>e.id===id).order==='Idle'),ids))
  }
  for(const page of [a,b])assert.equal(await page.evaluate(()=>!!window.rejected),false)
  assert.deepEqual(errors,[])
  console.log('Gathering on globe and map, mixed selection and delivery passed')
}finally{
  await browser.close()
}
