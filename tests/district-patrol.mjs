import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const scout=Number(process.env.SCOUT??1)
assert.ok(Number.isInteger(scout)&&scout>=1&&scout<=4)
const origin=process.env.EARTH_URL??'http://127.0.0.1:8080'
const spatial=!!process.env.GPU
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:spatial?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const errors=[]
async function open(url){
  const page=await browser.newPage({viewport:spatial?{width:1920,height:1080}:{width:960,height:540}})
  const frames=[]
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
function normal({sector:[face,col,row],uv,radius}){
  const a=face>>1,n=[],size=2**Math.ceil(Math.log2(radius/32))
  n[a]=face%2?-1:1
  n[(a+1)%3]=2*(col+uv[0])/size-1
  n[(a+2)%3]=2*(row+uv[1])/size-1
  return n.map(x=>x/Math.hypot(...n))
}
async function trip(seed,seat,direction,distance){
  const owner=await open(origin+'/planet.html?atlas=1&seed='+seed+'&body=1&radius=384&seats=8')
  for(let i=0;i<seat;i++)await owner.page.click('#camp')
  await owner.page.click('#plan')
  await owner.page.waitForSelector('#timber[data-phase=Idle]')
  const link=await owner.page.getAttribute('#observe','href')
  const spectator=await open(link.replace('#watch','&lang=en#watch'))
  const clients=[owner,spectator]
  await Promise.all(clients.map(async({page})=>{
    await page.waitForSelector('#timber[data-phase=Idle]')
    await page.click('#view3d')
    await page.waitForSelector('#village[data-trees="12"]:visible',{timeout:60000})
  }))
  assert.ok(await spectator.page.isHidden('#north'))
  assert.ok(await spectator.page.isHidden('#south'))
  await owner.page.selectOption('#crew',String(scout-1))
  await owner.page.click('#'+direction)
  await Promise.all(clients.map(({page})=>page.waitForSelector('#village[data-phase=Exploring][data-following=true][data-citizen="'+scout+'"]',{timeout:45000})))
  if(seed!==0){
    await owner.page.waitForFunction(()=>Math.abs(+document.querySelector('#village').dataset.latitude)>89.7,null,{timeout:45000})
    await owner.page.screenshot({path:'build/planet-atlas/patrol-'+seed+'-pole.jpg',quality:94})
  }
  await spectator.page.waitForSelector('#village[data-phase=Homeward][data-following=true]',{timeout:60000})
  await spectator.page.screenshot({path:'build/planet-atlas/patrol-'+seed+'-return.jpg',quality:94})
  await Promise.all(clients.map(({page})=>page.waitForSelector('#village[data-phase=Idle][data-following=true]',{timeout:65000})))
  for(const {frames} of clients){
    const steps=frames.filter(w=>w.patrol)
    const target=steps[0].patrol.target
    let peak=0,crossed=false
    for(const [i,w] of steps.entries()){
      assert.deepEqual(w.patrol.target,target)
      assert.equal(w.patrol.stopped,false)
      const prev=steps[i-1]??w
      const n=normal(w.location),p=normal(prev.location)
      assert.ok(384*Math.hypot(...n.map((x,j)=>x-p[j]))<=.36*(w.tick-prev.tick)+1e-7)
      if(w.phase==='Exploring'&&prev.phase==='Exploring'){
        assert.ok(w.patrol.heading.reduce((s,v,j)=>s+v*prev.patrol.heading[j],0)>.999)
      }
      peak=Math.max(peak,Math.abs(w.patrol.latitude))
      crossed||=w.location.sector[0]!==prev.location.sector[0]
    }
    assert.ok(seed===0?crossed:peak>89.96)
    assert.ok(Math.abs(Math.max(...steps.map(w=>Math.abs(w.at[1])))-distance)<.01)
    assert.ok(Math.abs(Math.abs(steps.at(-1).at[1])-18)<1e-6)
  }
  assert.deepEqual(owner.frames.at(-1),spectator.frames.at(-1))
  console.log({seed,seat,direction,distance,tick:owner.frames.at(-1).tick})
  await owner.page.click('#logging')
  await spectator.page.waitForSelector('#village[data-phase=Outbound]')
  for(const {page} of clients)await page.close()
}
try{
  await mkdir('build/planet-atlas',{recursive:true})
  if(process.env.SOUTH)await trip(22,3,'south',94.08783)
  else{
    await trip(2,8,'north',57.96279)
    if(!process.env.SMOKE)await trip(0,3,'south',83)
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
