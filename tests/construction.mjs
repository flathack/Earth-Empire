import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir,mkdtemp} from 'node:fs/promises'
import {once} from 'node:events'
import {createGame} from '../src/sim.js'
import {createMatchServer} from '../src/server.js'
import {saveMatch} from '../src/saves.js'

const dir='build/construction'
await mkdir(dir,{recursive:true})
const saveDir=await mkdtemp(dir+'/rooms-')
const game=createGame()
game.entities[1].hp=300
saveMatch(saveDir+'/repair.json',{version:1,seats:[null,null],game})
const server=await createMatchServer({saveDir})
server.listen(0,'127.0.0.1')
await once(server,'listening')
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']})
try{
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  const errors=[]
  let view
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.type==='state')view=packet.game
    if(packet.type==='error')errors.push(packet.message)
  }))
  const workers=async()=>{
    await page.mouse.move(490,290)
    await page.mouse.down()
    await page.mouse.move(670,405,{steps:6})
    await page.mouse.up()
  }
  const join=async url=>{
    await page.goto(url)
    await page.getByText('Spieler 1 · 1/2 online').waitFor()
  }
  await join('http://127.0.0.1:'+server.address().port+'/?room=repair')
  await page.screenshot({path:dir+'/smoke.png'})
  await workers()
  await page.mouse.click(830,460,{button:'right'})
  // Group selection shows combined HP. Inspect one worker for the live order.
  await page.locator('#members button[data-id]').first().click()
  await page.locator('#info').getByText(/Reparatur/).waitFor({timeout:5000})
  await page.mouse.click(830,460)
  await page.locator('#info').getByText(/1500 \/ 1500/).waitFor({timeout:24000})
  await page.screenshot({path:dir+'/repaired.png'})
  assert.ok(view.players[0].wood<550)
  console.log('Repaired from 300 HP, wood spent',550-view.players[0].wood)
  await join((process.env.EARTH_URL||'http://127.0.0.1:8080')+'/?room=sites-'+Date.now())
  await workers()
  await page.getByRole('button',{name:/^Kaserne ·/}).click()
  await page.mouse.move(620,430)
  await page.screenshot({path:dir+'/blocked.png'})
  await page.mouse.move(280,399)
  await page.screenshot({path:dir+'/valid.png'})
  await page.keyboard.down('Shift')
  await page.mouse.click(280,399)
  await page.mouse.click(1060,429)
  await page.keyboard.up('Shift')
  await page.keyboard.press('Escape')
  await page.locator('#stock').getByText('100',{exact:false}).last().waitFor({timeout:4000})
  await page.mouse.click(1060,429)
  await page.locator('#info').getByText(/Rückzahlung 225/).waitFor({timeout:3000})
  await page.screenshot({path:dir+'/queued.png'})
  await page.keyboard.press('Delete')
  await page.locator('#stock').getByText('325').waitFor({timeout:4000})
  await page.mouse.click(280,399)
  await page.locator('#info').getByText(/Bau [1-9][0-9] %/).waitFor({timeout:5500})
  await page.screenshot({path:dir+'/active.png'})
  await page.getByRole('button',{name:'Bau abbrechen'}).click()
  await page.locator('#name').getByText('Flusswacht').waitFor({timeout:4000})
  assert.ok(view.players[0].wood>325&&view.players[0].wood<550)
  assert.ok(!view.entities.some(e=>e.buildLeft))
  assert.deepEqual(errors,[])
  console.log('Shift queue, Delete, full and partial refunds passed',view.players[0].wood)
}catch(error){
  await browser.contexts()[0]?.pages()[0]?.screenshot({path:dir+'/failure.png'})
  throw error
}finally{await browser.close();await server.shutdown()}
