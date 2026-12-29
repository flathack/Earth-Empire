import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const dir='build/hospital'
await mkdir(dir,{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--enable-unsafe-swiftshader']})
async function run(profile,epoch,lang){
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.setDefaultTimeout(25000)
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.addInitScript(lang=>{
    localStorage.setItem('language',lang)
  },lang)
  let state
  page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.type==='state')state=packet.game
    if(packet.type==='error')errors.push(packet.message)
  }))
  const url=origin+'/?room=hospital-'+profile+'-'+Date.now()+'&profile='+profile+'&startEpoch='+epoch+'&stock=deathmatch'
  await page.goto(url+(process.env.LITE?'&lite=1':''))
  await page.locator('#status').getByText(/online/).waitFor()
  await page.mouse.move(510,330)
  await page.mouse.down()
  await page.mouse.move(650,398,{steps:6})
  await page.mouse.up()
  await page.getByRole('button',{name:/^Hospital/}).click()
  await page.mouse.click(280,399)
  await page.locator('#stock').getByText(/14750$/).waitFor()
  await page.mouse.click(280,399)
  const care=page.locator('#info').getByText(lang==='de'?/Heilung · \+3 TP\/s · 3 m/:/Healing · \+3 HP\/s · 3 m/)
  const button=page.getByRole('button',{name:lang==='de'?/^Hygiene 1/:/^Sanitation 1/})
  await care.waitFor()
  assert.match(await button.getAttribute('title'),/\+5 /)
  const {food,gold,stone}=state.players[0]
  assert.equal(stone,4900)
  const capacity=async()=>Number((await page.locator('#population').textContent()).split('/')[1])
  const initial=await capacity()
  await page.screenshot({path:dir+'/'+lang+'.jpg',quality:87})
  await button.click()
  const check=async()=>{
    await page.locator('#population').getByText(new RegExp('/'+(initial+5)+'$')).waitFor()
    const p=state.players[0]
    assert.equal(p.food,food-300)
    assert.equal(p.gold,gold-150)
    assert.equal(p.tech.filter(t=>t==='population1').length,1)
    assert.equal(await button.count(),0)
  }
  await check()
  await page.reload()
  await page.locator('#status').getByText(/online/).waitFor()
  await page.mouse.click(280,399)
  await care.waitFor()
  await check()
  const fps=await page.evaluate(async()=>{
    const frame=()=>new Promise(requestAnimationFrame)
    const start=await frame()
    let end
    for(let i=0;i<90;i++)end=await frame()
    return 90000/(end-start)
  })
  console.log(profile,lang,initial,'→',await capacity(),fps.toFixed(2),'FPS')
  assert.deepEqual(errors,[])
  await page.close()
}
try{
  await run('EE',5,'de')
  await run('AoC',5,'en')
}finally{
  await browser.close()
}
