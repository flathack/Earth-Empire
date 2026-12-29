import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const dir='build/reveal'
await mkdir(dir,{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const room='survey-'+Date.now()
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--enable-unsafe-swiftshader']})
const errors=[]
async function client(lang){
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.setDefaultTimeout(45000)
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.addInitScript(lang=>localStorage.setItem('language',lang),lang)
  page.on('websocket',ws=>ws.on('framereceived',({payload})=>{
    const {game}=JSON.parse(payload)
    if(!game)return
    if(game.settings.revealMap)assert.ok(!game.vision.includes('0'))
    assert.ok(game.entities.every(e=>e.owner===-1||game.players[e.owner]))
  }))
  return page
}
const mapPixel=page=>page.locator('#map').evaluate(m=>Array.from(m.getContext('2d').getImageData(14,14,1,1).data))
try{
  const a=await client('de'),b=await client('en')
  await a.goto(origin+'/?room='+room+'-default')
  await a.locator('#status').getByText(/online/).waitFor()
  await a.waitForFunction(()=>document.querySelector('#map').getContext('2d').getImageData(14,14,1,1).data[3]===255)
  assert.deepEqual(await mapPixel(a),[0,0,0,255])
  await a.click('#room')
  assert.ok(!await a.isChecked('[name=revealMap]'))
  await a.check('[name=revealMap]')
  await a.check('[name=lobby]')
  await a.fill('[name=room]',room)
  await a.screenshot({path:dir+'/settings.png'})
  await a.click('#lobby button[type=submit]')
  await a.locator('#waiting-settings').getByText(/Gelände aufgedeckt/).waitFor()
  await b.goto(await a.inputValue('#invite'))
  await b.locator('#waiting-settings').getByText(/Terrain revealed/).waitFor()
  await b.click('#ready')
  await a.click('#ready')
  await a.click('#start-match')
  for(const page of [a,b]){
    await page.waitForSelector('#waiting',{state:'hidden'})
    await page.waitForFunction(()=>document.querySelector('#map').getContext('2d').getImageData(14,14,1,1).data[0]>0)
    const [red]=await mapPixel(page)
    assert.ok(red<72)
  }
  await a.mouse.move(600,340)
  await a.mouse.wheel(0,1250)
  await a.waitForTimeout(1000)
  await a.screenshot({path:dir+'/survey.png'})
  await b.reload()
  await b.locator('#status').getByText(/online/).waitFor()
  await b.waitForFunction(()=>document.querySelector('#map').getContext('2d').getImageData(14,14,1,1).data[0]>0)
  assert.deepEqual(errors,[])
  console.log('Terrain, hidden contacts, team invitation and rejoin passed')
}finally{await browser.close()}
