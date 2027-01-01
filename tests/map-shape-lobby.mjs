import {gunzipSync} from 'node:zlib'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--enable-unsafe-swiftshader','--disable-gpu-compositing']})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const room='shape-'+Date.now()
const errors=[]

async function open(lang,url){
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.setDefaultTimeout(20000)
  const client={page,game:null,online:[],socket:null,connections:0,applied:0}
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('websocket',socket=>{
    if(new URL(socket.url()).pathname!=='/ws')return
    client.socket=socket
    client.connections++
    client.applied=0
    socket.on('framesent',({payload})=>{
      if(client.socket!==socket||typeof payload!=='string')return
      const msg=JSON.parse(payload)
      if(msg.type==='applied')client.applied=msg.receipt
    })
    client.game=null
    client.firstTick=null
    client.online=[]
    socket.on('framereceived',({payload})=>{
      if(client.socket!==socket)return
      const msg=JSON.parse(typeof payload==='string'?payload:gunzipSync(payload).toString())
      if(msg.type==='error')errors.push(msg.message)
      if(msg.type==='state'){
        client.game=msg.game
        client.firstTick??=msg.game.tick
        client.online=msg.online
      }
    })
  })
  if(lang==='en'){
    await page.addInitScript(()=>{
      window.renderCount=0
      document.addEventListener('earth-render',()=>window.renderCount++,true)
    })
  }
  await page.goto(url)
  return client
}

try{
  const host=await open('de',origin+'/?lang=de'+(process.env.GPU?'':'&lite=1'))
  await host.page.click('#home [data-mode=multi]')
  assert.equal(await host.page.inputValue('[name=mapShape]'),'globe')
  await host.page.selectOption('[name=mapShape]','rectangle')
  await host.page.fill('[name=room]',room)
  await host.page.fill('[name=count]','2')
  await host.page.check('[name=lobby]')
  await host.page.selectOption('[name=mapType]','generated')
  await host.page.selectOption('[name=terrainKind]','1')
  await host.page.selectOption('[name=mapSize]','2')
  await host.page.fill('[name=seed]','42')
  assert.equal(await host.page.locator('[name=mapShape]').isVisible(),true)
  assert.equal(await host.page.locator('[name=mapShape]').inputValue(),'rectangle')
  assert.equal(await host.page.locator('[name=mapShape] option[value=globe]').isDisabled(),false)
  // Both software contexts render the actual map in the game's low quality
  // mode. Keep the simulation, reconnect and receipt deadlines unchanged.
  if(!process.env.GPU)await host.page.locator('#lobby form').evaluate(form=>{
    const cap=document.createElement('input')
    cap.type='hidden'
    cap.name='fps'
    cap.value='1'
    form.append(cap)
  })
  await host.page.click('#lobby [type=submit]')
  await host.page.locator('#waiting[open]').waitFor()
  await host.page.locator('#waiting-settings').filter({hasText:/Rechteckige Karte · Mittelmeer/}).waitFor()
  const invite=new URL(await host.page.inputValue('#invite'))
  assert.equal(invite.searchParams.get('room'),room)
  assert.equal(invite.searchParams.get('lobby'),'1')
  assert.equal(invite.searchParams.get('mapShape'),'rectangle')
  assert.equal(invite.searchParams.get('mapShapeVersion'),'1')

  // Join in English and verify server preserves the host's authoritative shape even if URL requests globe.
  invite.searchParams.set('lang','en')
  invite.searchParams.set('mapShape','globe')
  invite.searchParams.set('frameProbe','1')
  if(!process.env.GPU){
    invite.searchParams.set('fps','1')
    invite.searchParams.set('lite','1')
  }
  const guest=await open('en',invite.href)
  await guest.page.locator('#waiting[open]').waitFor()
  await guest.page.locator('#waiting-settings').filter({hasText:/Rectangular map · Mediterranean/}).waitFor()
  assert.equal(host.game.settings.mapShape,'rectangle')
  assert.equal(guest.game.settings.mapShape,'rectangle')
  assert.equal(host.game.mapShapeVersion,1)
  assert.equal(guest.game.mapShapeVersion,1)

  // Let the renderer run behind the modal if the scene was started prematurely.
  await guest.page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  assert.equal(await guest.page.evaluate(()=>window.renderCount),0,'map rendered behind waiting room')
  await guest.page.click('#ready')
  await host.page.bringToFront()
  await host.page.click('#ready')
  await host.page.click('#start-match')
  await host.page.locator('#waiting').waitFor({state:'hidden'})
  await guest.page.bringToFront()
  await guest.page.waitForFunction(()=>window.renderCount>0)
  const oldSocket=guest.socket
  const tick=guest.game.tick
  await guest.page.reload()
  // Separate transport, visible HUD and completed render. With two SwiftShader
  // contexts a WebGL pass can delay browser automation even after the DOM changed.
  const timeout=process.env.GPU?20000:60000
  // The host can still display the pre-reload roster while disconnect and
  // reconnect packets are queued. Require both streams to advance first.
  const deadline=Date.now()+timeout
  while(guest.socket===oldSocket||host.game?.tick<=guest.firstTick||[host,guest].some(c=>!c.game||c.game.tick<=tick||c.online.length!==2)){
    assert.ok(Date.now()<deadline,'Missing live seats after reload: '+JSON.stringify(
      [host,guest].map(c=>({tick:c.game?.tick,online:c.online}))))
    await delay(50)
  }
  await Promise.all([host,guest].map(async (client,seat)=>{
    try{
      await client.page.locator('#status').filter({hasText:/2\/2 online/}).waitFor({timeout})
      await client.page.locator('#waiting').waitFor({state:'hidden',timeout})
    }catch(error){
      console.error('Reconnect HUD', {seat,tick:client.game?.tick,online:client.online,
        connections:client.connections,applied:client.applied,closed:client.socket.isClosed(),errorCount:errors.length})
      throw error
    }
  }))
  await guest.page.waitForFunction(()=>window.renderCount>0,null,{timeout})
  assert.notEqual(guest.socket,oldSocket)
  for(const client of [host,guest]){
    assert.deepEqual([...client.online].sort(),[0,1])
    assert.ok(client.game.tick>tick)
  }
  // The new client must process at least one full receive window. A
  // second automatic reconnect must not mask a disconnect during rendering.
  const processed=Date.now()+timeout
  while(guest.applied<4){
    assert.ok(Date.now()<processed,'Guest stopped processing live snapshots')
    await delay(50)
  }
  assert.equal(host.connections,1)
  assert.equal(guest.connections,2)
  for(const client of [host,guest]){
    assert.equal(client.socket.isClosed(),false)
    assert.deepEqual([...client.online].sort(),[0,1])
  }
  assert.equal(guest.game.settings.mapShape,'rectangle')
  assert.equal(guest.game.mapShapeVersion,1)
  assert.deepEqual(errors,[])
  console.log(room,'DE/EN map shape lobby, invite link, server authority and reconnect passed')
}finally{
  await browser.close()
}
