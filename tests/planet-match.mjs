import {boardingPanelChecks} from './boarding-panel.mjs'
import {Vector3} from 'three'
import assert from 'node:assert/strict'
import {launch} from '../tools/bench/launch.js'
import {mkdir} from 'node:fs/promises'

const browser=await launch(process.env.GPU?'hardware':'software')
const base=process.env.EARTH_URL||'http://127.0.0.1:8080'
const errors=[]
async function client(url){
  const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:process.env.GPU?1:0.375})
  page.setDefaultTimeout(15000)
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
  await page.addInitScript(()=>{
    window.WebSocket=class extends WebSocket{
      constructor(...args){
        super(...args)
        if(!this.url.endsWith('/planet-match'))return
        window.connection??=this
        this.addEventListener('message',({data})=>{
          const m=JSON.parse(data)
          if(m.bodies)window.bodies=m.bodies
          if(m.player)window.frameData=m
          if(m.rejected)window.rejects=(window.rejects||0)+1
        })
      }
    }
  })
  await page.goto(url)
  return page
}
try{
  const a=await client(base+'/planet.html?seed=42')
  await boardingPanelChecks(a)
  await a.click('#duel')
  await a.waitForSelector('#invite[href]')
  const invite=await a.locator('#invite').getAttribute('href')
  const b=await client(invite.replace('?seed=42','?lang=en&seed=7'))
  for(const [seat,page] of [a,b].entries()){
    await page.waitForSelector('#controls')
    const state=await page.evaluate(()=>window.frameData)
    assert.equal(state.player.seat,seat)
    assert.ok(state.entities.every(e=>e.owner===null||e.owner===seat))
    assert.ok(!state.players&&!state.transfers)
  }
  await mkdir('build/planet-atlas',{recursive:true})
  for(const [seat,page] of [a,b].entries()){
    const {rows,radius}=await page.evaluate(()=>({rows:frameData.entities,radius:bodies[0].radius}))
    const selectedId=Number(await page.inputValue('#unit'))
    const start=rows.find(row=>row.id===selectedId)
    const town=rows.find(row=>row.kind==='TownCentre')
    const up=new Vector3(...start.up)
    const right=new Vector3(...start.forward).cross(up).normalize()
    const delta=new Vector3(...town.up).sub(up).multiplyScalar(radius/80)
    const box=await page.locator('#localMap').boundingBox()
    await page.mouse.click(box.x+box.width*(.5+delta.dot(right)),box.y+box.height*(.5-delta.dot(up.clone().cross(right))))
    assert.equal(await page.inputValue('#unit'),String(town.id))
    assert.ok(await page.isHidden('#orders'))
    const soldier=page.locator('[data-train=Soldier]')
    const icon=await soldier.boundingBox()
    await page.mouse.move(icon.x+icon.width/2,icon.y+icon.height/2)
    assert.match(await page.textContent('#tip'),seat?/Soldier.*30 food.*30 Iron/i:/Soldat.*30 Nahrung.*30 Eisen/)
    await page.mouse.move(1,1)
    await page.locator('#unit').focus()
    await page.keyboard.press('Tab')
    assert.equal(await page.evaluate(()=>document.activeElement.dataset.train),'Villager')
    assert.match(await page.textContent('#tip'),seat?/Villager.*50 food/:/Bürger.*50 Nahrung/)
    // The first citizen takes only one second. Resolve pointer placement before
    // starting production and capture the actual queue even between slow paints.
    await page.mouse.move(icon.x+icon.width/2,icon.y+icon.height/2)
    await page.locator('#jobs').evaluate(jobs=>{
      const observer=new MutationObserver(()=>{
        const labels=Array.from(jobs.querySelectorAll('button'),button=>button.ariaLabel)
        if(labels.length!==2)return
        window.trainingPair=labels
        observer.disconnect()
      })
      observer.observe(jobs,{childList:true})
    })
    await page.keyboard.press('Enter')
    await page.mouse.down()
    await page.mouse.up()
    await page.waitForFunction(()=>window.trainingPair)
    const pair=await page.evaluate(()=>trainingPair)
    assert.match(pair[0],seat?/1 · Villager/:/1 · Bürger/)
    assert.match(pair[1],seat?/2 · Soldier/:/2 · Soldat/)
    const clip=await page.locator('#training').boundingBox()
    assert.ok(clip)
    await page.screenshot({clip,path:'build/planet-atlas/training-'+seat+'.png'})
    await page.waitForFunction(n=>frameData.entities.filter(e=>e.owner===frameData.player.seat).length===n&&
      !document.querySelector('#jobs button'),rows.filter(e=>e.owner===seat).length+2)
    const recruits=await page.evaluate(ids=>frameData.entities
      .filter(e=>e.owner===frameData.player.seat&&!ids.includes(e.id)).map(e=>e.kind).sort(),rows.map(e=>e.id))
    assert.deepEqual(recruits,['Soldier','Villager'])
  }
  const recruit=b.locator('[data-train=Villager]')
  const saveY=(await b.locator('#saveMatch').boundingBox()).y
  await recruit.hover()
  assert.equal((await b.locator('#saveMatch').boundingBox()).y,saveY)
  assert.match(await b.innerText('#tip'),/Shift .*5 × Villager .*250 food/)
  const beforeBatch=await b.evaluate(()=>frameData.player.stock.food)
  // The next click must occur before a citizen leaves the queue, even
  // on software GPUs where a single frame can take over a second.
  await recruit.evaluate(el=>{
    window.batchLabels=[]
    const observer=new MutationObserver(()=>{
      if(el.ariaDisabled==='true'){
        observer.disconnect()
        window.batchLabels.push(el.ariaLabel,frameData.player.stock.food)
        window.refundSlot=document.querySelectorAll('#jobs button')[1]
        return
      }
      if(!el.ariaLabel.includes('3 × Villager')||batchLabels.length)return
      window.batchLabels.push(el.ariaLabel,frameData.player.stock.food)
      el.dispatchEvent(new MouseEvent('click',{bubbles:true,shiftKey:true}))
    })
    observer.observe(el,{attributes:true,attributeFilter:['aria-label']})
  })
  await recruit.click({modifiers:['Shift']})
  await b.waitForFunction(()=>batchLabels.length===4,null,{polling:25})
  const [offer,afterFirst,full,paid]=await b.evaluate(()=>batchLabels)
  assert.match(offer,/3 × Villager .*150 food/)
  assert.equal(afterFirst,beforeBatch-250)
  assert.match(full,/Queue full/)
  // Keep the pointer over a surviving slot while the first unit completes.
  const refund=b.locator('#jobs button').nth(1)
  const point=await refund.boundingBox()
  await b.mouse.move(point.x+point.width/2,point.y+point.height/2)
  await b.waitForFunction(()=>document.querySelectorAll('#jobs button').length<8,null,{polling:25})
  assert.ok(await refund.evaluate(el=>el===refundSlot&&el.matches(':hover')))
  assert.match(await b.innerText('#tip'),/Cancel · 2 · Villager .*Refund 50 food/)
  assert.equal(paid,beforeBatch-400)
  await b.mouse.click(point.x+point.width/2,point.y+point.height/2,{button:'right'})
  await b.waitForFunction(food=>frameData.player.stock.food===food+50,paid)
  await b.waitForSelector('[data-train=Villager][aria-disabled=false]')
  assert.equal(await b.inputValue('#seed'),'42')
  assert.equal(await a.evaluate(key=>new Promise(resolve=>{
    const ws=new WebSocket('/planet-match')
    ws.onopen=()=>ws.send(JSON.stringify({v:1,join:key}))
    ws.onmessage=()=>resolve(false)
    ws.onclose=()=>resolve(true)
  }),invite.split('#join=')[1]),true)
  const other=await b.evaluate(()=>frameData.entities.find(e=>e.kind==='Villager').id)
  await a.evaluate(id=>{
    const mine=frameData.entities.find(e=>e.kind==='Villager')
    connection.send(JSON.stringify({Move:{unit_id:id,body_id:0,target_up:mine.up}}))
    connection.send(JSON.stringify({Attack:{unit_id:mine.id,target_id:id}}))
  },other)
  await a.waitForFunction(()=>window.rejects===2)
  // At seed 42 the second camp's first soldier faces a 750 m route across a bay.
  const scout=await b.evaluate(()=>frameData.entities.find(e=>e.kind==='Soldier').id)
  await b.selectOption('#unit',String(scout))
  await b.evaluate(unit_id=>{
    const target_up=[-0.966091039382183,0.20577467266545368,-0.15596437963483464]
    connection.send(JSON.stringify({Move:{unit_id,body_id:0,target_up}}))
  },scout)
  await b.waitForSelector('#routeInfo:visible')
  assert.match(await b.innerText('#routeInfo'),/Land route .* m left/)
  assert.ok(await b.evaluate(id=>frameData.entities.find(e=>e.id===id).via.length>0,scout))
  assert.ok(await a.evaluate(()=>frameData.entities.every(e=>!e.via)))
  await b.screenshot({path:'build/planet-atlas/land-route.jpg'})
  await b.selectOption('#orbit','2')
  await b.waitForFunction(()=>frameData.player.viewed_body===2&&!frameData.entities.length)
  assert.equal(await a.inputValue('#orbit'),'0')
  const villager=await a.evaluate(()=>frameData.entities.find(e=>e.kind==='Villager').id)
  await a.selectOption('#unit',String(villager))
  await a.selectOption('#action','fly1')
  assert.ok(await a.isDisabled('#execute'))
  assert.match(await a.innerText('#boarding output'),/12 m/)
  await a.selectOption('#action','Launchpad')
  assert.ok(await a.isHidden('#boarding'))
  const box=await a.locator('#localMap').boundingBox()
  for(let i=0;i<12;i++){
    const angle=i*Math.PI/6
    await a.mouse.click(box.x+box.width*(.5+.125*Math.cos(angle)),box.y+box.height*(.5+.125*Math.sin(angle)))
    await a.waitForFunction(n=>rejects>n||frameData.entities.some(e=>e.order?.FoundBuilding),2+i)
    if(await a.evaluate(()=>frameData.entities.some(e=>e.order?.FoundBuilding)))break
  }
  await a.waitForFunction(()=>frameData.entities.some(e=>e.kind==='Launchpad'))
  assert.equal(await a.locator('#contacts .site').count(),0)
  const pad=await a.evaluate(()=>frameData.entities.find(e=>e.kind==='Launchpad').id)
  await a.locator('#world').focus()
  for(let i=0;i<10;i++)await a.keyboard.press('+')
  await a.selectOption('#action','fly1')
  const candidates=a.locator('#boarding button:enabled')
  const extra=candidates.first()
  await extra.waitFor()
  const companion=Number(await extra.getAttribute('data-passenger'))
  assert.notEqual(companion,villager)
  assert.equal(await a.evaluate(id=>frameData.entities.find(e=>e.id===id).pad,companion),pad)
  await extra.click()
  assert.match(await a.innerText('#boarding legend'),/2 \/ 8/)
  await extra.click()
  assert.match(await a.innerText('#boarding legend'),/1 \/ 8/)
  await extra.focus()
  await a.keyboard.press('Space')
  const fare=await a.innerText('#boarding small')
  assert.match(fare,/50 Holz/)
  assert.match(fare,/50 Eisen/)
  const stock=await a.evaluate(()=>frameData.player.stock)
  await a.screenshot({path:'build/planet-atlas/boarding.jpg'})
  await a.click('#execute')
  await a.waitForFunction(()=>frameData.flights[0]?.elapsed>=9)
  assert.deepEqual(await a.evaluate(()=>frameData.flights[0].pads),[pad])
  assert.equal(await a.evaluate(()=>frameData.flights[0].count),2)
  assert.equal(await a.evaluate(()=>frameData.player.stock.wood),stock.wood-50)
  assert.equal(await a.evaluate(()=>frameData.player.stock.iron),stock.iron-50)
  assert.ok(await a.isHidden('#boarding'))
  await a.screenshot({path:'build/planet-atlas/liftoff.jpg'})
  assert.deepEqual(await b.evaluate(()=>frameData.flights),[])
  await a.getByRole('button',{name:/Anflug ansehen/}).click()
  await a.waitForFunction(()=>frameData.player.viewed_body===1)
  await a.waitForFunction(()=>!frameData.flights.length||frameData.flights[0].ticks<=6)
  await a.screenshot({path:'build/planet-atlas/approach.jpg'})
  await a.waitForFunction(id=>frameData.player.viewed_body===1&&frameData.entities.some(e=>e.id===id),villager)
  assert.equal(await a.inputValue('#unit'),String(villager))
  assert.ok(await a.evaluate(id=>frameData.entities.some(e=>e.id===id),companion))
  assert.ok(await a.isHidden('#watchFlight'))
  await a.waitForTimeout(540)
  assert.equal(await b.inputValue('#orbit'),'2')
  assert.deepEqual(await b.evaluate(()=>frameData.flights),[])
  await a.screenshot({path:'build/planet-atlas/landing.jpg'})
  await a.waitForSelector('#contacts .modelled[data-kind=Tree]')
  assert.match(await a.innerText('#legend'),/Holzpalette/)
  await a.selectOption('#action','gather-Tree')
  await a.click('#execute')
  await a.waitForFunction(id=>frameData.entities.find(e=>e.id===id)?.carry===10,villager)
  assert.ok(await a.evaluate(()=>frameData.entities.some(e=>e.kind==='Tree'&&e.hp===e.max_hp-10)))
  await a.click('#centreUnit')
  await a.locator('#world').focus()
  for(let i=0;i<19;i++)await a.keyboard.press('+')
  await a.screenshot({path:'build/planet-atlas/lunar-supplies.jpg'})
  b.once('dialog',dialog=>dialog.accept())
  await b.click('#resign')
  await a.getByText('Sieg',{exact:true}).waitFor()
  await b.getByText('Defeat',{exact:true}).waitFor()
  assert.deepEqual(errors,[])
  console.log('Planet match passed: two seats, one-use invitation, visibility, commands, launch, independent cameras and victory')
}finally{await browser.close()}
