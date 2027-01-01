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
async function destination(page,x,z){
  await page.click('#expedition')
  const map=page.locator('#destination #world')
  await map.waitFor()
  const box=await map.boundingBox()
  const d=Math.hypot(x,z),a=d/2048
  const pixels=box.height*.5*Math.sin(a)/((1.78-Math.cos(a))*Math.tan(19*Math.PI/180))
  await map.click({position:{x:box.width/2+x/d*pixels,y:box.height/2-z/d*pixels}})
  await page.waitForSelector('#destination',{state:'hidden'})
}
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
  const select=(page,id)=>page.selectOption('#crew',String(id-1))
  const z=spatial?145:45
  for(const id of [4,2,3,1]){
    await select(p,id)
    await destination(p,(id-2.5)*12,z)
    await status(p,'[data-citizen="'+id+'"][data-phase=Travelling]')
    if(id===4)await status(w,'[data-citizen="4"][data-phase=Travelling]')
    assert.equal(await w.inputValue('#crew'),'3')
  }
  for(const page of [p,w])await page.waitForFunction(()=>[...document.querySelectorAll('#crew option')].every(o=>/Ziel erreicht|At destination/.test(o.textContent)),null,{timeout:85000})
  assert.ok(await p.isDisabled('#north'))
  assert.ok(await w.isHidden('#recall'))
  for(const id of [1,3,2,4]){
    await select(w,5-id)
    await select(p,id)
    if(spatial)await Promise.all([remote(p,id,true),remote(w,5-id,true)])
  }
  if(spatial){
    await p.screenshot({path:'build/planet-atlas/multi-owner.jpg',quality:90})
    await w.screenshot({path:'build/planet-atlas/multi-watch.jpg',quality:90})
  }
  await p.click('#recall')
  await status(p,'[data-phase=Recalling]')
  await status(p,'[data-phase=Idle]',85000)
  await status(w,'[data-citizen="1"][data-phase=Stationed]')
  assert.deepEqual(owner.frames.at(-1).map(w=>!!w.journey),[true,true,true,false])
  for(const id of [2,3,1]){
    await select(p,id)
    await p.click('#recall')
    await status(p,'[data-phase=Recalling]')
  }
  for(const page of [p,w])await page.waitForFunction(()=>[...document.querySelectorAll('#crew option')].every(o=>/Bereit|Idle/.test(o.textContent)),null,{timeout:85000})
  for(const {frames} of [owner,watcher]){
    assert.ok(frames.some(group=>group.every(w=>!!w.journey)))
    assert.ok(frames.at(-1).every(w=>!w.journey&&w.tick>0))
  }
  assert.deepEqual(owner.frames.at(-1),watcher.frames.at(-1))
  assert.deepEqual(errors,[])
  console.log('Four independent round trips',owner.frames.at(-1).map(w=>w.tick))
}finally{await browser.close()}
