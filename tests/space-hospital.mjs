import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const dir='build/space-hospital'
await mkdir(dir,{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-gpu-compositing']})

async function run(lang){
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.setDefaultTimeout(33000)
  await page.addInitScript(lang=>localStorage.setItem('language',lang),lang)
  const errors=[],queued=new Map()
  let state
  const hospital=()=>state?.entities.find(e=>e.owner===0&&e.type==='hospital')
  const player=()=>state.players[0]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.type==='error')errors.push(packet.message)
    if(packet.type==='state'){
      state=packet.game
      for(const job of hospital()?.queue??[])queued.set(job.kind,job.total)
    }
  }))
  async function wait(condition,label){
    const limit=Date.now()+33000
    while(!condition()){
      assert.deepEqual(errors,[])
      if(Date.now()>limit)throw Error(lang+' timeout '+label)
      await page.waitForTimeout(70)
    }
  }
  const name=lang==='de'?'Weltraumhafen-Reparatur':'Space Dock Repair'
  const effect=lang==='de'?'Weltraumreparatur · +8 TP/s · 11 m':'Space dock repair · +8 HP/s · 11 m'
  const button=()=>page.getByRole('button',{name:name+' · 250 Gold + 250 '+(lang==='de'?'Eisen':'Iron'),exact:true})
  const snap=file=>page.screenshot({path:dir+'/'+lang+'-'+file+'.jpg',quality:86})
  try{
    await page.goto(origin+'/?room=space-hospital-'+lang+'-'+Date.now()+
      '&profile=AoC&startEpoch=15&stock=deathmatch'+(process.env.LITE?'&lite=1':''))
    await page.locator('#status').getByText(/online/).waitFor()
    await page.mouse.move(510,330)
    await page.mouse.down()
    await page.mouse.move(650,398,{steps:6})
    await page.mouse.up()
    await page.getByRole('button',{name:/^Hospital/}).click()
    // Compiling the first placement preview can stall software rendering.
    // Wait for the browser to process a newer snapshot after hovering the site.
    await page.mouse.move(280,399)
    const previewTick=state.tick
    await wait(()=>state.tick>previewTick,'fresh placement state')
    await page.mouse.click(280,399)
    await wait(()=>hospital()?.buildLeft===0,'construction')
    const {id,x,z}=hospital()
    assert.equal(state.settings.profile,'AoC')
    assert.equal(player().epoch,15)
    assert.ok(!player().tech.includes('spaceDockRepair'))
    assert.equal(await page.locator('#info').getByText(/Weltraumreparatur|Space dock repair/).count(),0)
    await page.mouse.click(280,399)
    const option=button()
    await option.waitFor()
    assert.equal(await option.getAttribute('title'),effect+' · 5 s')
    await snap('available')
    const [food,gold,iron]=[player().food,player().gold,player().iron]
    await option.click()
    await wait(()=>player().tech.includes('spaceDockRepair'),'spaceDockRepair')
    assert.equal(queued.get('spaceDockRepair'),50)
    assert.deepEqual([player().food,player().gold,player().iron],[food,gold-250,iron-250])
    await button().waitFor({state:'detached'})
    const info=page.locator('#info').getByText(new RegExp(effect.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')))
    await info.waitFor()
    await snap('researched')
    page.once('websocket',()=>{state=undefined})
    await page.reload()
    await page.locator('#status').getByText(/online/).waitFor()
    await wait(()=>hospital()?.id===id,'restored hospital')
    assert.deepEqual([hospital().x,hospital().z],[x,z])
    assert.equal(player().tech.filter(t=>t==='spaceDockRepair').length,1)
    await page.mouse.click(280,399)
    await info.waitFor()
    assert.equal(await button().count(),0)
    await snap('restored')
    assert.deepEqual(errors,[])
    console.log('AoC XV',lang,'spaceDockRepair 50 ticks,',gold-250,'gold,',iron-250,'iron after reload')
  }catch(err){
    await snap('failed')
    throw err
  }finally{await page.close()}
}
try{
  await run('de')
  await run('en')
}finally{await browser.close()}
