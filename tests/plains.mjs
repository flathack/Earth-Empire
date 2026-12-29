import {watchCamera,sameAngle,capture,checkReconnect} from './camera-check.mjs'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const dir='build/plains'
await mkdir(dir,{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const room='meadow-'+Date.now()
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']})
const errors=[],latest={}
async function join(lang){
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  await page.addInitScript(()=>{
    window.WebSocket=class extends WebSocket{
      constructor(...args){super(...args);window.testConnection=this}
    }
  })
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.addInitScript(lang=>localStorage.setItem('language',lang),lang)
  page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.type==='error')errors.push(packet.message)
    if(packet.game)latest[lang]=packet.game
  }))
  return page
}
const base=lang=>latest[lang].entities.find(e=>e.type==='town')
const viewReady=page=>page.waitForFunction(()=>document.querySelector('#map').getContext('2d').getImageData(14,86,1,1).data[3]===255)
try{
  const a=await join('de'),b=await join('en')
  await a.goto(origin+'/?room='+room+'-default')
  await a.locator('#status').getByText(/online/).waitFor()
  await a.click('#room')
  assert.ok(await a.isDisabled('[name=seed]'))
  await a.selectOption('[name=mapType]','plains')
  await a.fill('[name=seed]','42')
  await a.check('[name=revealMap]')
  await a.check('[name=lobby]')
  await a.fill('[name=room]',room)
  await a.screenshot({path:dir+'/setup.png'})
  await a.click('#lobby button[type=submit]')
  await a.locator('#waiting-settings').getByText(/Ebene · Startwert 42/).waitFor()
  const invitation=await a.inputValue('#invite')
  assert.ok(!new URL(invitation).searchParams.has('seed'))
  await b.goto(invitation)
  await b.locator('#waiting-settings').getByText(/Plains · Seed 42/).waitFor()
  await b.click('#ready')
  await a.click('#ready')
  await a.click('#start-match')
  for(const page of [a,b]){
    await page.waitForSelector('#waiting',{state:'hidden'})
    await viewReady(page)
    const [r,g,blue]=await page.locator('#map').evaluate(m=>Array.from(m.getContext('2d').getImageData(14,86,1,1).data))
    assert.ok(r>blue&&g>blue,'dry map must not draw river')
  }
  assert.equal(latest.de.settings.seed,42)
  assert.deepEqual(latest.de.settings,latest.en.settings)
  const {x,z}=base('de')
  assert.ok(Math.hypot(base('en').x+x,base('en').z+z)<.01)
  for(const [page,lang] of [[a,'de'],[b,'en']]){
    const town=base(lang)
    sameAngle(await watchCamera(page),Math.atan2(town.x,town.z)+Math.PI-.48)
  }
  console.log('WebGL',await a.evaluate(()=>{
    const gl=document.querySelector('#world').getContext('webgl2')
    const info=gl.getExtension('WEBGL_debug_renderer_info')
    return info&&gl.getParameter(info.UNMASKED_RENDERER_WEBGL)
  }))
  const town=await capture(a,dir+'/town.png')
  const guest=await capture(b,dir+'/guest.png')
  await checkReconnect(b,'e',guest,dir,'')
  await checkReconnect(a,'q',town,dir,'host-')
  await a.reload()
  await a.locator('#status').getByText(/online/).waitFor()
  await viewReady(a)
  sameAngle(await watchCamera(a),Math.atan2(x,z)+Math.PI-.48)
  await a.mouse.move(640,380)
  await a.mouse.wheel(0,-920)
  await a.waitForTimeout(600)
  await a.screenshot({path:dir+'/near.png'})
  await a.mouse.wheel(0,2000)
  await a.locator('#map').click({position:{x:86+x*.85,y:86+z*.85}})
  await a.waitForTimeout(600)
  await a.screenshot({path:dir+'/far.png'})
  await b.reload()
  await b.locator('#status').getByText(/online/).waitFor()
  await viewReady(b)
  assert.match(await b.title(),/Plains · Seed 42/)
  await b.click('#room')
  await b.click('#resign')
  await b.click('#resign-yes')
  await a.click('#watch-replay')
  // Keyboard events sent before the worker delivers tick zero are discarded.
  await a.waitForFunction(()=>{
    const slider=document.querySelector('#replay-range')
    return !slider.disabled&&slider.valueAsNumber===0&&Number(slider.max)>0
  })
  await a.locator('#replay-range').press('End')
  await a.waitForFunction(()=>{
    const slider=document.querySelector('#replay-range')
    return Number(slider.max)>0&&slider.value===slider.max&&document.querySelector('#replay-next').disabled
  })
  await a.click('#replay-start')
  await a.waitForFunction(()=>document.querySelector('#replay-range').value==='0')
  assert.equal(latest.de.settings.seed,42)
  await b.reload()
  await b.locator('#watch-replay').waitFor()
  await b.click('#room')
  await b.selectOption('[name=mapType]','plains')
  await b.fill('[name=seed]','42')
  await b.click('#solo')
  await b.locator('#status').getByText(/Single player/).waitFor()
  assert.equal(base('en').x,x)
  assert.equal(base('en').z,z)
  await b.click('#room')
  await b.selectOption('[name=mapType]','river')
  await b.click('#solo')
  await b.locator('#status').getByText(/Single player/).waitFor()
  sameAngle(await watchCamera(b),-.38)
  assert.equal(latest.en.settings.mapType,undefined)
  assert.equal(latest.en.settings.seed,undefined)
  assert.deepEqual(errors,[])
  console.log('Plains setup, seed, invitation, minimap, reload and solo passed')
}catch(error){
  console.error(errors)
  for(const [i,ctx] of browser.contexts().entries())await ctx.pages()[0].screenshot({path:dir+'/failure-'+i+'.png'})
  throw error
}finally{await browser.close()}
