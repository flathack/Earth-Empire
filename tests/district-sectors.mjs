import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const origin=process.env.EARTH_URL??'http://127.0.0.1:8080'
const spatial=!!process.env.GPU
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:spatial?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const errors=[]
async function open(url){
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  const frames=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('websocket',s=>s.on('framereceived',({payload})=>{
    const {worker}=JSON.parse(payload)
    if(worker)frames.push(worker)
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
async function trip(body,radius,seed,seat){
  const owner=await open(origin+'/planet.html?atlas=1&seed='+seed+'&body='+body+'&radius='+radius+'&seats=8')
  for(let i=0;i<=seat;i++)await owner.page.click('#camp')
  await owner.page.click('#plan')
  await owner.page.waitForSelector('#timber[data-phase=Idle]')
  const link=await owner.page.getAttribute('#observe','href')
  assert.ok(link.endsWith('-'+seat))
  const other=await open(link.replace('#watch','&lang=en#watch'))
  const clients=[owner,other]
  await Promise.all(clients.map(async({page})=>{
    await page.waitForSelector('#timber[data-phase=Idle]')
    if(spatial){
      await page.click('#view3d')
      await page.waitForSelector('#village[data-trees="12"]:visible')
      await page.click('#followWorker')
    }
  }))
  await owner.page.click('#logging')
  for(const phase of ['Cutting','Returning']){
    await Promise.all(clients.map(async({page})=>{
      const w=owner.frames[0]
      await page.waitForSelector((spatial?'#village':'#timber')+'[data-phase='+phase+']',{timeout:45000})
      if(phase==='Cutting'&&spatial){
        assert.notEqual(await page.getAttribute('#village','data-sector'),w.town.sector.join('/'))
      }
    }))
    if(spatial)await owner.page.screenshot({path:'build/planet-atlas/sector-'+body+'-'+phase+'.jpg',quality:94})
  }
  await Promise.all(clients.map(({page})=>page.waitForSelector('#timber[data-wood="10"]')))
  const delivery=owner.frames.find(w=>w.wood===10)
  assert.deepEqual(delivery,other.frames.find(w=>w.wood===10))
  for(const {frames,page} of clients){
    const first=frames.find(w=>w.phase==='Outbound')
    const crossed=new Set()
    let last=first
    for(const w of frames.slice(frames.indexOf(first))){
      assert.equal(w.tree,11)
      assert.deepEqual(w.source,first.source)
      assert.deepEqual(w.town,first.town)
      assert.equal(w.location.body,body)
      assert.equal(w.location.radius,radius)
      assert.equal(w.stock[11]+w.load+w.wood,500)
      const n=normal(w.location),prev=normal(last.location)
      if(body===1)assert.ok(n[1]>.98)
      assert.ok(radius*Math.hypot(...n.map((x,i)=>x-prev[i]))<=.36*(w.tick-last.tick)+1e-7)
      if(String(w.location.sector)!==String(last.location.sector))crossed.add(w.phase+'/'+w.load)
      if(w.wood)break
      last=w
    }
    assert.ok(crossed.has('Outbound/0')&&crossed.has('Returning/10'))
    assert.deepEqual(delivery.location.sector,first.town.sector)
    assert.equal(delivery.load,0)
    await page.close()
  }
  console.log({body,seat,tick:delivery.tick,home:delivery.town.sector,tree:delivery.source.sector,spatial})
}
try{
  await mkdir('build/planet-atlas',{recursive:true})
  await trip(0,2048,0,0)
  await trip(1,384,2,7)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
