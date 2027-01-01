import {execFileSync} from 'node:child_process'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const scout=Number(process.env.SCOUT??1)
assert.ok(Number.isInteger(scout)&&scout>=1&&scout<=4)
const origin=process.env.EARTH_URL??'http://127.0.0.1:8080'
const spatial=!!process.env.GPU
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:spatial?
  ['--enable-precise-memory-info','--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const errors=[]
async function open(url){
  const page=await browser.newPage({viewport:spatial?{width:1920,height:1080}:{width:960,height:540}})
  const frames=[]
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('websocket',s=>s.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload)
    if(!packet.workers)return
    if(JSON.stringify(packet.worker)!==JSON.stringify(packet.workers[0]))errors.push('unstable worker ID')
    if(packet.workers.some((w,i)=>i!==scout-1&&w.tick!==0))errors.push('wrong citizen moved')
    frames.push(packet.workers[scout-1])
  }))
  await page.goto(url)
  return {page,frames}
}
async function measure(label,pair){
  const heaps=await Promise.all(pair.map(({page})=>page.evaluate(()=>performance.memory?.usedJSHeapSize)))
  let gpuMiB=null
  if(process.env.NVIDIA){
    const cdp=await browser.newBrowserCDPSession()
    const {processInfo}=await cdp.send('SystemInfo.getProcessInfo')
    await cdp.detach()
    const ids=processInfo.filter(p=>p.type.toLowerCase()==='gpu').map(p=>p.id)
    const rows=execFileSync('nvidia-smi',['pmon','-s','m','-c','1'],{encoding:'utf8'}).trim().split('\n')
    const matches=rows.map(row=>row.trim().split(/\s+/)).filter(row=>ids.includes(+row[1]))
    gpuMiB=matches.reduce((n,row)=>n+Number(row[3]),0)
    assert.ok(gpuMiB>0,'Missing Chromium GPU process in nvidia-smi')
  }
  console.log(label,{heaps,gpuMiB})
}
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
async function run(){
  await mkdir('build/planet-atlas',{recursive:true})
  const owner=await open(origin+'/planet.html?seed=42&atlas=1&body=0&radius=2048&seats=8')
  const p=owner.page
  await p.click('#camp')
  await p.click('#plan')
  await p.waitForSelector('#timber[data-phase=Idle]')
  const other=await open(await p.getAttribute('#observe','href'))
  const pair=[owner,other]
  for(const {page} of pair){
    await page.click('#view3d')
    await page.waitForSelector('#village[data-trees="12"]',{timeout:60000})
  }
  assert.ok(await other.page.isHidden('#expedition'))
  await p.selectOption('#crew',String(scout-1))
  await measure('camp',pair)
  await destination(p,0,550)
  await p.waitForSelector('#village[data-phase=Travelling]',{timeout:10000})
  console.log('Initial',owner.frames.at(-1).journey)
  await p.waitForFunction(()=>+document.querySelector('#village').dataset.tick>=50)
  await destination(p,100,580)
  await p.waitForSelector('#village[data-remote=true]',{timeout:55000})
  console.log('Remote',owner.frames.at(-1).journey)
  await p.screenshot({path:'build/planet-atlas/expedition.jpg',quality:94})
  for(const {page} of pair){
    await page.waitForSelector('#village[data-remote=true][data-following=true][data-citizen="'+scout+'"]')
    const counts=await page.locator('#village').evaluate(c=>[c.dataset.grass,c.dataset.rocks,c.dataset.grove,c.dataset.halls].map(Number))
    console.log('Window counts',counts)
    assert.ok(counts.every(n=>n>0))
  }
  await measure('first window',pair)
  const timing=await p.evaluate(async()=>{
    const times=[]
    let last=performance.now()
    const before=performance.memory?.usedJSHeapSize
    for(let i=0;i<650;i++){
      await new Promise(requestAnimationFrame)
      const now=performance.now()
      times.push(now-last);last=now
    }
    const after=performance.memory?.usedJSHeapSize
    times.sort((a,b)=>a-b)
    return {before,after,fps:650000/times.reduce((a,b)=>a+b),median:times[325],p95:times[617],max:times.at(-1)}
  })
  console.log('Timings',timing)
  if(process.env.GROVE_SAMPLE==='1'){
    await measure('moving',pair)
    await p.screenshot({path:'build/planet-atlas/forest-moving.jpg',quality:94})
    for(const {page} of pair){
      assert.ok(+await page.getAttribute('#village','data-grove')>0)
      assert.ok(+await page.getAttribute('#village','data-loads')>=2)
    }
    assert.deepEqual(errors,[])
    return
  }
  await Promise.all(pair.map(({page})=>page.waitForSelector('#village[data-phase=Stationed]',{timeout:240000})))
  const arrived=owner.frames.at(-1)
  assert.deepEqual(arrived,other.frames.at(-1))
  assert.ok(arrived.journey.travelled>=500)
  assert.notDeepEqual(arrived.journey.target,owner.frames.find(w=>w.journey).journey.target)
  for(const {page,frames} of pair){
    assert.ok(new Set(frames.map(w=>String(w.location.sector))).size>6)
    assert.ok(+await page.getAttribute('#village','data-loads')>15)
  }
  await measure('destination',pair)
  await p.screenshot({path:'build/planet-atlas/expedition-end.jpg',quality:94})
  console.log('Stationed',arrived.tick,arrived.journey.travelled)
  await p.waitForTimeout(600)
  assert.equal(owner.frames.at(-1).tick,arrived.tick)
  await p.click('#recall')
  await p.waitForSelector('#village[data-phase=Recalling]')
  await Promise.all(pair.map(({page})=>page.waitForSelector('#village[data-phase=Idle][data-remote=false]',{timeout:240000})))
  await measure('returned',pair)
  for(const {page,frames} of pair){
    const worker=frames.at(-1)
    assert.equal(await page.inputValue('#crew'),String(scout-1))
    assert.ok(Math.hypot(worker.at[0]+6-1.3*(scout-1),worker.at[1]+7)<1e-6)
  }
  console.log('Home',owner.frames.at(-1).tick)
  await p.click('#logging')
  await Promise.all(pair.map(({page})=>page.waitForSelector('#timber[data-wood="10"]',{timeout:45000})))
  assert.deepEqual(errors,[])
  console.log('Wood delivered',owner.frames.at(-1).tick)
}
try{await run()}finally{await browser.close()}
