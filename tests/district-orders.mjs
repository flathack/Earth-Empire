import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {launch} from '../tools/bench/launch.js'

const origin=process.env.EARTH_URL??'http://127.0.0.1:8080'
const spatial=!!process.env.GPU
const browser=await launch(spatial?'hardware':'software')
const errors=[]
async function open(url){
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  const frames=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('websocket',s=>s.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.rejected)errors.push('Order rejected')
    if(packet.workers)frames.push(packet.workers)
  }))
  await page.goto(url)
  return {page,frames}
}
const status=(p,selector,timeout=45000)=>p.waitForSelector('#timber'+selector,{state:'attached',timeout})
const remote=(p,id,value)=>p.waitForSelector('#village[data-citizen="'+id+'"][data-remote="'+value+'"][data-following=true]',{timeout:65000})
try{
  const owner=await open(origin+'/planet.html?seed=42&atlas=1&body=0&radius=2048&seats=8')
  const p=owner.page
  await p.click('#camp')
  await p.click('#plan')
  await status(p,'[data-phase=Idle]')
  const watcher=await open(await p.getAttribute('#observe','href'))
  const w=watcher.page
  await status(w,'[data-phase=Idle]')
  if(spatial){
    await mkdir('build/planet-atlas',{recursive:true})
    for(const page of [p,w]){
      await page.click('#view3d')
      await page.waitForSelector('#village[data-trees="12"]')
    }
  }
  await p.selectOption('#crew','3')
  await p.click('#expedition')
  const map=p.locator('#destination #world')
  await map.waitFor()
  const b=await map.boundingBox(),angle=550/2048
  const pixels=b.height*.5*Math.sin(angle)/((1.78-Math.cos(angle))*Math.tan(19*Math.PI/180))
  await map.click({position:{x:b.width/2,y:b.height/2-pixels}})
  for(const page of [p,w])await status(page,'[data-phase=Travelling][data-citizen="4"]')
  if(spatial)await Promise.all([remote(p,4,true),remote(w,4,true)])
  await p.selectOption('#crew','0')
  await status(p,'[data-citizen="1"][data-phase=Idle]')
  if(spatial)await remote(p,1,false)
  assert.ok(await p.isEnabled('#expedition'))
  assert.ok(await p.isDisabled('#north'))
  assert.ok(await p.isHidden('#recall'))
  assert.ok(await w.isHidden('#logging'))
  await p.click('#logging')
  await status(p,'[data-phase=Cutting]')
  assert.equal(await w.inputValue('#crew'),'3')
  if(spatial){
    await remote(w,4,true)
    await p.screenshot({path:'build/planet-atlas/orders-camp.jpg',quality:90})
    await w.screenshot({path:'build/planet-atlas/orders-scout.jpg',quality:90})
  }
  await status(p,'[data-load="10"]')
  await p.click('#stopWood')
  await status(p,'[data-phase=Idle][data-wood="10"]')
  await status(w,'[data-citizen="4"][data-phase=Travelling][data-wood="10"]')
  await w.selectOption('#crew','1')
  await status(w,'[data-citizen="2"][data-phase=Idle]')
  await p.selectOption('#crew','3')
  if(spatial)await Promise.all([remote(p,4,true),remote(w,2,false)])
  await p.click('#recall')
  await status(p,'[data-phase=Recalling]')
  assert.equal(await w.inputValue('#crew'),'1')
  assert.ok(await w.isHidden('#recall'))
  await status(p,'[data-phase=Idle][data-citizen="4"]',95000)
  await w.waitForFunction(()=>[...document.querySelectorAll('#crew option')].every(o=>/Bereit|Idle/.test(o.textContent)))
  assert.equal(await w.inputValue('#crew'),'1')
  assert.ok(await p.isEnabled('#expedition'))
  for(const {frames} of [owner,watcher]){
    const end=frames.at(-1)
    assert.ok(frames.some(group=>group[3].journey&&group[0].phase==='Cutting'))
    assert.ok(end.every(worker=>worker.wood===10&&worker.load===0))
    assert.equal(end[3].journey,null)
    assert.equal(end[1].tick,0)
    assert.equal(end[2].tick,0)
  }
  assert.deepEqual(owner.frames.at(-1),watcher.frames.at(-1))
  assert.deepEqual(errors,[])
  console.log('Independent selection, delivery and recall',owner.frames.at(-1).map(w=>[w.tick,w.wood,w.phase]))
}finally{await browser.close()}
