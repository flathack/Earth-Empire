import {gunzipSync} from 'node:zlib'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--enable-unsafe-swiftshader','--disable-gpu-compositing']})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const room='shape-'+Date.now()
const errors=[]

async function open(lang,url){
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.setDefaultTimeout(20000)
  const client={page,game:null}
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
    const msg=JSON.parse(typeof payload==='string'?payload:gunzipSync(payload).toString())
    if(msg.type==='error')errors.push(msg.message)
    if(msg.type==='state')client.game=msg.game
  }))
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
  const host=await open('de',origin+'/?lang=de')
  await host.page.click('#home [data-mode=multi]')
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
  await host.page.click('#lobby [type=submit]')
  await host.page.locator('#waiting[open]').waitFor()
  await host.page.locator('#waiting-settings').filter({hasText:/Rechteckige Karte · Mittelmeer/}).waitFor()
  const invite=new URL(await host.page.inputValue('#invite'))
  assert.equal(invite.searchParams.get('room'),room)
  assert.equal(invite.searchParams.get('lobby'),'1')
  assert.equal(invite.searchParams.get('mapShape'),'rectangle')

  // Join in English and verify server preserves the host's authoritative shape even if URL requests globe.
  invite.searchParams.set('lang','en')
  invite.searchParams.set('mapShape','globe')
  invite.searchParams.set('frameProbe','1')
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
  await guest.page.reload()
  await guest.page.locator('#status').filter({hasText:/2\/2 online/}).waitFor()
  assert.equal(guest.game.settings.mapShape,'rectangle')
  assert.equal(guest.game.mapShapeVersion,1)
  assert.deepEqual(errors,[])
  console.log(room,'DE/EN map shape lobby, invite link, server authority and reconnect passed')
}finally{
  await browser.close()
}
