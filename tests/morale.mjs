import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']})
const dir='build/morale'
await mkdir(dir,{recursive:true})
try{
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const clicks=[]
  page.on('websocket',socket=>socket.on('framesent',({payload})=>{
    const {cmd}=JSON.parse(payload)
    if(cmd?.type==='build'&&cmd.kind==='house')clicks.push([cmd.x,cmd.z])
  }))
  const positions=()=>view.entities.filter(e=>e.owner===0&&e.type==='house').map(e=>[e.x,e.z])
  let view
  page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.type==='state')view=packet.game
    if(packet.type==='error')errors.push(packet.message)
  }))
  await page.goto((process.env.EARTH_URL||'http://127.0.0.1:8080')+'/?profile=AoC&moraleMode=standard&room=homes-'+Date.now())
  const info=page.locator('#info')
  await info.getByText(/Moral 0\/4/).waitFor()
  await page.mouse.move(490,290)
  await page.mouse.down()
  await page.mouse.move(670,405,{steps:6})
  await page.mouse.up()
  await page.getByRole('button',{name:'Wohnhaus · 50 Holz + 40 Stein'}).click({timeout:4000})
  await page.mouse.move(369,384)
  await page.screenshot({path:dir+'/preview.png'})
  await page.keyboard.down('Shift')
  await page.mouse.click(369,384)
  await page.mouse.click(499,348)
  await page.keyboard.up('Shift')
  await page.mouse.click(691,296)
  await page.keyboard.press('Space')
  await info.getByText(/Moral 3\/4/).waitFor({timeout:26000})
  const own=view.entities.filter(e=>e.owner===0)
  assert.equal(own.filter(e=>e.type==='house'&&!e.buildLeft).length,3)
  assert.equal(clicks.length,3)
  assert.ok(clicks.flat().every(v=>Number.isFinite(v)&&v*1000!==Math.trunc(v*1000)))
  assert.deepEqual(positions(),clicks)
  const crew=own.filter(e=>e.type==='villager')
  assert.equal(crew.length,4)
  for(const [i,a] of crew.entries())for(const b of crew.slice(i+1))assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>=.76)
  assert.equal(view.players[0].wood,400)
  assert.equal(view.players[0].stone,80)
  await page.locator('#population').getByText(/6\/200/).waitFor()
  await page.screenshot({path:dir+'/town.png'})
  await page.reload()
  await info.getByText(/Moral 3\/4/).waitFor()
  assert.deepEqual(positions(),clicks)
  await page.mouse.click(370,362)
  await info.getByText(/Zentren in Reichweite 1/).waitFor({timeout:4000})
  await page.screenshot({path:dir+'/house.png'})
  assert.deepEqual(errors,[])
  console.log('Three houses, stone and wood costs, morale, population, save and reload passed')
}catch(error){
  await browser.contexts()[0]?.pages()[0]?.screenshot({path:dir+'/failure.png'})
  throw error
}finally{await browser.close()}
