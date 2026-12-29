import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']})
const dir='build/traffic'
await mkdir(dir,{recursive:true})
try{
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  let view
  page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.type==='state')view=packet.game
    if(packet.type==='error')errors.push(packet.message)
  }))
  await page.goto((process.env.EARTH_URL||'http://127.0.0.1:8080')+'/?room=march-'+Date.now())
  await page.locator('#info').getByText(/Moral 0/).waitFor()
  await page.mouse.move(490,290)
  await page.mouse.down()
  await page.mouse.move(670,405,{steps:6})
  await page.mouse.up()
  await page.getByRole('button',{name:/Wohnhaus/}).waitFor()
  const map=page.locator('#map')
  const box=await map.boundingBox()
  const click=(x,z,button)=>map.click({button,position:{x:box.width*(.5+x/100),y:box.height*(.5+z/100)}})
  const workers=()=>view.entities.filter(e=>e.owner===0&&e.type==='villager')
  async function until(fn){
    const end=Date.now()+24000
    while(!fn()){
      assert.ok(Date.now()<end,JSON.stringify({workers:workers(),errors}))
      await page.waitForTimeout(80)
    }
  }
  await click(-18,-21,'right')
  await until(()=>workers().every(e=>e.order?.type==='move'))
  const slots=workers().map(e=>e.order)
  assert.equal(slots.length,4)
  await click(0,0,'left')
  await until(()=>workers().some(e=>Math.abs(e.z)<2))
  await page.screenshot({path:dir+'/bridge.png'})
  await click(-18,-21,'left')
  await until(()=>workers().every(e=>!e.order))
  for(const [i,w] of workers().entries())assert.ok(Math.hypot(w.x-slots[i].x,w.z-slots[i].z)<.011)
  await page.screenshot({path:dir+'/arrival.png'})
  assert.deepEqual(errors,[])
  console.log(page.url(),'Four workers crossed the bridge and reached their assigned slots')
}finally{await browser.close()}
