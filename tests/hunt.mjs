import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']})
const dir='build/hunt'
await mkdir(dir,{recursive:true})
const errors=[]
try{
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  let view
  page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.type==='state')view=packet.game
    if(packet.type==='error')errors.push(packet.message)
  }))
  await page.goto((process.env.EARTH_URL||'http://127.0.0.1:8080')+'/?room=hunt-'+Date.now())
  await page.getByText('Spieler 1 · 1/2 online').waitFor()
  await page.mouse.move(490,290)
  await page.mouse.down()
  await page.mouse.move(670,405,{steps:6})
  await page.mouse.up()
  const animal=()=>view.entities.find(e=>e.id===-2)
  const map=await page.locator('#map').boundingBox()
  await page.mouse.click(map.x+map.width*(.5+animal().x/100),map.y+map.height*(.5+animal().z/100))
  await page.mouse.move(640,350)
  await page.mouse.wheel(0,-950)
  await page.waitForTimeout(900)
  await page.screenshot({path:dir+'/near.png'})
  // The grazing route has a stationary interval before the first walk.
  await page.mouse.click(649,339,{button:'right'})
  await page.locator('#stock').getByText(/12[1-9]0$/).first().waitFor({timeout:20000})
  assert.equal(animal()?.type,'carcass')
  assert.ok(view.players[0].food>1200)
  assert.ok(view.entities.some(e=>e.order?.type==='gather'&&e.order.target===-2))
  const frames=await page.evaluate(()=>new Promise(resolve=>{
    let n=0,start=performance.now()
    const frame=t=>t-start>=1500?resolve(n*1000/(t-start)): (++n,requestAnimationFrame(frame))
    requestAnimationFrame(frame)
  }))
  console.log('Browser animation callbacks per second',frames)
  await page.screenshot({path:dir+'/delivery.png'})
  assert.deepEqual(errors,[])
  console.log('Hunt and delivery',view.tick,view.players[0].food,animal().hp)
}catch(error){
  console.error(errors,await browser.contexts()[0].pages()[0].locator('#info').textContent())
  throw error
}finally{await browser.close()}
