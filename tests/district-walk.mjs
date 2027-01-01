import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir='build/planet-atlas',origin=process.env.EARTH_URL??'http://127.0.0.1:8080'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const errors=[]
async function open(url){
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  const frames=[]
  page.on('pageerror',err=>{errors.push(err.message);console.error(err.message)})
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('websocket',s=>s.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.workers)frames.push(packet.workers)
    if(packet.rejected)errors.push('Order rejected')
  }))
  await page.goto(url)
  return {page,frames}
}
const shot=(p,name)=>p.screenshot({path:dir+'/walk-'+name+'.jpg',quality:94})
try{
  const owner=await open(origin+'/planet.html?seed=42&atlas=1&body=0&radius=2048&seats=8')
  const p=owner.page
  await p.click('#camp')
  await p.click('#plan')
  await p.waitForSelector('#timber[data-phase=Idle]')
  const other=await open((await p.getAttribute('#observe','href')).replace('#watch','&lang=en#watch'))
  await other.page.waitForSelector('#timber[data-phase=Idle]')
  await other.page.selectOption('#crew','1')
  await p.bringToFront()
  const phase=state=>p.waitForSelector('#timber[data-phase='+state+']')
  const select=i=>p.selectOption('#crew',String(i))
  const map=p.locator('#siteMap')
  const walk=async(x,z)=>{
    const {width,height}=await map.boundingBox()
    await map.click({button:'right',position:{x:width*(.5+x/38),y:height*(.5+z/38)}})
    await phase('Walking')
  }
  await select(3)
  await p.click('#logging')
  await phase('Outbound')
  await select(0)
  await walk(-4.625,-14.75)
  await select(1)
  await walk(-7.125,-14.75)
  await other.page.waitForSelector('#timber[data-phase=Walking]')
  assert.ok(await other.page.isHidden('#stopWood'))
  await p.mouse.move(1,1)
  await shot(p,'cross')
  await phase('Idle')
  await select(0)
  await phase('Idle')
  for(const {frames} of [owner,other]){
    assert.ok(frames.some(g=>g[3].phase==='Outbound'))
    const crossing=frames.find(g=>g[0].walk&&g[1].walk&&['Outbound','Cutting'].includes(g[3].phase))
    assert.ok(crossing)
    for(const i of [0,1]){
      const [x,z]=crossing[i].walk
      assert.ok(Math.hypot(x-(i?-7.125:-4.625),z+14.75)<.15)
      const [a,b]=owner.frames.at(-1)[i].at
      assert.ok(Math.hypot(a-x,b-z)<1e-6)
    }
  }
  await select(2)
  await walk(1,-16)
  await p.click('#stopWood')
  await phase('Idle')
  const stopped=owner.frames.at(-1)[2].at
  assert.ok(Math.hypot(stopped[0]-1,stopped[1]+16)>1)
  if(process.env.GPU){
    await p.click('#view3d')
    const canvas=p.locator('#village[data-trees="12"]:visible')
    await canvas.waitFor({timeout:60000})
    await canvas.click({button:'right',position:{x:290,y:840}})
    await phase('Walking')
    const goal=owner.frames.at(-1)[2].walk
    assert.ok(goal[0]>3&&goal[1]<-10)
    await shot(p,'ground')
    await phase('Idle')
    const [x,z]=owner.frames.at(-1)[2].at
    assert.ok(Math.hypot(goal[0]-x,goal[1]-z)<1e-6)
  }
  for(const {page,frames} of [owner,other]){
    await page.waitForFunction(()=>+document.getElementById('timber').dataset.wood>=10,null,{timeout:45000})
    for(const group of frames){
      for(const [i,w] of group.entries())for(const prev of group.slice(0,i)){
        assert.ok(Math.hypot(w.at[0]-prev.at[0],w.at[1]-prev.at[1])>=.7-1e-7)
      }
    }
  }
  assert.equal(await other.page.inputValue('#crew'),'1')
  assert.deepEqual(owner.frames.at(-1).slice(0,3),other.frames.at(-1).slice(0,3))
  assert.deepEqual(errors,[])
  console.log('Crossing, stop, observer and independent delivery',owner.frames.at(-1).map(w=>w.at))
}finally{await browser.close()}
