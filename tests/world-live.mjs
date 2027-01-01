// Run against a fresh Docker server. The host watches the entire live map,
// while a human seat and a computer play with normal fog of war.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const seed=Number(process.env.MAP_SEED??42)
const dir='build/world-live-'+(process.env.WORLD_RUN??'current')+'-'+seed
await mkdir(dir,{recursive:true})
const origin=process.env.EARTH_URL??'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--enable-unsafe-swiftshader','--disable-gpu-compositing']})
const errors=[]
async function open(){
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  page.setDefaultTimeout(60000)
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  return page
}
try{
  const host=await open(),guest=await open()
  // Keep the timing probes in this tab, including for comparison with
  // older server images. Capture CPU wall time, not asynchronous GPU work.
  await host.addInitScript(()=>{
    window.samples={}
    window.record=(name,start)=>{
      if(window.collecting)(samples[name]??=[]).push(performance.now()-start)
    }
  })
  await host.route('**/view.js',async route=>{
    const response=await route.fetch()
    let body=await response.text()
    for(const [marker,code] of [
      ['    cells.prepare(eye,eye===camera?sun:null)',"const cellStart=performance.now();$&;if(eye===camera)window.record('cells',cellStart)"],
      ['    forest.prepare(trees,camera)',"const batchStart=performance.now();$&;window.record('batch',batchStart);window.drawStart=performance.now()"],
      ['    try{renderer.render(scene,camera)}',"    try{renderer.render(scene,camera);window.record('draw',window.drawStart)}"],
      ['    sightMode.update(camera,actors,renderer)',"const sightStart=performance.now();$&;window.record('sight',sightStart)"],
      ['  function sync(state,ids,zones){',"$& const syncStart=performance.now();window.tick=state.tick;window.mapFocus=center"],
      ['    if(viewer>=0)schedulePreload(state,viewer,byId)',"$&;window.record('sync',syncStart);window.resources=resources.length"]
    ]){
      assert.ok(body.includes(marker),marker)
      body=body.replace(marker,code)
    }
    await route.fulfill({response,body})
  })
  await guest.route('**/view.js',async route=>{
    const response=await route.fetch()
    const body=(await response.text()).replace('  function sync(state,ids,zones){','$& window.guestTick=state.tick;')
    await route.fulfill({response,body})
  })
  await host.goto(origin+'/?room=world-'+Date.now()+'&count=3&lobby=1&observe=1&frameProbe=1&mapType=generated&terrainKind=1&mapSize=9&seed='+seed)
  await host.waitForSelector('#waiting[open]')
  await guest.goto(await host.inputValue('#invite'))
  await guest.waitForSelector('#waiting[open]')
  await host.selectOption('[data-slot="2"]','computer')
  await host.waitForFunction(()=>document.querySelector('[data-slot="2"]').value==='computer')
  await guest.click('#ready')
  await host.click('#ready')
  await host.click('#start-match')
  await host.locator('#age').getByText('Beobachter').waitFor()
  await guest.locator('#population').getByText('6/200').waitFor()
  await guest.getByRole('button',{name:/^Handaxt/}).click()
  await guest.locator('#stock').getByText('1100').waitFor()
  await host.bringToFront()
  const cdp=await host.context().newCDPSession(host)
  for(const name of ['overview','pan']){
    const guestStart=await guest.evaluate(()=>window.guestTick)
    const stats=await host.evaluate(async pan=>{
      const canvas=document.querySelector('#world')
      window.mapFocus.set(0,0,0)
      canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:10000}))
      const next=()=>new Promise(resolve=>canvas.addEventListener('earth-render',resolve,{once:true}))
      for(let i=0;i<20;i++)await next()
      window.samples={interval:[]}
      window.collecting=true
      const first=window.tick,start=performance.now()
      let last=start,min=0,max=0
      while(last-start<5000){
        await next()
        const now=performance.now()
        samples.interval.push(now-last)
        last=now
        if(pan){
          const x=window.mapFocus.x=645*Math.sin((now-start)*Math.PI/1500)
          min=Math.min(min,x);max=Math.max(max,x)
        }
      }
      window.collecting=false
      const times={}
      for(const [key,values] of Object.entries(samples)){
        values.sort((a,b)=>a-b)
        times[key]=[.5,.95].map(q=>+values[Math.floor(q*values.length)].toFixed(2))
      }
      return {resources:window.resources,lastTick:window.tick,ticks:window.tick-first,updates:samples.sync?.length,
        fps:+(1000*samples.interval.length/(last-start)).toFixed(1),travel:Math.round(max-min),times}
    },name==='pan')
    const guestEnd=await guest.evaluate(()=>window.guestTick)
    stats.guestTicks=guestEnd-guestStart
    stats.tickGap=guestEnd-stats.lastTick
    assert.ok(stats.guestTicks>0)
    await host.screenshot({path:dir+'/'+name+'.jpg',quality:94})
    await cdp.send('HeapProfiler.collectGarbage')
    const heap=await cdp.send('Runtime.getHeapUsage')
    console.log(JSON.stringify({seed,name,...stats,heapMiB:+(heap.usedSize/1048576).toFixed(2),
      buffersMiB:+(heap.backingStorageSize/1048576).toFixed(2)}))
    assert.ok(stats.resources>18000&&stats.ticks>0&&stats.updates>1)
    if(name==='pan')assert.ok(stats.travel>1250)
  }
  await guest.reload()
  await guest.locator('#population').getByText('6/200').waitFor()
  assert.deepEqual(errors,[])
}finally{await browser.close()}
