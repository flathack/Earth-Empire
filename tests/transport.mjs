import {inspectSelection} from './helpers/hud-layout.js'
import {chromium} from 'playwright'
import {installPilot} from './helpers/orders.js'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const boosted=!!process.env.FERRY_CIV
const dir=boosted?'build/transport-civ':'build/transport'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']})
const page=await browser.newPage({viewport:{width:1280,height:800}})
const en=process.env.UI_LANG==='en'
const lang=en?'en':'de'
await page.addInitScript(lang=>localStorage.setItem('language',lang),lang)
const errors=[]
let game
page.on('pageerror',err=>errors.push(err.message))
page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
  const packet=JSON.parse(payload)
  if(packet.type==='state')game=packet.game
  if(packet.type==='error')errors.push(packet.message)
}))
await page.addInitScript(installPilot)
const send=async cmd=>{
  await page.waitForFunction(()=>window.pilotReady)
  await page.evaluate(cmd=>window.play([cmd]),cmd)
}
const ship=()=>game.entities.find(e=>e.transport&&e.owner===0)
const worker=()=>game.entities.find(e=>e.id===3)
const snap=phase=>page.screenshot({path:dir+'/'+(en?'en-':'')+phase+'.jpg',quality:90})
async function wait(condition){
  const limit=Date.now()+25000
  while(!condition()){
    assert.deepEqual(errors,[])
    if(Date.now()>limit)throw Error('Timeout '+condition)
    await page.waitForTimeout(70)
  }
}
async function focus(x,z){
  await page.locator('#map').click({position:{x:Math.round(86+1.72*x),y:Math.round(86+1.72*z)}})
  await page.waitForTimeout(350)
}
try{
  const url=process.env.EARTH_URL||'http://127.0.0.1:8080'
  const room='transport-'+lang+'-'+Date.now(),profile=process.env.PROFILE||'AoC'
  if(boosted)await page.addInitScript(({room,profile})=>{
    if(sessionStorage.getItem('prepared'))return
    sessionStorage.setItem('earth:solo:'+room,JSON.stringify([
      {profile,version:15,preset:0,mask:[0,0,15*2**14]},
      {profile,version:1,preset:0,mask:1}
    ]))
    sessionStorage.setItem('prepared','1')
  },{room,profile})
  await page.goto(url+'/?room='+room+'&profile='+profile+(boosted?'&solo=1':''))
  await wait(()=>game?.tick>0)
  await send({type:'build',ids:[3],kind:'dock',x:-12.12345,z:4.23891})
  await wait(()=>game.entities.some(e=>e.type==='dock'))
  // The scripted pilot and UI each start with the sequence from welcome.
  // Rejoin when switching control between them.
  await page.reload()
  await page.waitForFunction(()=>window.pilotReady)
  await focus(-12,4)
  await page.mouse.move(640,350)
  await page.mouse.wheel(0,-920)
  await wait(()=>game.entities.some(e=>e.type==='dock'&&!e.buildLeft))
  await page.mouse.click(640,377)
  await snap('dock')
  const train=page.getByRole('button',{name:new RegExp('^'+(en?'Transport boat':'Transportboot')+' · '+(boosted?200:250)+' '+(en?'Wood':'Holz'),'i')})
  await train.waitFor({timeout:4000})
  assert.equal(await train.getAttribute('data-ferry-level'),'0')
  assert.match(await train.getAttribute('title'),boosted?/^♥ 150 · 10 .* · 7 s · 3[.,]6 m\/s$/:/ · 3 m\/s$/)
  await train.click({timeout:4000})
  await wait(()=>ship())
  const id=ship().id
  await page.waitForTimeout(250)
  await snap('launch')
  await page.mouse.click(767,451)
  assert.equal(await page.locator('#name').textContent(),en?'Citizen':'Bürger')
  await page.mouse.click(505,350,{button:'right'})
  await wait(()=>ship().passengers.length===1)
  assert(!worker())
  await page.mouse.click(505,350)
  await page.locator('#info').getByText(en?/In repair range/:/Im Reparaturbereich/).waitFor({timeout:4000})
  await snap('repair-range')
  await page.mouse.click(640,377)
  const refit=page.getByRole('button',{name:en?/^Upgrade transport boat · 30 /:/^Transportboot aufwerten · 30 Holz/})
  await refit.waitFor({timeout:4000})
  assert.equal(await refit.getAttribute('data-ferry-level'),'1')
  assert.match(await refit.textContent(),en?/Copper transport/:/Kupfertransporter/)
  assert.match(await refit.getAttribute('title'),boosted?/^♥ 250 · 10 .* · 15 s · 4[.,]2 m\/s$/:en?/ · 3\.5 m\/s$/:/ · 3,5 m\/s$/)
  await refit.click({timeout:4000})
  await wait(()=>game.entities.some(e=>e.queue?.[0]?.kind==='ferryRefit'))
  await snap('refit')
  await page.reload()
  await page.waitForFunction(()=>window.pilotReady)
  await wait(()=>ship().maxHp===(boosted?250:200))
  assert.equal(ship().ferryLevel,1)
  assert.equal(ship().passengers[0].id,3)
  await focus(-12,4)
  await page.mouse.move(640,350)
  await page.mouse.wheel(0,-920)
  await page.waitForTimeout(500)
  await page.mouse.click(505,350)
  await page.locator('#disembark').waitFor({timeout:4000})
  assert.equal(await page.locator('#relief').getAttribute('data-kind'),'transport-1')
  assert.equal(await page.locator('#name').textContent(),en?'Copper transport':'Kupfertransporter')
  if(process.env.AUTO_LANDING){
    if(process.env.MAP_LANDING){
      await page.click('#disembark')
      await page.locator('#map').click({position:{x:24,y:77}})
    }else{
      await page.mouse.wheel(0,920)
      await focus(-36,-5)
      await page.click('#disembark')
      await page.mouse.move(640,400)
      await page.locator('#notice').getByText(en?/Tentative positions/:/Plätze vorläufig/).waitFor({timeout:4000})
      await snap('preview-approach')
      await page.mouse.click(640,400)
    }
    await wait(()=>ship().order?.type==='land')
    const {x,z}=ship().order
    assert.ok(x< -30&&z<=-4)
    await page.locator('#info').getByText(en?/Approaching shore/:/Uferanfahrt/).waitFor()
    await snap('approach')
    await page.reload()
    await page.waitForFunction(()=>window.pilotReady)
    await wait(()=>worker())
    assert.equal(ship().passengers.length,0)
    assert.deepEqual([worker().x,worker().z],[x,z])
    assert.deepEqual(errors,[])
    console.log(game.settings.profile,'automatic landing after reconnect',x,z)
  }else{
    await page.reload()
    await page.waitForFunction(()=>window.pilotReady)
    await send({type:'move',ids:[id],x:-24,z:-1.6})
    await wait(()=>ship().x< -14)
    const departure=game.tick
    await page.reload()
    await wait(()=>game.tick>departure&&ship()?.passengers[0]?.id===3)
    assert(!worker())
    await wait(()=>!ship().order)
    assert.equal(ship().x,-24)
    await focus(-24,-1.6)
    await page.mouse.move(580,335)
    await page.mouse.down()
    await page.mouse.move(700,455,{steps:5})
    await page.mouse.up()
    await snap('loaded')
    await inspectSelection(page,lang,'transport')
    assert.match(await page.locator('#info').textContent(),en?/Slots 1\/10/:/Plätze 1\/10/)
    assert.doesNotMatch(await page.locator('#info').textContent(),/In repair range|Im Reparaturbereich/)
    const passengers=page.locator('#members [role=img]')
    assert.equal(await passengers.count(),1)
    assert.equal(await passengers.first().getAttribute('data-id'),'3')
    assert.match(await passengers.first().getAttribute('aria-label'),en?/^Citizen · /:/^Bürger · /)
    await passengers.first().click()
    assert.equal(await page.locator('#relief').getAttribute('data-kind'),'transport-1')
    const unload=page.getByRole('button',{name:en?'Unload':'Ausladen',exact:true})
    await unload.click()
    assert.equal(await unload.getAttribute('aria-pressed'),'true')
    await page.mouse.move(640,400)
    await page.locator('#notice').getByText(en?/Shore out of reach/:/Ufer nicht erreichbar/).waitFor({timeout:4000})
    await snap('preview-water')
    await page.mouse.move(670,330)
    await page.locator('#notice').getByText(en?/Unload now/:/Jetzt ausladen/).waitFor({timeout:4000})
    await snap('preview-ready')
    await page.keyboard.press('Escape')
    assert.ok(await page.locator('#notice').isHidden())
    assert.equal(await unload.getAttribute('aria-pressed'),'false')
    assert.equal(ship().passengers.length,1)
    if(process.env.DIRECT_LANDING)await page.mouse.click(670,330,{button:'right'})
    else{
      await unload.click()
      if(process.env.MAP_LANDING){
        await page.locator('#map').click({button:'right',position:{x:45,y:77}})
      }else await page.mouse.click(670,330)
    }
    await wait(()=>worker())
    assert.equal(ship().passengers.length,0)
    await page.locator('#members').waitFor({state:'hidden'})
    assert.equal(await passengers.count(),0)
    assert.equal(await unload.count(),0)
    assert(worker().z<=-4)
    assert.deepEqual(errors,[])
    await snap('landed')
    const fps=await page.evaluate(async()=>{
      const times=[]
      while(times.length<31)times.push(await new Promise(requestAnimationFrame))
      return Math.round(30000/(times[30]-times[0]))
    })
    console.log(game.settings.profile,browser.version(),{departure,arrival:game.tick,fps,x:worker().x,z:worker().z})
  }
}finally{await browser.close()}
